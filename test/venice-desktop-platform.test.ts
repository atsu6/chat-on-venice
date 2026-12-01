/** Portable adapter tests. Native Windows capture still needs a Windows desktop. */
import { randomUUID } from 'node:crypto';
import { beforeAll, afterAll, afterEach, expect, it, vi } from 'vitest';
const selected = vi.hoisted(() => ({ platform: 'win32' as NodeJS.Platform, dispatched: [] as NodeJS.Platform[], register: undefined as undefined | typeof import('../src/main/mcp/tools-desktop.js').registerVeniceDesktopTools }));
vi.mock('electron', () => ({ safeStorage: {
  isAsyncEncryptionAvailable: async () => true, getSelectedStorageBackend: () => 'unknown',
  encryptStringAsync: async (value: string) => Buffer.from(value),
  decryptStringAsync: async (value: Buffer) => ({ result: value.toString(), shouldReEncrypt: false })
}, shell: {}, clipboard: {} }));
// Import the real selector after the gateway graph has loaded: importing it from
// this mock factory would load the gateway through its native/kernel cycle first.
vi.mock('../src/main/mcp/tools-desktop.js', () => ({
  registerVeniceDesktopTools: (reg: import('../src/main/mcp/kernel.js').SurfaceRegistrar) => {
    selected.dispatched.push(selected.platform);
    selected.register!(reg, selected.platform);
  }
}));
import { registerWindowsDesktopTools } from '../src/main/mcp/tools-desktop-windows.js';
import { registerVeniceDesktopTools } from '../src/main/mcp/tools-desktop.js';
import { veniceToolGateway as gateway } from '../src/main/venice-tool-gateway.js';
import { createRegistrar } from '../src/main/mcp/kernel.js';
import { defaultConfig, initConfigPath, saveConfig, getConfig, effectiveCapabilities } from '../src/main/config.js';
import { initDurableStore } from '../src/main/durable.js';
import { createSession, initSessionStore, readEvents } from '../src/main/session/store.js';
import { initSecretsPath } from '../src/main/secrets.js';
import * as computer from '../src/main/computer/index.js';
import { makeTempDir, removeTempDir } from './helpers.js';

let base: string, sessionId: string;
const sender = { browserId: 'a'.repeat(32), tabId: 3, documentId: 'synthetic-windows-document' };
const target = { id: 42, title: 'Synthetic Windows fixture', process: 'fixture.exe', x: 0, y: 0, width: 640, height: 480, state: 'open' as const };
const state: Awaited<ReturnType<typeof computer.getWindowState>> = {
  window: target, snapshotId: 1, uiUnavailable: null,
  elements: [{ ref: 'synthetic-ref', automationId: '', imageBounds: null, imageCenter: null, role: 'button', name: 'Fixture action', bounds: { x: 1, y: 2, width: 30, height: 20 }, enabled: true, offscreen: false }], screenshot: null
};
const request = (runId: string, args: Record<string, unknown> = {}) => ({ runId, callId: randomUUID(), surface: 'desktop' as const, tool: 'observe', args: { what: 'window', window: target.id, screenshot: false, ...args } });
const grant = (screen = true) => gateway.grant(sessionId, [base], sender, false, false, false, screen);
beforeAll(async () => {
  selected.register = (await vi.importActual<typeof import('../src/main/mcp/tools-desktop.js')>('../src/main/mcp/tools-desktop.js')).registerVeniceDesktopTools;
  base = await makeTempDir('venice-desktop-platform-');
  initConfigPath(base); initSessionStore(base); initDurableStore(base); initSecretsPath(base);
  await saveConfig({ ...defaultConfig(), capabilities: { ...defaultConfig().capabilities, screen: true }, roots: [{ name: 'synthetic', path: base }] });
  sessionId = (await createSession({ title: 'Synthetic Windows adapter owner' })).id;
});
afterEach(() => { selected.platform = 'win32'; selected.dispatched.length = 0; vi.restoreAllMocks(); });
afterAll(async () => { await gateway.stop(); await removeTempDir(base); });

