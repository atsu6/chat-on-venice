import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {afterEach, expect, it, vi} from 'vitest';

const source = readFileSync('extension/background.js', 'utf8').replace(/^import .*$/gm, '');
const transport = readFileSync('extension/venice-app-transport.js', 'utf8').replace('export function ', 'function ');
const manifest = JSON.parse(readFileSync('extension/manifest.json', 'utf8'));
const extensionId = 'abcdefghijklmnopabcdefghijklmnop';
const extUrl = (file: string) => `chrome-extension://${extensionId}/${file}`;
const stopped: Array<() => void> = [];
afterEach(() => { for (const stop of stopped.splice(0)) stop(); });
function harness({ordinaryOnly = false, saved = {}, live = {}}: {
  ordinaryOnly?: boolean; saved?: Record<string, unknown>; live?: Record<string, unknown>;
} = {}) {
  const listeners = new Map<string, Array<(...args: any[]) => unknown>>();
  const event = (name: string) => ({addListener(fn: (...args: any[]) => unknown) {
    listeners.set(name, [...listeners.get(name) ?? [], fn]);
  }, removeListener() {}});
  const store = (initial: Record<string, unknown>) => {
    const values = structuredClone(initial);
    return {values, get: vi.fn(async (keys: string | string[]) => Object.fromEntries(
      (Array.isArray(keys) ? keys : [keys]).map(key => [key, structuredClone(values[key])]))),
    set: vi.fn(async (next: Record<string, unknown>) => {Object.assign(values, structuredClone(next));}),
    remove: vi.fn(async (key: string) => {delete values[key];})};
  };
  const local = store({browserId: '11223344556677889900aabbccddeeff', ...saved}), session = store(live);
  const requests: Array<{url: string; init?: RequestInit}> = [];
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    requests.push({url, init});
    const parsed = new URL(url);
    if (parsed.pathname === '/venice/hello' && parsed.port === '8766' && !ordinaryOnly) {
      return new Response(JSON.stringify({app: 'chat-on-steroids', veniceGateway: 1, bridge: 15, version: '2.1.55'}));
    }
    if (parsed.pathname.endsWith('/hello') && parsed.port === '8765') {
      return new Response(JSON.stringify({app: 'chat-on-steroids', bridge: 15, version: '2.1.56'}));
    }
    if (parsed.port === '8766' && parsed.pathname === '/pair') return new Response(JSON.stringify({token: 'synthetic-venice-token'}));
    if (parsed.port === '8766' && parsed.pathname === '/venice/tools') return new Response(JSON.stringify({result: {value: 'synthetic read'}}));
    if (parsed.port === '8766' && parsed.pathname === '/venice/grant/revoke') return new Response(JSON.stringify({revoked: true}));
    return new Response('{}', {status: 404});
  });
  const chrome = {
    runtime: {id: extensionId, getManifest: () => manifest, getURL: (file: string) => {
      if (file === 'build-stamp.txt') throw new Error('No build stamp in synthetic worker');
      return extUrl(file);
    }, onMessage: event('message'), onInstalled: event('installed'), onStartup: event('startup')},
    storage: {local, session},
    alarms: {create: vi.fn(), clear: vi.fn(async () => true), onAlarm: event('alarm')},
    tabs: {onUpdated: event('updated'), onRemoved: event('removed'), onCreated: event('created'),
      query: vi.fn(async () => [{id: 9, url: 'https://chatgpt.com/c/synthetic', status: 'complete'}]),
      get: vi.fn(async (id: number) => ({id, url: 'https://venice.ai/chat/synthetic', status: 'complete'})),
      create: vi.fn(), update: vi.fn(), reload: vi.fn(), remove: vi.fn(), sendMessage: vi.fn()},
    scripting: {executeScript: vi.fn(), insertCSS: vi.fn()}, action: {openPopup: vi.fn()}
  };
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const context = vm.createContext({chrome, fetch, URL, AbortController, TextEncoder, crypto: globalThis.crypto,
    console, CLF_I18N: {ready: Promise.resolve(), t: (key: string) => key, catalogFor: async () => ({synthetic: {message: 'catalog'}})},
    setTimeout: (fn: () => void, ms: number) => {const id = setTimeout(fn, ms); timers.add(id); return id;},
    clearTimeout: (id: ReturnType<typeof setTimeout>) => {clearTimeout(id); timers.delete(id);}});
  stopped.push(() => {for (const timer of timers) clearTimeout(timer);});
  vm.runInContext(transport + '\n' + source, context, {filename: 'shipped-background.js'});
  const send = (message: unknown, sender: object = {id: extensionId, url: extUrl('venice-popup.html')}) => new Promise<any>(resolve => {
    const accepted = listeners.get('message')![0]!(message, sender, resolve);
    if (!accepted) return;
  });
  const fire = async (name: string, ...args: unknown[]) => {
    for (const fn of listeners.get(name) ?? []) await fn(...args);
    for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve));
  };
  return {chrome, local, session, requests, send, fire, context};
}

