import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {expect, it, vi} from 'vitest';

type Connection = {port: number; token: string | null};
type Hello = {app: string; bridge: number; veniceGateway?: number; compatible?: boolean; disconnected?: boolean};
type Reply = {ok: boolean; status: number; error?: string; data?: Record<string, unknown>};
type Init = RequestInit & {timeoutMs?: number};
type Options = {
  ports: number[]; hello: (port: number) => Promise<Hello | null>;
  fetchBounded: (url: string, init: RequestInit, timeout: number) => Promise<Response>;
  headers: () => Record<string, string>;
  storage: {get: (key: string) => Promise<Record<string, Connection | null>>; set: (value: Record<string, Connection | null>) => Promise<void>};
  protocol: number;
};
const source = readFileSync(new URL('../extension/venice-app-transport.js', import.meta.url), 'utf8');
const create = vm.runInNewContext(source.replace('export function ', 'function ') + '\ncreateVeniceAppTransport;') as
  (options: Options) => {call: (path: string, init?: Init) => Promise<Reply>};
const normal: Hello = {app: 'chat-on-steroids', bridge: 15};
const venice: Hello = {...normal, veniceGateway: 1};
const key = 'cosVeniceAppConnection';
const json = (data: object, status = 200) => new Response(JSON.stringify(data), {status});
function harness({saved = {}, models = new Map([[8765, normal], [8766, venice]]), respond, pair}: {
  saved?: Record<string, Connection | null>; models?: Map<number, Hello>;
  respond?: (url: string, init: RequestInit) => Promise<Response>;
  pair?: () => Promise<Response>;
} = {}) {
  const hello = vi.fn(async (port: number) => models.get(port) ?? null);
  const fetchBounded = vi.fn(async (url: string, init: RequestInit, _timeout: number) => {
    if (url.endsWith('/pair')) return pair ? pair() : json({token: 'synthetic-venice-only'});
    return respond ? respond(url, init) : json({recorded: true});
  });
  const storage = {
    get: async (name: string) => ({[name]: saved[name] ?? null}),
    set: async (value: Record<string, Connection | null>) => {Object.assign(saved, structuredClone(value));}
  };
  const options: Options = {ports: [8765, 8766], hello, fetchBounded, storage, headers: () => ({'x-extension-bridge': '15'}), protocol: 15};
  return {options, transport: create(options), hello, fetchBounded, saved, models};
}

it('ignores an ordinary app on 8765 and pairs/posts only to the Venice gateway on 8766', async () => {
  const h = harness();
  expect(await h.transport.call('/venice/grant/request', {method: 'POST', body: '{}', timeoutMs: 125_000})).toEqual({ok: true, status: 200, data: {recorded: true}});
  expect(h.hello.mock.calls.map(([port]) => port)).toEqual([8765, 8766]);
  expect(h.fetchBounded.mock.calls.map(([url]) => url)).toEqual(['http://127.0.0.1:8766/pair', 'http://127.0.0.1:8766/venice/grant/request']);
  expect(JSON.parse(String(h.fetchBounded.mock.calls[0]![1].body))).toEqual({reuse: true});
  expect(h.fetchBounded.mock.calls[1]![1].headers).toMatchObject({authorization: 'Bearer synthetic-venice-only'});
  expect(h.fetchBounded.mock.calls[1]![2]).toBe(125_000);
});

it('fails closed when only the ordinary app exists; it never pairs with it', async () => {
  const h = harness({models: new Map([[8765, normal]])});
  expect(await h.transport.call('/venice/tools')).toMatchObject({ok: false, error: 'venice_app_not_found'});
  expect(h.fetchBounded).not.toHaveBeenCalled();
});

it.each([
  [{...venice, bridge: 14}, 'incompatible_venice_app'],
  [{...venice, compatible: false}, 'incompatible_venice_app'],
  [{...venice, disconnected: true}, 'venice_app_disconnected']
] as const)('does not pair or post through an incompatible or deliberately disconnected Venice app: %j', async (body, error) => {
  const h = harness({models: new Map([[8766, body]])});
  expect(await h.transport.call('/venice/tools')).toMatchObject({ok: false, error});
  expect(h.fetchBounded).not.toHaveBeenCalled();
});

it('shares the first pairing between concurrent calls without rotating credentials', async () => {
  const h = harness();
  const replies = await Promise.all([h.transport.call('/venice/grant/document'), h.transport.call('/venice/grant/document')]);
  expect(replies.every(r => r.ok)).toBe(true);
  expect(h.fetchBounded.mock.calls.filter(([url]) => url.endsWith('/pair'))).toHaveLength(1);
  expect(JSON.stringify(replies)).not.toContain('synthetic-venice-only');
});

it('restores its own endpoint across worker sleep and leaves the ordinary credential untouched', async () => {
  const saved = {ordinary: {port: 8765, token: 'ordinary-stays-private'}};
  const h = harness({saved});
  await h.transport.call('/venice/grant/document');
  h.fetchBounded.mockClear(); h.hello.mockClear();
  expect((await create(h.options).call('/venice/tools')).ok).toBe(true);
  expect(h.hello.mock.calls[0]).toEqual([8766]);
  expect(h.fetchBounded.mock.calls).toHaveLength(1);
  expect(saved.ordinary).toEqual({port: 8765, token: 'ordinary-stays-private'});
  expect(h.saved[key]?.port).toBe(8766);
});

