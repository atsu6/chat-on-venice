import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {afterAll, beforeAll, expect, it, vi} from 'vitest';
vi.mock('electron', () => ({safeStorage: {
  isAsyncEncryptionAvailable: async () => true, getSelectedStorageBackend: () => 'unknown',
  encryptStringAsync: async (value: string) => Buffer.from(value),
  decryptStringAsync: async (value: Buffer) => ({result: value.toString(), shouldReEncrypt: false})
}, shell: {}, clipboard: {}}));
import {initConfigPath} from '../src/main/config.js';
import {initDurableStore} from '../src/main/durable.js';
import {initSessionStore} from '../src/main/session/store.js';
import {initSecretsPath} from '../src/main/secrets.js';
import {startBridge, shutdownBridge} from '../src/main/bridge.js';
import {makeTempDir, removeTempDir} from './helpers.js';
let base = '', port: number | null;
beforeAll(async () => {
  base = await makeTempDir('venice-app-hello-');
  initConfigPath(base); initDurableStore(base); initSessionStore(base); initSecretsPath(base);
  port = await startBridge();
});
afterAll(async () => {await shutdownBridge(); await removeTempDir(base);});
it('the dedicated hello advertises the Venice gateway without granting access or exposing credentials', async () => {
  const response = await fetch(`http://127.0.0.1:${port}/venice/hello`);
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body).toMatchObject({app: 'chat-on-steroids', bridge: 15, veniceGateway: 1, paired: false});
  expect(body).not.toHaveProperty('token'); expect(body).not.toHaveProperty('roots');
});

it('preserves the exact ordinary hello contract', async () => {
  const response = await fetch(`http://127.0.0.1:${port}/hello`);
  expect(response.status).toBe(200);
  expect(Object.keys(await response.json())).toEqual(['app', 'version', 'bridge', 'compatible', 'paired', 'disconnected']);
});

it('runs the shipped worker HTTP helpers and dispatcher through discovery, pairing and the real gateway', async () => {
  const background = readFileSync(new URL('../extension/background.js', import.meta.url), 'utf8');
  const transport = readFileSync(new URL('../extension/venice-app-transport.js', import.meta.url), 'utf8');
  const section = (start: string, end: string) => {
    const from = background.indexOf(start), to = background.indexOf(end, from);
    expect(from).toBeGreaterThan(0); expect(to).toBeGreaterThan(from);
    return background.slice(from, to);
  };
  const requests: string[] = [], saved: Record<string, unknown> = {};
  const context = vm.createContext({
    AbortController, setTimeout, clearTimeout, Error,
    fetch: async (url: string, init: RequestInit) => {
      const target = new URL(url);
      // Logical development port only; never touch the user's running applications.
      expect(target.port).toBe('8766');
      requests.push(target.pathname);
      target.port = String(port);
      return fetch(target, init);
    },
    chrome: {runtime: {getManifest: () => ({version: '2.1.55'})}, storage: {session: {
      get: async (key: string) => ({[key]: saved[key]}),
      set: async (value: Record<string, unknown>) => {Object.assign(saved, value);}
    }}},
    workerStampReady: Promise.resolve(), workerStampValue: '', browserId: '',
    REQUEST_TIMEOUT_MS: 10_000, HELLO_TIMEOUT_MS: 1_200, TIMED_OUT: 'the app took too long to answer',
    BRIDGE_PROTOCOL: 15, PORTS: [8765, 8766], veniceAppTransport: null,
    load: async () => {}
  });
  const call = vm.runInContext([
    transport.replace('export function ', 'function '),
    section('async function fetchBounded(', '/**'),
    section('async function hello(', '/**'),
    section('function versionHeaders()', '/**'),
    section('async function call(path,', '/**\n * Gets this browser a bearer token'),
    'call;'
  ].join('\n'), context) as (path: string, init: RequestInit) => Promise<{
    ok: boolean; status: number; data: {error: string}; error?: string
  }>;
  const result = await call('/venice/tools', {method: 'POST', body: '{}'});
  expect(requests).toEqual(['/venice/hello', '/pair', '/venice/tools']);
  expect(result).toMatchObject({ok: false, status: 400, data: {error: 'invalid_venice_sender'}});
  expect(result.error).toBeUndefined();
  expect(saved.cosVeniceAppConnection).toMatchObject({port: 8766, token: expect.any(String)});
  expect(JSON.stringify(result)).not.toContain('Bearer');
});
