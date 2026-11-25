import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { load } from 'js-yaml';
import { expect, it, vi } from 'vitest';
import { anyWindowFocused, createDesktopNoticePresenter, desktopNoticeDecision, revealNoticeTarget } from '../src/main/desktop-notification.js';
import { APP_USER_MODEL_ID, configureAppUserModelId } from '../src/main/app-user-model-id.js';
import { createVeniceNotifications } from '../src/main/venice-notifications.js';
import type { VeniceRunGrant } from '../src/shared/venice-integration.js';

function fixture() {
  const state = { enabled: true, supported: true, focused: false, now: 1000 };
  const cache = new Map<string, number>(), notices: EventEmitter[] = [];
  const show = vi.fn(), retain = vi.fn(), log = vi.fn(), click = vi.fn();
  const construct = vi.fn(function (this: EventEmitter, _options: { title: string; body: string }) {
    const notice = Object.assign(new EventEmitter(), { show }); notices.push(notice); return notice;
  });
  const create = (options: { title: string; body: string }) => new (construct as unknown as new (value: typeof options) => EventEmitter & { show(): void })(options);
  const present = createDesktopNoticePresenter({ create, cache, retain, log, now: () => state.now, supported: () => state.supported, focused: () => state.focused });
  const send = (scope?: string, title = 'Synthetic title') => present({ title, body: 'Synthetic body', click, enabled: state.enabled, scope });
  return { state, cache, notices, construct, show, retain, log, click, send };
}

it.each([
  [{ enabled: false, focused: false, supported: true, duplicate: false }, 'disabled'],
  [{ enabled: true, focused: true, supported: true, duplicate: false }, 'focused'],
  [{ enabled: true, focused: false, supported: false, duplicate: false }, 'unsupported'],
  [{ enabled: true, focused: false, supported: true, duplicate: true }, 'duplicate'],
  [{ enabled: true, focused: false, supported: true, duplicate: false }, 'show']
] as const)('decides from plain inputs %j', (input, expected) => expect(desktopNoticeDecision(input)).toBe(expected));

