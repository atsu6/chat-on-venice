import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { BRIDGE_PROTOCOL } from '../src/main/version.js';

// Most fixtures omit debugger; rendering cases run the real lease owner as well.
const source = readFileSync(new URL('../extension/background.js', import.meta.url), 'utf8').replace(/^import .*$/gm, '');
const activeTabsSource = readFileSync(new URL('../extension/active-tabs.js', import.meta.url), 'utf8').replace('export function', 'function');
const firstId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const secondId = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';


it.each(['empty', 'draft', 'navigated', 'rejected', 'transport', 'pinned', 'pinned-during-proof'])('terminal worker failure retires only the exact empty document (%s)', async mode => {
  const h = await worker([]);
  const source = { tab: 8, documentId: 'failed-worker', navigationEpoch: 1 };
  h.tabs.push({ id: 8, url: `https://chatgpt.com/?clf=${firstId}`, pinned: mode === 'pinned' });
  await h.authorizeDocument({ tab: { id: 8 }, documentId: source.documentId, frameId: 0, url: h.tabs[0]!.url }, { navigationEpoch: 1 });
  h.fetch.mockImplementation(async input => ({ ok: mode !== 'transport', status: mode === 'transport' ? 503 : 200,
    json: async () => new URL(input).pathname === '/hello'
      ? { app: 'chat-on-steroids', bridge: BRIDGE_PROTOCOL, compatible: true, paired: true }
      : { ok: true, outcome: mode === 'rejected' ? 'committed' : 'terminal-failure', committed: false } }));
  h.sendMessage.mockImplementation(async (_tabId, message): Promise<any> => {
    if (message.type === 'clf-tab-close-check') {
      if (mode === 'navigated') h.tabs[0]!.url = `https://chatgpt.com/c/${secondId}`;
      if (mode === 'pinned-during-proof') h.tabs[0]!.pinned = true;
      return { safe: mode !== 'draft', conversationId: null, navigationEpoch: 1 };
    }
    return { ok: true };
  });
  await (h as any).ackCommand(firstId, 'failed', 'model unavailable', null, null, 'worker-client', source);
  expect(h.remove).toHaveBeenCalledTimes(mode === 'empty' ? 1 : 0);
  if (mode === 'empty') expect(h.sendMessage).toHaveBeenCalledWith(8, { type: 'clf-tab-close-check', conversationId: null, failedCommand: { id: firstId, client: 'worker-client' } }, { documentId: source.documentId });
});
// 2026-10-10: a failed Compact & resume Project entry left its source tab (?clf=<id>&clf_project=1)
// open every time, because only a chat-less tab could be retired.
it.each(['helper', 'unmarked', 'other-command'])('terminal Project-entry failure retires only its own marked source tab (%s)', async mode => {
  const h = await worker([]);
  const source = { tab: 8, documentId: 'failed-entry', navigationEpoch: 1 };
  const marker = mode === 'unmarked' ? '' : `?clf=${mode === 'other-command' ? 'someone-else' : firstId}&clf_project=1`;
  h.tabs.push({ id: 8, url: `https://chatgpt.com/g/g-p-11111111222233334444555555555555-homelab/c/${secondId}${marker}` });
  await h.authorizeDocument({ tab: { id: 8 }, documentId: source.documentId, frameId: 0, url: h.tabs[0]!.url }, { navigationEpoch: 1 });
  h.fetch.mockImplementation(async input => ({ ok: true, status: 200,
    json: async () => new URL(input).pathname === '/hello'
      ? { app: 'chat-on-steroids', bridge: BRIDGE_PROTOCOL, compatible: true, paired: true }
      : { ok: true, outcome: 'terminal-failure', committed: false } }));
  h.sendMessage.mockImplementation(async (_tabId, message): Promise<any> =>
    message.type === 'clf-tab-close-check' ? { safe: true, conversationId: secondId, navigationEpoch: 1 } : { ok: true });
  await (h as any).ackCommand(firstId, 'failed', 'project entry', null, null, 'resume-client', source);
  expect(h.remove).toHaveBeenCalledTimes(mode === 'helper' ? 1 : 0);
  if (mode === 'helper') expect(h.sendMessage).toHaveBeenCalledWith(8, { type: 'clf-tab-close-check', conversationId: secondId,
    failedCommand: { id: firstId, client: 'resume-client' } }, { documentId: source.documentId });
});
it('executes a due refresh without probing retired input readiness', async () => {
  const h = await worker([{ id: firstId, conversationId: null }]);
  h.tabs.push({ id: 8, url: `https://chatgpt.com/c/${secondId}` }, { id: 9, url: 'https://chatgpt.com/' });
  const originalFetch = h.fetch.getMockImplementation()!;
  h.fetch.mockImplementation(async (url, init) => {
    const reply = await originalFetch(url, init);
    if (new URL(url).pathname === '/status') return { ...reply, json: async () => ({ ok: true,
      inputs: [{ id: firstId, conversationId: null }], repairs: [{ conversationId: secondId, token: 'due-repair' }] }) };
    return reply;
  });
  await h.maintain();
  expect(h.reload).toHaveBeenCalledExactlyOnceWith(8);
  expect(h.fetch.mock.calls.some(([url]) => new URL(url).searchParams.get('repaired') === 'due-repair')).toBe(true);
  expect(h.sendMessage.mock.calls.some(([, message]) => ['clf-input-reuse-state', 'clf-desktop-input'].includes(message.type))).toBe(false);
});

it('withholds queued input from a document being refreshed in the same pass', async () => {
  const h = await worker([{ id: firstId, conversationId: secondId }]);
  h.tabs.push({ id: 8, url: `https://chatgpt.com/c/${secondId}` });
  const originalFetch = h.fetch.getMockImplementation()!;
  h.fetch.mockImplementation(async (url, init) => {
    const reply = await originalFetch(url, init);
    if (new URL(url).pathname === '/status') return { ...reply, json: async () => ({ ok: true,
      inputs: [{ id: firstId, conversationId: secondId }], repairs: [{ conversationId: secondId, token: 'due-repair' }] }) };
    return reply;
  });
  await h.maintain();
  expect(h.reload).toHaveBeenCalledExactlyOnceWith(8);
  expect(h.sendMessage.mock.calls.some(([, message]) => message.type === 'clf-desktop-input')).toBe(false);
  expect(h.create).not.toHaveBeenCalled();
});