it('does not pair, poll, inspect ChatGPT, revive tabs or replay legacy state on startup/install/alarm', async () => {
  const saved = {port: 8765, token: 'ordinary-token', desktopInputTabs: {old: {tab: 9}},
    deferredRevivals: [{id: 'old', conversationId: 'old-chat'}], commandAckOutbox: [{id: 'old'}]};
  const live = {journal: [{kind: 'user_message'}], tabConversations: {'9': 'old-chat'}, recoveryMonitoring: true};
  const h = harness({saved, live});
  await h.fire('startup'); await h.fire('installed'); await h.fire('alarm', {name: 'clf-bridge-drain'});
  await h.fire('updated', 9, {url: 'https://chatgpt.com/auth/login', status: 'complete', groupId: 1},
    {id: 9, url: 'https://chatgpt.com/auth/login'});
  await h.fire('removed', 9);
  expect(h.requests).toEqual([]);
  expect(h.chrome.tabs.query).not.toHaveBeenCalled();
  expect(h.chrome.tabs.create).not.toHaveBeenCalled();
  expect(h.chrome.tabs.update).not.toHaveBeenCalled();
  expect(h.chrome.tabs.reload).not.toHaveBeenCalled();
  expect(h.chrome.tabs.sendMessage).not.toHaveBeenCalled();
  expect(h.chrome.scripting.executeScript).not.toHaveBeenCalled();
  expect(h.chrome.action.openPopup).not.toHaveBeenCalled();
  expect(h.chrome.alarms.create).not.toHaveBeenCalled();
  expect(h.chrome.alarms.clear).toHaveBeenCalledExactlyOnceWith('clf-bridge-drain');
  expect(h.local.values).toMatchObject(saved); expect(h.session.values).toEqual(live);
});

it.each(['pair', 'status', 'overwriteNow', 'cos_sign_in_transfer', 'register_document', 'events', 'goal_open', 'defer_revival'])(
  'refuses the retired ChatGPT message %s before side effects', async type => {
    const h = harness();
    expect(await h.send({type})).toMatchObject({ok: false, error: 'unsupported_provider'});
    expect(h.requests).toEqual([]); expect(h.chrome.tabs.query).not.toHaveBeenCalled();
  }
);

it('uses the Venice endpoint for read-only popup status without pairing or exposing credentials', async () => {
  const h = harness({saved: {port: 8765, token: 'ordinary-token'}});
  expect(await h.send({type: 'cos-venice-status'})).toEqual({connected: true, port: 8766, version: '2.1.55', bridge: 15});
  expect(h.requests.map(r => r.url)).toEqual(['http://127.0.0.1:8766/venice/hello']);
  expect(JSON.stringify(h.session.values)).not.toContain('ordinary-token');
  expect(h.local.values.token).toBe('ordinary-token');
});

it('never reports the ordinary app as the Venice connection', async () => {
  const h = harness({ordinaryOnly: true});
  expect(await h.send({type: 'cos-venice-status'})).toMatchObject({connected: false});
  expect(h.requests.every(r => new URL(r.url).pathname === '/venice/hello')).toBe(true);
  expect(h.requests.some(r => new URL(r.url).pathname === '/pair')).toBe(false);
});

it.each([
  {id: 'another-extension', url: extUrl('venice-popup.html')},
  {id: extensionId, url: 'https://venice.ai/chat/synthetic', tab: {id: 1}},
  {id: extensionId, url: extUrl('popup.html')}
])('does not expose connection status to a foreign context: %j', async sender => {
  const h = harness();
  expect(await h.send({type: 'cos-venice-status'}, sender)).toEqual({ok: false, error: 'forbidden_status'});
  expect(h.requests).toEqual([]);
});

it('retains the localized catalog and authenticated Venice tool dispatch without loading old queues', async () => {
  const h = harness({saved: {port: 8765, token: 'ordinary-token', desktopInputTabs: {old: {tab: 9}}},
    live: {journal: [{kind: 'user_message'}]}});
  expect(await h.send({type: 'i18n_catalog', language: 'ja'})).toMatchObject({ok: true, messages: {synthetic: {message: 'catalog'}}});
  const call = vm.runInContext('call', h.context);
  expect(await call('/venice/tools', {method: 'POST', body: '{}'})).toMatchObject({ok: true, data: {result: {value: 'synthetic read'}}});
  expect(h.requests.map(r => new URL(r.url).port)).toEqual(['8766', '8766', '8766']);
  expect(h.requests.at(-1)!.init!.headers).toMatchObject({authorization: 'Bearer synthetic-venice-token'});
  expect(h.local.remove).not.toHaveBeenCalled();
  expect(h.session.values.journal).toEqual([{kind: 'user_message'}]);
  expect(h.local.values.token).toBe('ordinary-token');
});

it('keeps the Venice tab-close revocation owner active while ChatGPT lifecycle is off', async () => {
  const binding = {runId: 'synthetic-run', tabId: 3, documentId: 'synthetic-document', requestId: 'request', cancelled: false};
  const h = harness({live: {'cosVeniceGrant:3': binding}});
  await h.fire('removed', 3);
  await vi.waitFor(() => expect(h.requests.some(r => new URL(r.url).pathname === '/venice/grant/revoke')).toBe(true));
  expect(h.requests.every(r => new URL(r.url).port === '8766')).toBe(true);
  expect(h.session.values['cosVeniceGrant:3']).toEqual({...binding, cancelled: true});
  expect(h.chrome.tabs.query).not.toHaveBeenCalled();
});

it('ships the Venice popup and registers every new message directly in ja/en', () => {
  expect(manifest.action.default_popup).toBe('venice-popup.html');
  const popup = readFileSync('extension/venice-popup.html', 'utf8') + readFileSync('extension/venice-popup.js', 'utf8');
  for (const language of ['ja', 'en']) {
    const catalog = JSON.parse(readFileSync(`extension/_locales/${language}/messages.json`, 'utf8'));
    const keys = Object.keys(catalog).filter(key => key.startsWith('venice_popup_'));
    expect(keys).toHaveLength(8);
    for (const key of keys) {expect(popup).toContain(key); expect(catalog[key].message).not.toBe('');}
    expect(catalog.venice_popup_endpoint.placeholders).toEqual({port: {content: '$1'}, version: {content: '$2'}});
  }
  expect(popup).not.toMatch(/innerHTML\s*=/);
  expect(popup).not.toMatch(/setInterval|cos_sign_in_transfer|overwriteNow/);
});