it.each(['enabled', 'focused', 'supported'] as const)('does not construct a native notice when %s forbids it', field => {
  const f = fixture(); f.state[field] = field === 'focused';
  expect(f.send()).toBe(false); expect(f.construct).not.toHaveBeenCalled(); expect(f.show).not.toHaveBeenCalled();
  if (field === 'supported') expect(f.log).not.toHaveBeenCalled();
  else expect(f.log).toHaveBeenCalledWith(`suppressed: ${field === 'focused' ? 'focused' : 'disabled'}`);
});
it('passes the title/body, retains the wrapper and binds its click', () => {
  const f = fixture(); expect(f.send()).toBe(true);
  expect(f.construct).toHaveBeenCalledExactlyOnceWith({ title: 'Synthetic title', body: 'Synthetic body' });
  expect(f.retain).toHaveBeenCalledWith(f.notices[0]); expect(f.show).toHaveBeenCalledOnce();
  f.notices[0]!.emit('click'); expect(f.click).toHaveBeenCalledOnce();
});
it('suppresses the same title for five minutes without extending the window on suppression', () => {
  const f = fixture(); f.send(); f.state.now += 299_999;
  expect(f.send()).toBe(false); expect(f.log).toHaveBeenCalledWith('suppressed: duplicate title within five minutes');
  f.state.now++; expect(f.send()).toBe(true); expect(f.show).toHaveBeenCalledTimes(2);
});
it('keeps different titles, owners, event kinds and approval requests independently actionable', () => {
  const f = fixture();
  for (const scope of ['finished:a:', 'failed:a:', 'needs-you:a:request-1', 'needs-you:a:request-2', 'finished:b:']) expect(f.send(scope)).toBe(true);
  expect(f.send('finished:a:')).toBe(false);
  expect(f.send('finished:a:', 'Another title')).toBe(true);
});
it('delivers if the duplicate cache cannot be read or written', () => {
  const f = fixture(); vi.spyOn(f.cache, 'get').mockImplementation(() => { throw new Error('Synthetic read error'); });
  vi.spyOn(f.cache, 'set').mockImplementation(() => { throw new Error('Synthetic write error'); });
  expect(f.send()).toBe(true); expect(f.show).toHaveBeenCalledOnce();
  expect(f.log.mock.calls.map(row => row[0])).toEqual(['duplicate cache unreadable; delivering', 'duplicate cache unwritable; delivering']);
});
it('logs a native failed event and releases the duplicate reservation', () => {
  const f = fixture(); f.send(); f.notices[0]!.emit('failed', {}, 'Synthetic OS refusal');
  expect(f.log).toHaveBeenCalledWith('OS delivery failed', 'Synthetic OS refusal');
  expect(f.send()).toBe(true); expect(f.show).toHaveBeenCalledTimes(2);
});
it('does not let a synchronous delivery exception poison later deliveries', () => {
  const f = fixture(); f.show.mockImplementationOnce(() => { throw new Error('Synthetic show failure'); });
  expect(f.send()).toBe(false); expect(f.send()).toBe(true);
  expect(f.log).toHaveBeenCalledWith('delivery failed', expect.any(Error));
});
it('does not consume a duplicate budget while focused, disabled or unsupported', () => {
  const f = fixture(); f.state.focused = true; f.send(); f.state.focused = false;
  f.state.enabled = false; f.send(); f.state.enabled = true;
  f.state.supported = false; f.send(); f.state.supported = true;
  expect(f.send()).toBe(true);
});
it('sees a focused secondary window and ignores destroyed windows', () => {
  const window = (focused: boolean, destroyed = false) => ({ isFocused: () => focused, isDestroyed: () => destroyed });
  expect(anyWindowFocused([window(false), window(true)])).toBe(true);
  expect(anyWindowFocused([window(false), window(true, true)])).toBe(false);
  expect(anyWindowFocused([])).toBe(false);
  expect(readFileSync('src/main/index.ts', 'utf8')).toContain('anyWindowFocused(BrowserWindow.getAllWindows())');
});
it.each([false, true])('shows, focuses and only then opens the target (minimized=%s)', minimized => {
  const order: string[] = [];
  revealNoticeTarget({ isDestroyed: () => false, isMinimized: () => minimized,
    restore: () => { order.push('restore'); }, show: () => { order.push('show'); }, focus: () => { order.push('focus'); } }, () => { order.push('target'); });
  expect(order).toEqual([...(minimized ? ['restore'] : []), 'show', 'focus', 'target']);
  const main = readFileSync('src/main/index.ts', 'utf8');
  expect(main).toContain('revealNoticeTarget(target, () => openVeniceNotification(');
  expect(main).toContain('open: (sessionId, approvalId) => {\n      if (quitting) return;');
});
it('does not activate a destroyed window', () => {
  const show = vi.fn(), focus = vi.fn(), open = vi.fn();
  revealNoticeTarget({ isDestroyed: () => true, isMinimized: () => false, restore: vi.fn(), show, focus }, open);
  expect(show).not.toHaveBeenCalled(); expect(focus).not.toHaveBeenCalled(); expect(open).not.toHaveBeenCalled();
});
it('sets the Windows notification identity before ready and matches the literal installer appId', () => {
  const app = { setAppUserModelId: vi.fn() }; configureAppUserModelId(app, 'win32');
  expect(app.setAppUserModelId).toHaveBeenCalledExactlyOnceWith('com.chatonsteroids.app');
  expect(APP_USER_MODEL_ID).toBe('com.chatonsteroids.app');
  expect((load(readFileSync('electron-builder.yml', 'utf8')) as { appId: string }).appId).toBe('com.chatonsteroids.app');
  const main = readFileSync('src/main/index.ts', 'utf8'), call = main.indexOf('configureAppUserModelId(app);');
  expect(call).toBeGreaterThan(0); expect(call).toBeLessThan(main.indexOf('app.requestSingleInstanceLock()'));
  expect(call).toBeLessThan(main.indexOf('app.whenReady()'));
});
it.each(['darwin', 'linux'] as const)('does not call the Windows identity API on %s', platform => {
  const app = { setAppUserModelId: vi.fn() }; configureAppUserModelId(app, platform); expect(app.setAppUserModelId).not.toHaveBeenCalled();
});

it('uses the real Venice owner/kind scope without hiding another chat or a failure behind a completion', async () => {
  const f = fixture();
  const notifier = createVeniceNotifications({ session: async () => ({ title: 'Same title' }), pending: () => [],
    enabled: () => true, supported: () => true, focused: () => false, now: () => f.state.now,
    sound: vi.fn(), phone: vi.fn(), failed: vi.fn(), open: vi.fn(),
    show: (title, body, click, scope) => {
      const present = createDesktopNoticePresenter({ create: options => Object.assign(new EventEmitter(), { show: () => { f.construct(options); } }),
        cache: f.cache, retain: vi.fn(), log: f.log, now: () => f.state.now, supported: () => true, focused: () => false });
      present({ title, body, click, scope, enabled: true });
    }
  });
  for (const [runId, sessionId, type] of [['first', 'a', 'completed'], ['repeated', 'a', 'completed'], ['failed', 'a', 'failed'], ['other', 'b', 'completed']] as const) {
    notifier.run({ runId, sessionId, tools: [], roots: [] } as unknown as VeniceRunGrant, { type, message: '' });
  }
  await notifier.drain();
  expect(f.construct.mock.calls.map(([options]) => options.body)).toEqual(['Venice task completed', 'Venice task failed', 'Venice task completed']);
  expect(f.log).toHaveBeenCalledExactlyOnceWith('suppressed: duplicate title within five minutes');
  expect(JSON.stringify(f.log.mock.calls)).not.toContain('Same title');
});