it('refreshes a stale credential only after 401, retaining the exact callId/body', async () => {
  let calls = 0;
  const h = harness({saved: {[key]: {port: 8766, token: 'stale-venice-token'}}, respond: async () => ++calls === 1 ? json({error: 'unauthorised'}, 401) : json({recorded: true})});
  const body = JSON.stringify({request: {callId: 'same-call', args: {}}});
  expect((await h.transport.call('/venice/tools', {method: 'POST', body})).ok).toBe(true);
  expect(h.fetchBounded.mock.calls.filter(([url]) => url.endsWith('/pair'))).toHaveLength(1);
  const tools = h.fetchBounded.mock.calls.filter(([url]) => url.endsWith('/venice/tools'));
  expect(tools.map(([,init]) => init.body)).toEqual([body, body]);
  expect(tools.every(([url]) => url.startsWith('http://127.0.0.1:8766/'))).toBe(true);
});

it('does not repeat an effect on network failure or 429', async () => {
  for (const respond of [async () => {throw new Error('synthetic lost ACK');}, async () => json({error: 'rate_limited'}, 429)]) {
    const h = harness({respond});
    expect((await h.transport.call('/venice/tools')).ok).toBe(false);
    expect(h.fetchBounded.mock.calls.filter(([url]) => url.endsWith('/venice/tools'))).toHaveLength(1);
  }
});

it('does not auto-reconnect when the app reports deliberate disconnection', async () => {
  const h = harness({respond: async () => json({error: 'browser_disconnected'}, 401)});
  expect(await h.transport.call('/venice/tools')).toMatchObject({ok: false, status: 401, error: 'venice_app_disconnected'});
  expect(h.fetchBounded.mock.calls.filter(([url]) => url.endsWith('/pair'))).toHaveLength(1);
});

it('never sends the saved Venice token if its former port now hosts an ordinary app', async () => {
  const h = harness(); await h.transport.call('/venice/grant/document'); h.fetchBounded.mockClear();
  h.models.set(8766, normal);
  expect(await h.transport.call('/venice/tools')).toMatchObject({ok: false, error: 'venice_app_not_found'});
  expect(h.fetchBounded).not.toHaveBeenCalled();
});

it('does not allow other bridge routes on the Venice connection', async () => {
  const h = harness();
  expect(await h.transport.call('/status')).toMatchObject({ok: false, error: 'invalid_venice_route'});
  expect(h.hello).not.toHaveBeenCalled(); expect(h.fetchBounded).not.toHaveBeenCalled();
});

it('the shipped dispatcher keeps ordinary port/token discovery while isolating Venice calls', async () => {
  const h = harness();
  const background = readFileSync(new URL('../extension/background.js', import.meta.url), 'utf8');
  const from = background.indexOf('async function call(path, init = {}, retried = false)');
  const to = background.indexOf('/**\n * Gets this browser a bearer token', from);
  expect(from).toBeGreaterThan(0); expect(to).toBeGreaterThan(from);
  const factory = vi.fn(create), discover = vi.fn(async () => ({port: 8765, compatible: true}));
  const context = vm.createContext({veniceAppTransport: null, createVeniceAppTransport: factory,
    load: async () => {}, discover, token: 'ordinary-stays-private', disconnected: false,
    PORTS: [8765, 8766], BRIDGE_PROTOCOL: 15, REQUEST_TIMEOUT_MS: 10_000,
    hello: h.hello, fetchBounded: h.fetchBounded, versionHeaders: h.options.headers,
    chrome: {storage: {session: h.options.storage}}, connectWakeSocket: () => {}});
  const call = vm.runInContext(background.slice(from, to) + '\ncall;', context) as (path: string, init?: Init) => Promise<Reply>;
  expect((await call('/status', {method: 'POST'})).ok).toBe(true);
  expect(factory).not.toHaveBeenCalled(); expect(discover).toHaveBeenCalledTimes(1);
  expect(h.fetchBounded.mock.calls[0]![0]).toBe('http://127.0.0.1:8765/status');
  expect(h.fetchBounded.mock.calls[0]![1].headers).toMatchObject({authorization: 'Bearer ordinary-stays-private'});
  expect((await call('/venice/grant/document', {method: 'POST'})).ok).toBe(true);
  expect(factory).toHaveBeenCalledTimes(1); expect(discover).toHaveBeenCalledTimes(1);
  expect(h.hello).toHaveBeenCalledWith(8766, '/venice/hello');
  expect(context.token).toBe('ordinary-stays-private'); expect(context.disconnected).toBe(false);
});

it('continues discovery after a refused endpoint and reports bounded, credential-free failure reasons', async () => {
  const h = harness();
  h.hello.mockRejectedValueOnce(new Error('http_404'));
  expect((await h.transport.call('/venice/tools')).ok).toBe(true);
  const missing = harness();
  missing.hello.mockRejectedValueOnce(new Error('http_404'))
    .mockRejectedValueOnce(new TypeError('Failed to fetch: synthetic-private-token'));
  expect(await missing.transport.call('/venice/tools')).toMatchObject({
    ok: false, error: 'venice_app_not_found (/venice/hello: 8765=http_404, 8766=network_error)'
  });
  expect(missing.fetchBounded).not.toHaveBeenCalled();
});