type Tab = { id: number; url?: string; pendingUrl?: string; windowId?: number; active?: boolean; pinned?: boolean };
async function worker(inputs: Array<{ id: string; conversationId: string | null; directTurn?: { id: string; startedAt: number }; supersededConversationId?: string; project?: string; branch?: { conversationId: string; messageId: string } }>, modelCatalogRequest?: { nonce: string; expiresAt: number; allowOpen?: boolean }, priorLocal: Record<string, unknown> = {}, priorSession: Record<string, unknown> = {}, rendered?: Set<number>, hooks: { revoke?: () => Promise<void> } = {}) {
  const tabs: Tab[] = [];
  const event = { addListener: () => {} };
  const tabUpdated = { addListener: vi.fn() };
  const localSaved: Record<string, unknown> = { port: 8765, token: 'test-pairing', ...priorLocal };
  const local = { get: async () => ({ ...localSaved }), set: vi.fn(async (value: object) => { Object.assign(localSaved, value); }), remove: async (keys: string | string[]) => { for (const key of [keys].flat()) delete localSaved[key]; } };
  const saved: Record<string, unknown> = { ...priorSession };
  // A key listed in `__unreadable` fails to read, as session storage can.
  const session = { get: async (key?: string) => { if (typeof key === 'string' && (saved.__unreadable as string[] | undefined)?.includes(key)) throw new Error('storage unavailable'); return { ...saved }; }, set: async (value: object) => { Object.assign(saved, value); }, remove: async (key: string) => { delete saved[key]; } };
  const create = vi.fn(async ({ url, windowId }: { url: string; windowId?: number }): Promise<Tab> => {
    const tab = { id: tabs.length + 1, pendingUrl: url, windowId }; tabs.push(tab); return tab;
  });
  const windows = {
    get: vi.fn(async (id: number) => ({ id })),
    create: vi.fn(async ({ url }: { url: string }) => ({ id: 80, tabs: [await create({ url, windowId: 80 })] })),
    update: vi.fn()
  };
  const remove = vi.fn(async (_id: number) => {});
  const query = vi.fn(async () => [...tabs]);
  const reload = vi.fn(async (_id: number) => {});
  const runtimeReload = vi.fn();
  const sendMessage = vi.fn(async (_id: number, _message: any): Promise<{ ok: boolean; ready?: boolean }> => ({ ok: true, ready: true }));
  const debuggerApi = {
    onEvent: event, onDetach: event,
    attach: vi.fn(async () => {}),
    detach: vi.fn(async ({ tabId }: { tabId: number }) => { rendered?.delete(tabId); }),
    sendCommand: vi.fn(async ({ tabId }: { tabId: number }, method: string) => {
      if (method === 'Emulation.setFocusEmulationEnabled') rendered?.add(tabId);
    }),
    getTargets: async () => [...(rendered || [])].map(tabId => ({ tabId, attached: true }))
  };
  // tabs.update only clears the pending URL when the call itself navigates the tab;
  // policy flips like autoDiscardable leave a still-loading page's target intact.
  const update = vi.fn(async (id: number, patch: Partial<Tab>) => { const tab = tabs.find(tab => tab.id === id)!; Object.assign(tab, patch); if (patch.url !== undefined) delete tab.pendingUrl; return tab; });
  const fetch = vi.fn(async (input: string, _init?: RequestInit): Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }> => ({
    ok: true, status: 200,
    json: async () => new URL(input).pathname === '/hello'
      ? { app: 'chat-on-steroids', bridge: BRIDGE_PROTOCOL, compatible: true, paired: true }
      : { ok: true, inputs, background: true, modelCatalogRequest,
        ...(rendered ? { inputOpeningIds: inputs.map(input => input.id), commandIds: [], nonDiscardableConversations: inputs.map(input => input.conversationId).filter(Boolean) } : {}) }
  }));
  const scripting = { executeScript: vi.fn(async ({ target, func }: any): Promise<any[]> => {
    const documentId = (saved.tabDocuments as Record<string, string> | undefined)?.[target.tabId];
    return func && target.documentIds?.includes(documentId)
      ? [{ documentId, frameId: 0, result: tabs.find(tab => tab.id === target.tabId)?.url }] : [];
  }), insertCSS: async () => {} };
  const browserNavigator = { onLine: true };
  // The worker's clock, which `advance` moves on: its once-a-minute checks run again only after it.
  let clockOffset = 0;
  const WorkerDate = class extends Date { static override now() { return Date.now() + clockOffset; } };
  const advance = (ms: number) => { clockOffset += ms; };
  const context = vm.createContext({
    Date: WorkerDate,
    navigator: browserNavigator,
    chrome: {
      ...(rendered ? { debugger: debuggerApi } : {}),
      storage: { local, session },
      windows,
      runtime: { getManifest: () => ({ version: '2.0.5' }), reload: runtimeReload, onMessage: event, onInstalled: event, onStartup: event },
      tabs: { query, get: async (id: number) => tabs.find(tab => tab.id === id), remove, reload, create, update, sendMessage, onCreated: event, onUpdated: tabUpdated, onRemoved: event },
      alarms: { onAlarm: event, create: () => {}, clear: async () => true },
      scripting
    },
    createBrowserControl: () => ({ pump: async () => {}, revoke: async () => hooks.revoke?.() }),
    fetch, URL, URLSearchParams, AbortController, setTimeout, clearTimeout, TextEncoder, console
  });
  vm.runInContext(activeTabsSource, context);
  vm.runInContext(`${source}\nglobalThis.testMaintenance = { load, maintain, releaseTab, serializeTab, noteTabConversation, createChatTab, authorizeDocument, drainCommandAcks, reloadForExtensionUpdate, setWorkerStamp: (value) => { workerStampValue = value; }, events: HANDLERS.events, bind: HANDLERS.bind, closed: HANDLERS.closed, loadFailure: HANDLERS.load_failure, correlate: HANDLERS.correlate, unpair: HANDLERS.unpair, pair: HANDLERS.pair, applyRequestedBrowserPreferences };`, context);
  const api = context.testMaintenance as { releaseTab(...args: any[]): Promise<any>; serializeTab(tab: number, operation: () => Promise<any>): Promise<any>; noteTabConversation(source: any, conversationId: string): Promise<any>; applyRequestedBrowserPreferences(request: object): Promise<void>; authorizeDocument(sender: unknown, message: unknown): Promise<any>; load(): Promise<void>; maintain(): Promise<void>; createChatTab(url: string, background: boolean): Promise<Tab> };
  await api.load();
  Object.assign(api, { query });
  const updated = (id: number, change: object) => tabUpdated.addListener.mock.calls[0]![0](id, change, tabs.find(tab => tab.id === id));
  vm.runInContext('Object.assign(testMaintenance, { offerStopTurns, noteTabConversation, ackCommand })', context);
  return { ...api, scripting, updated, update, advance, navigator: browserNavigator, drainCommandAcks: (context.testMaintenance as any).drainCommandAcks as () => Promise<any>, events: (context.testMaintenance as any).events as (message: any, sender: any, source: any) => Promise<any>, bind: (context.testMaintenance as any).bind as (message: any, sender: any, source: any) => Promise<any>, correlate: (context.testMaintenance as any).correlate as (message: any, sender: any, source: any) => Promise<any>, closed: (context.testMaintenance as any).closed as (message: any, sender: any, source: any) => Promise<any>, loadFailure: (context.testMaintenance as any).loadFailure as (message: any, sender: any, source: any) => Promise<any>, unpair: (context.testMaintenance as any).unpair as () => Promise<any>, pair: (context.testMaintenance as any).pair as () => Promise<any>, reloadForExtensionUpdate: (context.testMaintenance as any).reloadForExtensionUpdate as (...args: any[]) => Promise<void>, setWorkerStamp: (context.testMaintenance as any).setWorkerStamp as (value: string) => void, query, create, sendMessage, tabs, fetch, windows, remove, reload, runtimeReload, local, localSaved, saved };
}

