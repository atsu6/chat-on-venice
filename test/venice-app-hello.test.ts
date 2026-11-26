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