it.each(['darwin', 'win32'] as const)('registers only the shared read-only observation on %s, even when control is exposed', platform => {
  selected.platform = platform;
  const caps = { ...effectiveCapabilities(getConfig()), screen: true, control: true, clipboardRead: true, clipboardWrite: true };
  const reg = createRegistrar(null, { roots: [], caps, readOnly: false }, 'desktop');
  registerVeniceDesktopTools(reg);
  expect(reg.registered()).toEqual(['observe']);
});
it('preserves the ordinary Windows MCP vocabulary outside the Venice adapter', () => {
  const reg = createRegistrar(null, { roots: [], caps: { ...effectiveCapabilities(getConfig()), screen: true, control: true }, readOnly: false }, 'desktop');
  registerWindowsDesktopTools(reg);
  expect(reg.registered()).toContain('get_window_state');
  expect(reg.registered()).toContain('click');
  expect(reg.registered()).not.toContain('observe');
});
it.each(['darwin', 'win32'] as const)('does not register observation with screen disabled on %s', platform => {
  selected.platform = platform;
  const caps = { ...effectiveCapabilities(getConfig()), screen: false, control: true };
  const reg = createRegistrar(null, { roots: [], caps, readOnly: false }, 'desktop');
  registerVeniceDesktopTools(reg);
  expect(reg.registered()).toEqual([]);
});
it.each(['linux', 'freebsd'] as const)('does not silently use the numeric-window backend on %s', platform => {
  selected.platform = platform;
  let schema: import('zod').z.ZodType | undefined;
  const reg = createRegistrar(null, { roots: [], caps: effectiveCapabilities(getConfig()), readOnly: false }, 'desktop', (_name, declaration) => { schema = declaration.inputSchema; });
  registerVeniceDesktopTools(reg);
  if (platform === 'linux') {
    expect(reg.registered()).toEqual(['observe']);
    expect(schema!.safeParse({ what: 'window', window: 42 }).success).toBe(false);
    expect(schema!.safeParse({ what: 'snapshot', window_id: 'w-synthetic' }).success).toBe(true);
  } else expect(reg.registered()).toEqual([]);
});
it('routes a Windows observation through the existing kernel, persists exact attribution and replays without recapture', async () => {
  const native = vi.spyOn(computer, 'getWindowState').mockResolvedValue(state);
  const g = await grant(), call = request(g.runId);
  const reply = await gateway.call(call, sender);
  expect(reply).toMatchObject({ state: 'completed', result: { content: [{ type: 'text', text: expect.stringContaining('Fixture action') }] } });
  expect(selected.dispatched).toEqual(['win32']);
  expect(native).toHaveBeenCalledExactlyOnceWith({ window: 42, maxWidth: undefined, maxElements: undefined, includeScreenshot: false, includeUi: true });
  gateway.revoke(g.runId);
  expect(await gateway.call(call, sender)).toEqual(reply);
  expect((await gateway.call(request(g.runId), sender)).error).toBe('RUN_REVOKED');
  expect(native).toHaveBeenCalledTimes(1);
  const calls = (await readEvents(sessionId, { limit: 100 })).filter(event => event.kind === 'tool_call');
  expect(calls).toHaveLength(1);
  expect(calls[0]).toMatchObject({ call: { tool: 'observe', attribution: 'host_admitted' } });
});
it('keeps Windows screen consent independent of file/write/shell and rejects control aliases', async () => {
  const native = vi.spyOn(computer, 'getWindowState');
  const old = await grant(false);
  expect((await gateway.call(request(old.runId), sender)).error).toBe('TOOL_NOT_GRANTED');
  const g = await grant();
  expect(g.write).toBeUndefined(); expect(g.shell).toBeUndefined();
  for (const tool of ['computer', 'click', 'get_window_state', 'linux_observe', 'exec_command']) {
    expect((await gateway.call({ ...request(g.runId), tool }, sender)).error).toBe('TOOL_NOT_GRANTED');
  }
  expect(native).not.toHaveBeenCalled();
});
it('validates Windows arguments and the authenticated document before calling native', async () => {
  const native = vi.spyOn(computer, 'getWindowState');
  const g = await grant();
  expect((await gateway.call(request(g.runId), { ...sender, documentId: 'other-document' })).error).toBe('RUN_NOT_AUTHORIZED');
  for (const args of [{ window: -1 }, { window: '42' }, { click: true }, { what: 'ui', screenshot: true }]) {
    expect((await gateway.call(request(g.runId, args), sender)).result).toMatchObject({ isError: true });
  }
  expect(native).not.toHaveBeenCalled();
});
it('returns one separate PNG block and keeps its bytes out of observation text on Windows', async () => {
  const data = Buffer.from('synthetic Windows pixels').toString('base64');
  vi.spyOn(computer, 'getWindowState').mockResolvedValue({ ...state, screenshot: {
    data, frameId: 2, width: 640, height: 480, region: { x: 0, y: 0, width: 640, height: 480 }, scale: 1, focused: false, captureMode: 'window', windowId: 42
  } });
  const g = await grant();
  expect((await gateway.call(request(g.runId, { screenshot: true, max_width: 640 }), sender)).result).toMatchObject({ content: [
    { type: 'text', text: expect.not.stringContaining(data) }, { type: 'image', data, mimeType: 'image/png' }
  ] });
});
it.each(['revoke', 'screen'] as const)('withholds Windows data if %s changes during native capture', async change => {
  let entered!: () => void, release!: () => void;
  const ready = new Promise<void>(resolve => { entered = resolve; });
  const hold = new Promise<void>(resolve => { release = resolve; });
  vi.spyOn(computer, 'getWindowState').mockImplementationOnce(async () => { entered(); await hold; return state; });
  const original = getConfig(), g = await grant(), pending = gateway.call(request(g.runId), sender);
  await Promise.race([ready, pending.then(reply => { expect(reply.result).not.toMatchObject({ isError: true }); })]);
  if (change === 'revoke') gateway.revoke(g.runId);
  else await saveConfig({ ...original, capabilities: { ...original.capabilities, screen: false } });
  release();
  try {
    const reply = await pending;
    expect(reply.result).toMatchObject({ isError: true });
    expect(JSON.stringify(reply)).not.toContain('Fixture action');
  } finally { if (change === 'screen') await saveConfig(original); }
});