describe('one browser maintenance flight per desktop outbox publication', () => {
  it.each(['same', 'missing', 'wrong-document', 'wrong-url', 'wrong-frame', 'replaced-during-proof'])('uses exact Chrome document proof for loading+URL events (%s)', async scenario => {
    const h = await worker([]);
    const tab = { id: 7, url: `https://chatgpt.com/c/${secondId}` };
    h.tabs.push(tab);
    const sender = { tab, documentId: 'source-document', frameId: 0, url: tab.url };
    const source = await h.authorizeDocument(sender, { navigationEpoch: 1 });
    await h.noteTabConversation(source, secondId);
    const originalUrl = tab.url;
    tab.url = 'https://chatgpt.com/';
    h.scripting.executeScript.mockImplementationOnce(async () => {
      if (scenario === 'replaced-during-proof') await h.authorizeDocument({ ...sender, documentId: 'replacement', url: tab.url }, { navigationEpoch: 2 });
      return scenario === 'missing' ? [] : [{
        documentId: scenario === 'wrong-document' ? 'replacement' : sender.documentId,
        frameId: scenario === 'wrong-frame' ? 3 : 0,
        result: scenario === 'wrong-url' ? originalUrl : tab.url
      }];
    });
    h.updated(7, { status: 'loading', url: tab.url });
    await new Promise<void>(resolve => setImmediate(resolve));
    await h.serializeTab(7, async () => {});
    expect(h.scripting.executeScript).toHaveBeenCalledWith(expect.objectContaining({
      target: { tabId: 7, documentIds: ['source-document'] }, injectImmediately: true
    }));
    if (scenario === 'same' || scenario === 'replaced-during-proof') {
      expect((h.saved.terminalDocuments as any)?.[7]).toBeUndefined();
      expect((h.saved.tabDocuments as any)?.[7]).toBe(scenario === 'same' ? 'source-document' : 'replacement');
      expect(h.fetch.mock.calls.some(([url]) => new URL(url).pathname === '/closed')).toBe(false);
    } else {
      expect(h.fetch.mock.calls.some(([url]) => new URL(url).pathname === '/closed')).toBe(true);
    }
  });

  it('bounds a frozen document probe and ignores its late reply after releasing navigation', async () => {
    vi.useFakeTimers();
    try {
      const h = await worker([]), tab = { id: 7, url: `https://chatgpt.com/c/${secondId}` };
      h.tabs.push(tab);
      const source = await h.authorizeDocument({ tab, documentId: 'frozen', frameId: 0, url: tab.url }, { navigationEpoch: 1 });
      await h.noteTabConversation(source, secondId);
      let finish!: (value: any[]) => void;
      h.scripting.executeScript.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
      tab.url = 'https://chatgpt.com/';
      h.updated(7, { status: 'loading', url: tab.url });
      let released = false;
      const drained = h.serializeTab(7, async () => { released = true; });
      await vi.advanceTimersByTimeAsync(2999);
      expect(released).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await drained;
      expect(released).toBe(true);
      finish([{ documentId: 'frozen', frameId: 0, result: tab.url }]);
      await vi.advanceTimersByTimeAsync(0);
      expect(h.fetch.mock.calls.filter(([url]) => new URL(url).pathname === '/closed')).toHaveLength(1);
      expect(h.create).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });

  it.each([true, false])('does not take a chat leaving ChatGPT\'s "could not be loaded" page for the user closing it (reported: %s)', async reported => {
    // #1086: Retry on ChatGPT's load-failure surface (pressed by the page's own recovery or by the
    // user) took the tab to the home page, and the app paused the chat's recovery as if closed.
    const h = await worker([]);
    const tab: Tab = { id: 7, url: `https://chatgpt.com/c/${secondId}`, active: false };
    h.tabs.push(tab);
    const sender = { tab, documentId: 'failed-document', frameId: 0, url: tab.url };
    const source = await h.authorizeDocument(sender, { navigationEpoch: 1 });
    await h.noteTabConversation(source, secondId);
    if (reported) expect(await h.loadFailure({ conversationId: secondId }, sender, source)).toEqual({ ok: true });
    // The page reported departure while Chrome is navigating to home; its
    // committed tab.url still names the now-left conversation.
    tab.pendingUrl = 'https://chatgpt.com/';
    await h.closed({ conversationId: secondId }, sender, source);
    const closes = h.fetch.mock.calls.filter(([url]) => new URL(url).pathname === '/closed')
      .map(([, init]) => JSON.parse(String(init!.body)));
    expect(closes).toEqual([{ conversationId: secondId, manual: !reported }]);
  });

  it('accepts a load-failure report only for the chat its own document shows', async () => {
    const h = await worker([]);
    const tab = { id: 7, url: `https://chatgpt.com/c/${secondId}`, active: false };
    h.tabs.push(tab);
    const sender = { tab, documentId: 'failed-document', frameId: 0, url: tab.url };
    const source = await h.authorizeDocument(sender, { navigationEpoch: 1 });
    await h.noteTabConversation(source, secondId);
    expect(await h.loadFailure({ conversationId: firstId }, sender, source)).toEqual({ ok: false });
    expect(await h.loadFailure({ conversationId: 'not-a-chat' }, sender, source)).toEqual({ ok: false });
  });

  it.each(['left-over', 'recent', 'active', 'listed', 'typed-into', 'no-list'])('closes a start page the app opened for a message it no longer lists (%s)', async mode => {
    // 2.1.41 bug hunt: a new chat's opening tab outlived its message (claimed, then the chosen browser
    // changed and the app restarted) and sat on ChatGPT's start page for 13 hours. The cancel path's
    // close entry never came. A marked, untouched start page the app no longer lists now closes.
    const inputs = mode === 'listed' ? [{ id: firstId, conversationId: null }] : [];
    const h = await worker(inputs, undefined, {}, {}, mode === 'no-list' ? undefined : new Set<number>());
    const url = `https://chatgpt.com/?cos-input=${firstId}#cos-input=${firstId}`;
    h.tabs.push({ id: 7, url, active: mode === 'active', lastAccessed: Date.now() - (mode === 'recent' ? 60_000 : 13 * 3_600_000) } as any);
    await h.authorizeDocument({ tab: { id: 7 }, documentId: 'opening', frameId: 0, url }, { navigationEpoch: 1 });
    h.sendMessage.mockImplementation(async (_tab, message: any) =>
      (message.type === 'clf-close-cancelled-opening' ? { safe: mode !== 'typed-into' } : { ok: true, ready: true }) as never);
    await h.maintain();
    await new Promise<void>(resolve => setImmediate(resolve));
    if (mode === 'left-over') expect(h.remove).toHaveBeenCalledWith(7);
    else expect(h.remove).not.toHaveBeenCalledWith(7);
    expect(h.create).not.toHaveBeenCalled();
  });
  it.each(['left-over', 'live', 'typed-into'])('closes the start page of a worker or handoff the app no longer lists (%s)', async mode => {
    // 2.1.41 bug hunt: a worker that failed before its first message (memory-starved VM) left its
    // `?clf=` start page open after the run had parked.
    const h = await worker([], undefined, {}, {}, new Set<number>());
    if (mode === 'live') h.fetch.mockImplementation(async (input: string) => ({ ok: true, status: 200, json: async () => new URL(input).pathname === '/hello'
      ? { app: 'chat-on-steroids', bridge: BRIDGE_PROTOCOL, compatible: true, paired: true }
      : { ok: true, inputs: [], background: true, inputOpeningIds: [], commandIds: ['df36e44ae2a5446f'] } }));
    const url = 'https://chatgpt.com/?clf=df36e44ae2a5446f#clf=df36e44ae2a5446f';
    h.tabs.push({ id: 7, url, lastAccessed: Date.now() - 10 * 60_000 } as any);
    await h.authorizeDocument({ tab: { id: 7 }, documentId: 'worker', frameId: 0, url }, { navigationEpoch: 1 });
    h.sendMessage.mockImplementation(async (_tab, message: any) =>
      (message.type === 'clf-close-cancelled-opening' ? { safe: mode !== 'typed-into' && message.command === 'df36e44ae2a5446f' } : { ok: true, ready: true }) as never);
    await h.maintain();
    await new Promise<void>(resolve => setImmediate(resolve));
    if (mode === 'left-over') expect(h.remove).toHaveBeenCalledWith(7);
    else expect(h.remove).not.toHaveBeenCalledWith(7);
  });

  it('creates a small owned restore size, then minimizes without changing geometry again', async () => {
    const h = await worker([]);
    h.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ app: 'chat-on-steroids', bridge: BRIDGE_PROTOCOL, compatible: true, paired: true, ok: true, inputs: [{ id: firstId, conversationId: null }], background: true, browserWindowBounds: { left: -1510, top: 220, width: 800, height: 600 } }) });
    await h.maintain();
    await h.createChatTab('https://chatgpt.com/?synthetic-layout', true);
    expect(h.windows.create).toHaveBeenCalledWith(expect.objectContaining({ focused: false, left: -1510, top: 220, width: 800, height: 600 }));
    expect(h.windows.update).toHaveBeenCalledExactlyOnceWith(80, { state: 'minimized', focused: false });
  });
  it('places an offered worker in its unfocused background window with discard protection', async () => {
    const h = await worker([]);
    let offered = true;
    h.fetch.mockImplementation(async (input) => ({ ok: true, status: 200, json: async () => {
      if (new URL(input).pathname === '/hello') return { app: 'chat-on-steroids', bridge: BRIDGE_PROTOCOL, compatible: true, paired: true };
      const placement = offered ? { id: firstId, background: true, model: 'gpt-5.6-sol', reasoningEffort: 'medium' } : null;
      offered = false;
      return { ok: true, placement, inputs: [], background: true };
    } }));
    await h.maintain();
    expect(h.windows.create).toHaveBeenCalledWith(expect.objectContaining({ focused: false, width: 800, height: 600 }));
    expect(h.windows.update).toHaveBeenCalledWith(80, { state: 'minimized', focused: false });
    expect(h.windows.update).toHaveBeenCalledTimes(1);
    expect(h.update).toHaveBeenCalledWith(1, { autoDiscardable: false });
    expect(String(h.create.mock.calls[0]?.[0]?.url)).toContain('model=gpt-5.6-sol&reasoning_effort=medium');
    await h.maintain();
    expect(h.create).toHaveBeenCalledTimes(1);
  });
  it.each(['ready', 'loading'])('renders an owned fresh worker before its composer hydrates (%s)', async readiness => {
    const rendered = new Set<number>(), h = await worker([], undefined, {}, {}, rendered);
    let offered = true, live = true;
    h.fetch.mockImplementation(async input => ({ ok: true, status: 200, json: async () => {
      if (new URL(input).pathname === '/hello') return { app: 'chat-on-steroids', bridge: BRIDGE_PROTOCOL, compatible: true, paired: true };
      const placement = offered ? { id: firstId, background: true } : null; offered = false;
      return { ok: true, placement, commandIds: live ? [firstId] : [], inputs: [], background: true };
    } }));
    h.create.mockImplementation(async ({ url, windowId }) => {
      const tab = { id: 1, windowId, ...(readiness !== 'loading' ? { url } : { pendingUrl: url }) };
      h.tabs.push(tab); return tab;
    });
    await h.maintain();
    if (readiness === 'loading') {
      expect([...rendered]).toEqual([]);
      const tab = h.tabs[0]!; tab.url = tab.pendingUrl; delete tab.pendingUrl;
      await h.authorizeDocument({ tab, documentId: 'worker-document', frameId: 0, url: tab.url }, { navigationEpoch: 1 });
      h.updated(1, { status: 'complete' });
    }
    await vi.waitFor(() => expect([...rendered]).toEqual([1]));
    expect(h.windows.update).toHaveBeenCalledWith(80, { state: 'minimized', focused: false });
    expect(h.update.mock.calls.some(([, patch]) => patch.active)).toBe(false);
    live = false; await h.maintain();
    expect([...rendered]).toEqual([]);
    expect(h.create).toHaveBeenCalledTimes(1);
  });
  it.each(['foreign-tab', 'retired-command', 'changed-marker', 'contradictory-marker', 'foreign-route', 'expired'])('does not lend worker rendering custody to %s', async scenario => {
    const rendered = new Set<number>();
    const original = `https://chatgpt.com/?clf=${firstId}#clf=${firstId}`;
    const h = await worker([], undefined, {}, { discardProtectedTabs: scenario === 'foreign-tab' ? {} : {
      7: { commandId: firstId, at: Date.now() - (scenario === 'expired' ? 31 * 60_000 : 0), conversationId: null }
    } }, rendered);
    h.tabs.push({ id: 7, url: scenario === 'changed-marker' ? `https://chatgpt.com/?clf=${secondId}` :
      scenario === 'contradictory-marker' ? `https://chatgpt.com/?clf=${firstId}#clf=${secondId}` :
      scenario === 'foreign-route' ? `https://chatgpt.com/c/${secondId}` : original });
    if (scenario === 'foreign-route') h.saved.tabConversations = { 7: secondId };
    h.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true, app: 'chat-on-steroids',
      bridge: BRIDGE_PROTOCOL, compatible: true, paired: true, commandIds: scenario === 'retired-command' ? [] : [firstId], inputs: [] }) });
    await h.maintain();
    expect([...rendered]).toEqual([]);
    expect(h.create).not.toHaveBeenCalled();
  });
  // #1086 (2.1.41, Windows VM): a worker tab got its rendering lease only at the next status pass, up
  // to 40 s after it opened. Until then the hidden, throttled page loaded, chose its model and waited for
  // ChatGPT's composer so slowly that workers missed their start deadline. Its page asks for the lease
  // the moment it registers.
  it('renders a command tab as soon as its page registers, without waiting for the next pass', async () => {
    const rendered = new Set<number>(), marker = `https://chatgpt.com/?clf=${firstId}`;
    const h = await worker([], undefined, {}, { discardProtectedTabs: { 7: { commandId: firstId, at: Date.now(), url: marker, conversationId: null } } }, rendered);
    const tab = { id: 7, url: marker }; h.tabs.push(tab);
    h.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true, app: 'chat-on-steroids',
      bridge: BRIDGE_PROTOCOL, compatible: true, paired: true, commandIds: [firstId], inputs: [], nonDiscardableConversations: [] }) });
    await h.authorizeDocument({ tab, documentId: 'first', frameId: 0, url: marker }, { navigationEpoch: 1 });
    await vi.waitFor(() => expect([...rendered]).toEqual([7]));
  });
  it('releases command rendering after document replacement and hands a bound worker to ordinary live activity', async () => {
    const rendered = new Set<number>(), marker = `https://chatgpt.com/?clf=${firstId}`;
    const h = await worker([], undefined, {}, { discardProtectedTabs: { 7: { commandId: firstId, at: Date.now(), url: marker, conversationId: null } } }, rendered);
    const tab = { id: 7, url: marker }; h.tabs.push(tab);
    let liveChat = false;
    h.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true, app: 'chat-on-steroids',
      bridge: BRIDGE_PROTOCOL, compatible: true, paired: true, commandIds: [firstId], inputs: [],
      nonDiscardableConversations: liveChat ? [secondId] : [] }) });
    await h.authorizeDocument({ tab, documentId: 'first', frameId: 0, url: marker }, { navigationEpoch: 1 });
    await h.maintain(); expect([...rendered]).toEqual([7]);
    await h.authorizeDocument({ tab, documentId: 'replacement', frameId: 0, url: marker }, { navigationEpoch: 1 });
    await h.maintain(); expect([...rendered]).toEqual([]);
    tab.url = `https://chatgpt.com/c/${secondId}`;
    liveChat = true; await h.maintain(); expect([...rendered]).toEqual([7]);
    liveChat = false; await h.maintain(); expect([...rendered]).toEqual([]);
  });

  it('durably replays an exact saved input ACK after HTTP loss and worker restart without sending text', async () => {
    // A previous extension version already took durable custody. New Web sends are retired,
    // but existing receipts must still survive failure/restart and reach the original route.
    const receipt = { id: firstId, owner: '7:original-document:0', conversationId: 'conversation-a', messageId: 'native-user-a' };
    const h = await worker([], undefined, {commandAckOutbox: [{kind: 'input', ...receipt, queuedAt: Date.now()}]});
    h.fetch.mockImplementation(async () => ({ ok: false, status: 503, json: async () => ({}) } as never));
    await h.drainCommandAcks();
    expect(h.localSaved.commandAckOutbox).toEqual([expect.objectContaining({ kind: 'input', ...receipt })]);
    const restarted = await worker([], undefined, JSON.parse(JSON.stringify(h.localSaved)));
    await restarted.drainCommandAcks();
    const requests = restarted.fetch.mock.calls.filter(([url]) => new URL(url).pathname === '/input/ack');
    expect(requests).toHaveLength(1);
    expect(JSON.parse(String(requests[0]?.[1]?.body))).toEqual(receipt);
    expect(restarted.localSaved.commandAckOutbox).toEqual([]);
    expect(restarted.create).not.toHaveBeenCalled();
    expect(restarted.sendMessage).not.toHaveBeenCalled();
  });

  it('binds an exact input project before publishing tool evidence and retains the batch on rejection', async () => {
    const h = await worker([]);
    const conversationId = 'cccccccc-dddd-4eee-8fff-aaaaaaaaaaaa';
    h.tabs.push({ id: 7, url: `https://chatgpt.com/c/${conversationId}` });
    const sender = { tab: { id: 7 }, documentId: 'project-document', frameId: 0, url: h.tabs[0]!.url };
    const source = await h.authorizeDocument(sender, { navigationEpoch: 1 });
    const message = { conversationId, projectInput: { id: firstId, owner: '7:project-document:1' }, entries: [{ conversationId, event: { kind: 'tool_evidence', time: Date.now(), calls: [{ requestId: 'exact-request', tool: 'read' }] } }] };
    const original = h.fetch.getMockImplementation()!;
    let accepted = false;
    h.fetch.mockImplementation(async (url, init) => new URL(url).pathname === '/input/bind'
      ? { ok: true, status: 200, json: async () => ({ ok: accepted }) } : original(url, init));
    expect((await h.events(message, sender, source)).ok).toBe(false);
    expect(h.fetch.mock.calls.some(([url]) => new URL(url).pathname === '/events')).toBe(false);
    accepted = true;
    expect((await h.events(message, sender, source)).projectBound).toBe(firstId);
    const routes = h.fetch.mock.calls.map(([url]) => new URL(url).pathname);
    expect(routes.indexOf('/events')).toBeGreaterThan(routes.lastIndexOf('/input/bind'));
    h.fetch.mockClear();
    expect((await h.events({ ...message, projectInput: { id: firstId, owner: '7:another-document:1' } }, sender, source)).ok).toBe(false);
    expect(h.fetch).not.toHaveBeenCalled();
  });
  it('binds the reserved opening before route promotion releases provisional history', async () => {
    const h = await worker([]);
    const conversationId = 'dddddddd-eeee-4fff-8aaa-bbbbbbbbbbbb';
    const tab = { id: 7, url: `https://chatgpt.com/?cos-input=${firstId}` }; h.tabs.push(tab);
    const sender = { tab: { id: 7 }, documentId: 'opening-document', frameId: 0, url: tab.url };
    const source = await h.authorizeDocument(sender, { navigationEpoch: 0 });
    const event = { kind: 'model_selection', model: 'gpt-5.6-sol', time: Date.now() };
    await h.events({ entries: [{ event }] }, sender, source);
    expect(h.fetch.mock.calls.some(([url]) => new URL(url).pathname === '/events')).toBe(false);
    tab.url = `https://chatgpt.com/c/${conversationId}`;
    const message = { conversationId, projectInput: { id: firstId, owner: '7:opening-document:0' } };
    const original = h.fetch.getMockImplementation()!;
    let accepted = false;
    h.fetch.mockImplementation(async (url, init) => new URL(url).pathname === '/input/bind'
      ? { ok: true, status: 200, json: async () => ({ ok: accepted }) } : original(url, init));

    expect((await h.bind(message, sender, source)).ok).toBe(false);
    expect(h.fetch.mock.calls.some(([url]) => new URL(url).pathname === '/events')).toBe(false);
    accepted = true;
    expect(await h.bind(message, sender, source)).toMatchObject({ ok: true, projectBound: firstId });
    const routes = h.fetch.mock.calls.map(([url]) => new URL(url).pathname);
    expect(routes.indexOf('/events')).toBeGreaterThan(routes.lastIndexOf('/input/bind'));
    const histories = h.fetch.mock.calls.filter(([url]) => new URL(url).pathname === '/events');
    expect(histories).toHaveLength(1);
    expect(JSON.parse(String(histories[0]![1]?.body))).toMatchObject({ conversationId, events: [event] });
    expect(h.create).not.toHaveBeenCalled(); expect(h.sendMessage).not.toHaveBeenCalled();
  });
  it('binds an exact fresh opening before publishing its first request correlation', async () => {
    const h = await worker([]);
    const conversationId = 'dddddddd-eeee-4fff-8aaa-bbbbbbbbbbbb';
    h.tabs.push({ id: 7, url: `https://chatgpt.com/c/${conversationId}` });
    const sender = { tab: { id: 7 }, documentId: 'opening-document', frameId: 0, url: h.tabs[0]!.url };
    const source = await h.authorizeDocument(sender, { navigationEpoch: 1 });
    // The accepted Send owned epoch 0; same-document SPA promotion registered epoch 1.
    // The app still validates the exact full owner, while the worker proves the live document.
    const message = { conversationId, projectInput: { id: firstId, owner: '7:opening-document:0' },
      calls: [{ requestId: 'first-opening-request', tool: 'read' }] };
    const original = h.fetch.getMockImplementation()!;
    let accepted = false;
    h.fetch.mockImplementation(async (url, init) => new URL(url).pathname === '/input/bind'
      ? { ok: true, status: 200, json: async () => ({ ok: accepted }) } : original(url, init));

    expect((await h.correlate(message, sender, source)).ok).toBe(false);
    expect(h.fetch.mock.calls.some(([url]) => new URL(url).pathname === '/correlations')).toBe(false);
    accepted = true;
    expect((await h.correlate(message, sender, source)).data).toMatchObject({ projectBound: firstId });
    const routes = h.fetch.mock.calls.map(([url]) => new URL(url).pathname);
    expect(routes.indexOf('/correlations')).toBeGreaterThan(routes.lastIndexOf('/input/bind'));
  });
  it.each(['wrong-owner', 'new-document', 'new-route'] as const)('does not publish an opening binding or correlation after %s takes ownership', async reason => {
    const h = await worker([]);
    const conversationId = 'eeeeeeee-ffff-4aaa-8bbb-cccccccccccc';
    h.tabs.push({ id: 7, url: `https://chatgpt.com/c/${conversationId}` });
    const sender = { tab: { id: 7 }, documentId: 'opening-document', frameId: 0, url: h.tabs[0]!.url };
    const source = await h.authorizeDocument(sender, { navigationEpoch: 2 });
    const message = { conversationId, projectInput: { id: firstId,
      owner: reason === 'wrong-owner' ? '7:other-document:1' : '7:opening-document:1' },
      calls: [{ requestId: 'stale-opening-request', tool: 'read' }] };
    const original = h.fetch.getMockImplementation()!;
    h.fetch.mockImplementation(async (url, init) => {
      if (new URL(url).pathname !== '/input/bind') return original(url, init);
      if (reason === 'new-document') await h.authorizeDocument({ ...sender, documentId: 'replacement-document' }, { navigationEpoch: 2 });
      if (reason === 'new-route') h.tabs[0]!.url = `https://chatgpt.com/c/${secondId}`;
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    });

    expect((await h.correlate(message, sender, source)).ok).toBe(false);
    expect(h.fetch.mock.calls.some(([url]) => new URL(url).pathname === '/correlations')).toBe(false);
    h.tabs[0]!.url = sender.url;
    await h.authorizeDocument(sender, { navigationEpoch: 2 });
    expect((await h.bind(message, sender, source)).ok).toBe(false);
    expect(h.fetch.mock.calls.some(([url]) => new URL(url).pathname === '/events')).toBe(false);
  });
  it('acknowledges preferences without replaying a change over a newer popup value', async () => {
    const h = await worker([]);
    const request = { nonce: firstId, expiresAt: Date.now() + 60000, patch: { overwrite: false, durations: true } };
    await h.applyRequestedBrowserPreferences(request);
    expect(h.localSaved).toMatchObject({ renderStreamEnabled: false, showStreamTimes: true });
    h.localSaved.renderStreamEnabled = true;
    await h.applyRequestedBrowserPreferences(request);
    expect(h.local.set).toHaveBeenCalledTimes(1);
    expect(h.localSaved.renderStreamEnabled).toBe(true);
    const receipts = h.fetch.mock.calls.filter(([url]) => new URL(url).pathname === '/browser/preferences').map(([, init]) => JSON.parse(String(init?.body)));
    expect(receipts).toEqual([expect.objectContaining({ nonce: firstId, values: { overwrite: false, durations: true } }), expect.objectContaining({ nonce: firstId, values: { overwrite: false, durations: true } })]);
    await h.applyRequestedBrowserPreferences({ nonce: secondId, expiresAt: Date.now() + 60000, patch: {} });
    expect(JSON.parse(String(h.fetch.mock.calls.filter(([url]) => new URL(url).pathname === '/browser/preferences').at(-1)?.[1]?.body)).values).toEqual({ overwrite: true, durations: true });
  });
  it('does not replay a preference write interrupted after its durable reservation', async () => {
    const h = await worker([]);
    h.saved.browserPreferenceReceipt = { nonce: firstId, values: null, error: 'Write was interrupted' };
    await h.applyRequestedBrowserPreferences({ nonce: firstId, expiresAt: Date.now() + 60000, patch: { durations: true } });
    expect(h.local.set).not.toHaveBeenCalled();
    expect(JSON.parse(String(h.fetch.mock.calls.filter(([url]) => new URL(url).pathname === '/browser/preferences').at(-1)?.[1]?.body))).toMatchObject({ values: null, error: 'Write was interrupted' });
  });
  it('reuses its own minimized window and never minimizes a user window', async () => {
    const h = await worker([]);
    h.tabs.push({ id: 90, windowId: 3, url: 'https://chatgpt.com/c/user-chat' });
    await Promise.all([h.createChatTab('https://chatgpt.com/?first', true), h.createChatTab('https://chatgpt.com/?second', true)]);
    expect(h.windows.create).toHaveBeenCalledTimes(1);
    expect(h.windows.create).toHaveBeenCalledWith(expect.objectContaining({ width: 800, height: 600, focused: false }));
    expect(h.create.mock.calls.every(([args]) => args.windowId === 80)).toBe(true);
    expect(h.windows.update).toHaveBeenCalledExactlyOnceWith(80, { state: 'minimized', focused: false });
    h.create.mockRejectedValueOnce(new Error('tab failed'));
    await expect(h.createChatTab('https://chatgpt.com/?third', true)).rejects.toThrow('tab failed');
    expect(h.windows.create).toHaveBeenCalledTimes(1);
    h.windows.get.mockRejectedValueOnce(new Error('window closed'));
    await h.createChatTab('https://chatgpt.com/?fourth', true);
    expect(h.windows.create).toHaveBeenCalledTimes(2);
  });
  it('coalesces simultaneous maintenance passes while status is pending', async () => {
    const h = await worker([]);
    let release!: () => void, entered!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    const reached = new Promise<void>(resolve => { entered = resolve; });
    const original = h.fetch.getMockImplementation()!;
    h.fetch.mockImplementation(async (url, init) => {
      if (new URL(url).pathname === '/status') { entered(); await held; }
      return original(url, init);
    });
    const one = h.maintain();
    await reached;
    const two = h.maintain();
    expect(two).toBe(one);
    expect(h.fetch.mock.calls.filter(([url]) => new URL(url).pathname === '/status')).toHaveLength(1);
    release();
    await Promise.all([one, two]);
    await h.maintain();
    expect(h.fetch.mock.calls.filter(([url]) => new URL(url).pathname === '/status')).toHaveLength(2);
    expect(h.create).not.toHaveBeenCalled();
  });

});

describe('Stop owns one exact existing or newly opened browser document', () => {
  const command = () => ({ id: '1122334455667700', conversationId: firstId, turnId: 'exact-turn', expiresAt: Date.now() + 120000 });
  it('opens once and delivers after the elected new page registers', async () => {
    const h = await worker([]) as any;
    const request = command();
    await Promise.all([h.offerStopTurns([request]), h.offerStopTurns([request])]);
    expect(h.create).toHaveBeenCalledExactlyOnceWith({ url: `https://chatgpt.com/c/${firstId}`, active: true });
    expect(h.sendMessage).not.toHaveBeenCalled();
    expect(h.localSaved.stopOpenings[request.id]).toMatchObject({ tab: 1, turnId: 'exact-turn', conversationId: firstId });
    h.tabs[0].url = h.tabs[0].pendingUrl; delete h.tabs[0].pendingUrl;
    const source = await h.authorizeDocument({ tab: { id: 1 }, documentId: 'opened-stop', frameId: 0, url: h.tabs[0].url }, { navigationEpoch: 1 });
    await h.noteTabConversation(source, firstId);
    await h.offerStopTurns([request]);
    expect(h.sendMessage).toHaveBeenCalledWith(1, { type: 'clf-stop-turn', id: request.id, conversationId: firstId, turnId: request.turnId }, { documentId: 'opened-stop' });
    expect(h.create).toHaveBeenCalledTimes(1);
  });
  it.each(['loading', 'unregistered'])('elects an existing %s exact tab instead of opening another', async mode => {
    const h = await worker([]) as any;
    h.tabs.push({ id: 7, [mode === 'loading' ? 'pendingUrl' : 'url']: `https://chatgpt.com/c/${firstId}` });
    const request = command();
    await h.offerStopTurns([request]); await h.offerStopTurns([request]);
    expect(h.create).not.toHaveBeenCalled();
    expect(h.sendMessage).not.toHaveBeenCalled();
    expect(h.localSaved.stopOpenings[request.id].tab).toBe(7);
  });
  it.each(['closed', 'navigated', 'lost-create-reply'])('retains spent opening custody across suspension after %s', async mode => {
    const h = await worker([]) as any;
    const request = command();
    if (mode === 'lost-create-reply') h.create.mockRejectedValueOnce(new Error('ambiguous creation'));
    await h.offerStopTurns([request]);
    expect(h.create).toHaveBeenCalledTimes(1);
    const restarted = await worker([], undefined, JSON.parse(JSON.stringify(h.localSaved))) as any;
    if (mode === 'navigated') restarted.tabs.push({ id: 1, url: `https://chatgpt.com/c/${secondId}` });
    await restarted.offerStopTurns([request]);
    expect(restarted.create).not.toHaveBeenCalled();
    expect(restarted.sendMessage).not.toHaveBeenCalled();
  });
  it('does not treat query failure or an expired command as permission to open', async () => {
    const h = await worker([]) as any;
    h.query.mockRejectedValueOnce(new Error('Chrome unavailable'));
    await h.offerStopTurns([command()]);
    expect(h.create).not.toHaveBeenCalled();
    await h.offerStopTurns([{ ...command(), expiresAt: Date.now() - 1 }]);
    expect(h.create).not.toHaveBeenCalled();
  });
  it('requires durable opening custody before creating a tab', async () => {
    const h = await worker([]) as any;
    h.local.set.mockRejectedValueOnce(new Error('disk failure'));
    await h.offerStopTurns([command()]);
    expect(h.create).not.toHaveBeenCalled();
  });
  it('targets only the registered conversation document, never opens a tab, and ignores navigation', async () => {
    const h = await worker([]) as any;
    h.tabs.push({ id: 7, url: `https://chatgpt.com/c/${firstId}` });
    h.tabs.push({ id: 8, url: `https://chatgpt.com/c/${secondId}` });
    const source = await h.authorizeDocument({ tab: { id: 7 }, documentId: 'stop-document', frameId: 0, url: h.tabs[0].url }, { navigationEpoch: 1 });
    await h.noteTabConversation(source, firstId);
    const command = { id: '1122334455667788', conversationId: firstId, turnId: 'exact-turn' };
    h.offerStopTurns([command]);
    await vi.waitFor(() => expect(h.sendMessage).toHaveBeenCalledWith(7, { type: 'clf-stop-turn', ...command }, { documentId: 'stop-document' }));
    expect(h.create).not.toHaveBeenCalled();
    h.sendMessage.mockClear(); h.tabs[0].url = `https://chatgpt.com/c/${secondId}`;
    h.offerStopTurns([{ ...command, id: '1122334455667799' }]);
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(h.sendMessage).not.toHaveBeenCalled();
    expect(h.create).not.toHaveBeenCalled();
  });
  it('retains exact turn identity in the existing ACK journal across restart', async () => {
    const h = await worker([]) as any;
    h.fetch.mockImplementation(async () => ({ ok: false, status: 503, json: async () => ({}) }));
    await h.ackCommand('1122334455667788', 'sent', null, firstId, null, 'stop-document', null, 'exact-turn');
    expect(h.localSaved.commandAckOutbox[0]).toMatchObject({ turnId: 'exact-turn', conversationId: firstId });
    const restarted = await worker([], undefined, JSON.parse(JSON.stringify(h.localSaved)));
    await restarted.drainCommandAcks();
    const ack = restarted.fetch.mock.calls.find(([url]) => new URL(url).pathname === '/commands/ack');
    expect(JSON.parse(String(ack?.[1]?.body))).toMatchObject({ turnId: 'exact-turn', conversationId: firstId, client: 'stop-document' });
    expect(restarted.sendMessage).not.toHaveBeenCalled();
  });
});

it('ignores retired catalog and plugin publications without reopening helpers or erasing their saved owners', async () => {
  const retained = {
    modelCatalogOwner: {nonce: secondId, tab: 77},
    modelCatalogTarget: {nonce: secondId, tab: 77, url: 'https://chatgpt.com/'},
    pluginRefreshOwner: {id: secondId, tab: 78}
  };
  const h = await worker([], {nonce: firstId, expiresAt: Date.now() + 60_000, allowOpen: true}, {}, structuredClone(retained));
  const original = h.fetch.getMockImplementation()!;
  h.fetch.mockImplementation(async (url, init) => {
    if (new URL(url).pathname === '/plugin-refresh') return {ok: true, status: 200, json: async () => ({requests: [{id: firstId, appId: 'asdk_app_synthetic'}]})};
    const reply = await original(url, init);
    return new URL(url).pathname === '/status' ? {...reply, json: async () => ({...await reply.json() as object, pluginRefreshRequests: [{}]})} : reply;
  });
  await h.maintain();
  expect(h.create).not.toHaveBeenCalled();
  expect(h.fetch.mock.calls.some(([url]) => ['/models', '/plugin-refresh'].includes(new URL(url).pathname))).toBe(false);
  for (const [key, value] of Object.entries(retained)) expect(h.saved[key], key).toEqual(value);
});

it.each(['pending', 'empty', 'unavailable'] as const)('ignores retired Project and input publications without opening, offering, or erasing saved custody (%s)', async state => {
  vi.useFakeTimers();
  try {
    const opening = {[firstId]: {tab: 7, stage: 'ready', project: `g-p-${'a'.repeat(32)}`}};
    const owner = {id: secondId, tab: 8, openedAt: Date.now()};
    const h = await worker([{id: firstId, conversationId: null, project: opening[firstId].project}], undefined,
      {inputOpenings: structuredClone(opening)}, {projectCreateOwner: owner});
    h.tabs.push({id: 7, url: `https://chatgpt.com/g/${opening[firstId].project}/project?cos-input=${firstId}`},
      {id: 8, url: `https://chatgpt.com/projects?cos-project-create=${secondId}`});
    h.sendMessage.mockResolvedValue({ok: false});
    const original = h.fetch.getMockImplementation()!;
    h.fetch.mockImplementation(async (url, init) => {
      const reply = await original(url, init);
      return new URL(url).pathname === '/status' ? {...reply, json: async () => ({...await reply.json() as object,
        inputOpeningIds: [firstId], projectCreateRequests: state === 'pending'
          ? [{id: secondId, projectId: firstId, name: 'Synthetic', state: 'requested'}] : state === 'empty' ? [] : null})} : reply;
    });
    await h.maintain();
    await vi.advanceTimersByTimeAsync(30_000);
    h.updated(7, {status: 'complete'});
    await vi.advanceTimersByTimeAsync(0);
    await h.maintain();
    expect(h.create).not.toHaveBeenCalled();
    expect(h.update.mock.calls.some(([, patch]) => 'url' in patch)).toBe(false);
    expect(h.remove).not.toHaveBeenCalled();
    expect(h.sendMessage.mock.calls.some(([, message]) => /clf-(?:project-create|desktop-input|input-reuse|prepare-desktop-input)/.test(message.type))).toBe(false);
    expect(h.fetch.mock.calls.some(([url]) => /^\/(?:project-create|input\/(?!ack|bind))/.test(new URL(url).pathname))).toBe(false);
    expect(h.localSaved.inputOpenings).toEqual(opening);
    expect(h.saved.projectCreateOwner).toEqual(owner);
  } finally { vi.useRealTimers(); }
});

it('releases a departed legacy input document before accepting current project history', async () => {
  const h = await worker([]);
  const tab = {id: 7, url: `https://chatgpt.com/c/${secondId}`}; h.tabs.push(tab);
  const sender = {tab, documentId: 'reused-document', frameId: 0, url: tab.url};
  const old = await h.authorizeDocument(sender, {navigationEpoch: 1});
  await h.noteTabConversation(old, secondId);
  tab.url = `https://chatgpt.com/?cos-input=${firstId}`;
  await h.serializeTab(7, () => h.releaseTab(7, secondId, sender.documentId, 1));
  tab.url = `https://chatgpt.com/c/${firstId}`;
  const current = await h.authorizeDocument({...sender, url: tab.url}, {navigationEpoch: 2});
  expect((await h.events({conversationId: firstId, projectInput: {id: firstId, owner: '7:reused-document:2'},
    entries: [{event: {kind: 'model_selection', model: 'synthetic', time: Date.now()}}]}, {...sender, url: tab.url}, current)).ok).toBe(true);
  const routes = h.fetch.mock.calls.map(([url]) => new URL(url).pathname);
  expect(routes).toContain('/closed');
  expect(routes.indexOf('/input/bind')).toBeGreaterThan(routes.indexOf('/closed'));
  expect(routes.indexOf('/events')).toBeGreaterThan(routes.indexOf('/input/bind'));
  expect(routes).not.toContain('/input/claim');
  expect(h.create).not.toHaveBeenCalled();
});

it('keeps extension update custody across an app hold and commits only a ready matching build', async () => {
  const h = await worker([]);
  h.setWorkerStamp('aaaaaaaaaaaa');
  const original = h.fetch.getMockImplementation()!;
  let finish!: (reply: unknown) => void;
  h.fetch.mockImplementation(async (url, init) => new URL(url).pathname === '/extension/update'
    ? {ok: true, status: 200, json: () => new Promise(resolve => { finish = resolve; })} : original(url, init));
  const run = () => h.reloadForExtensionUpdate({build: 'bbbbbbbbbbbb', busy: false}, new Set(), new Set(), new Set());
  const held = run();
  await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
  await run(); // The existing owner keeps a second update from racing the first.
  expect(h.fetch.mock.calls.filter(([url]) => new URL(url).pathname === '/extension/update')).toHaveLength(1);
  finish({ok: true, hold: 'app-busy'});
  await held;
  expect(h.runtimeReload).not.toHaveBeenCalled();
  expect(h.localSaved.extensionReloadAttempt).toBeUndefined();
  const ready = run();
  await vi.waitFor(() => expect(h.fetch.mock.calls.filter(([url]) => new URL(url).pathname === '/extension/update')).toHaveLength(2));
  finish({ok: true, build: 'bbbbbbbbbbbb', ready: true});
  await ready;
  expect(h.runtimeReload).toHaveBeenCalledTimes(1);
  expect(h.localSaved.extensionReloadAttempt).toBe('aaaaaaaaaaaa>bbbbbbbbbbbb');
});
