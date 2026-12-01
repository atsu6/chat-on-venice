/** Linux adapter contracts on any host; backend replies are synthetic, not native evidence. */
import { randomFillSync, randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, afterAll, afterEach, expect, it, vi } from 'vitest';
const selected = vi.hoisted(() => ({ dispatched: [] as string[], register: undefined as undefined | typeof import('../src/main/mcp/tools-desktop.js').registerVeniceDesktopTools }));
const backend = vi.hoisted(() => ({ run: vi.fn(), version: vi.fn() }));
vi.mock('electron', () => ({ safeStorage: {
  isAsyncEncryptionAvailable: async () => true, getSelectedStorageBackend: () => 'unknown',
  encryptStringAsync: async (value: string) => Buffer.from(value),
  decryptStringAsync: async (value: Buffer) => ({ result: value.toString(), shouldReEncrypt: false })
}, shell: {}, clipboard: {} }));
// Avoid loading the gateway through the native/kernel cycle inside a partial mock factory.
vi.mock('../src/main/mcp/tools-desktop.js', () => ({ registerVeniceDesktopTools: (reg: import('../src/main/mcp/kernel.js').SurfaceRegistrar) => {
  selected.dispatched.push('linux'); selected.register!(reg, 'linux');
} }));
vi.mock('../src/main/computer/linux-agent-desktop.js', () => ({
  runLinuxDesktop: (...args: unknown[]) => backend.run(...args),
  checkLinuxDesktopVersion: () => backend.version()
}));
import { registerVeniceDesktopTools } from '../src/main/mcp/tools-desktop.js';
import { veniceToolGateway as gateway } from '../src/main/venice-tool-gateway.js';
import { createRegistrar } from '../src/main/mcp/kernel.js';
import { defaultConfig, initConfigPath, saveConfig, getConfig, effectiveCapabilities } from '../src/main/config.js';
import { initDurableStore } from '../src/main/durable.js';
import { createSession, initSessionStore, readEvents } from '../src/main/session/store.js';
import { initSecretsPath } from '../src/main/secrets.js';
import sharp from 'sharp';
import { registerLinuxDesktopObservationTool } from '../src/main/mcp/tools-desktop-linux.js';
import { makeTempDir, removeTempDir } from './helpers.js';

let base: string, sessionId: string;
const sender = { browserId: 'a'.repeat(32), tabId: 3, documentId: 'synthetic-linux-document' };
const window = { id: 'w-synthetic.1', title: 'Synthetic Linux fixture', app_name: 'synthetic-gtk', pid: 304, process_instance: 'synthetic-boot:4' };
const snapshot = { snapshot_id: 's123', complete: true, window: { id: window.id }, tree: { role: 'window', children: [{ ref_id: '@s123:e1', role: 'button', name: 'Fixture action' }] } };
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const good = (command: string, data: unknown) => ({ ok: true, command, data });
const request = (runId: string, args: Record<string, unknown>) => ({ runId, callId: randomUUID(), surface: 'desktop' as const, tool: 'observe', args });
const grant = (screen = true) => gateway.grant(sessionId, [base], sender, false, false, false, screen);
const text = (reply: Awaited<ReturnType<typeof gateway.call>>) => JSON.stringify(reply.result);
const config = async (values: { screen?: boolean; enabled?: boolean }) => {
  const previous = getConfig();
  await saveConfig({ ...previous, capabilities: { ...previous.capabilities, screen: values.screen ?? previous.capabilities.screen },
    ui: { ...previous.ui, linuxDesktopEnabled: values.enabled ?? previous.ui.linuxDesktopEnabled } });
};
beforeAll(async () => {
  selected.register = (await vi.importActual<typeof import('../src/main/mcp/tools-desktop.js')>('../src/main/mcp/tools-desktop.js')).registerVeniceDesktopTools;
  base = await makeTempDir('venice-desktop-linux-');
  initConfigPath(base); initSessionStore(base); initDurableStore(base); initSecretsPath(base);
  await saveConfig({ ...defaultConfig(), roots: [{ name: 'synthetic', path: base }] });
  sessionId = (await createSession({ title: 'Synthetic Linux adapter owner' })).id;
});
beforeEach(async () => {
  selected.dispatched.length = 0; backend.run.mockReset(); backend.version.mockReset(); backend.version.mockResolvedValue(undefined);
  await config({ screen: true, enabled: true });
  backend.run.mockImplementation(async ({ kind }: { kind: string }) => good(kind,
    kind === 'windows' ? [window] : kind === 'snapshot' ? snapshot : kind === 'screenshot' ? { data: png, format: 'png', width: 1, height: 1 } : []));
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => { await gateway.stop(); await removeTempDir(base); });

it('registers only observe on Linux even if control and clipboard are exposed', () => {
  const caps = { ...effectiveCapabilities(getConfig()), screen: true, control: true, clipboardRead: true, clipboardWrite: true };
  const reg = createRegistrar(null, { roots: [], caps, readOnly: false }, 'desktop');
  registerVeniceDesktopTools(reg);
  expect(reg.registered()).toEqual(['observe']);
  expect(backend.run).not.toHaveBeenCalled();
});
it('leaves observation unregistered when screen is not exposed', () => {
  const reg = createRegistrar(null, { roots: [], caps: { ...effectiveCapabilities(getConfig()), screen: false, control: true }, readOnly: false }, 'desktop');
  registerVeniceDesktopTools(reg); expect(reg.registered()).toEqual([]);
});
it('keeps screen independent of read/write/shell and never admits native input aliases', async () => {
  const denied = await grant(false);
  expect((await gateway.call(request(denied.runId, { what: 'windows' }), sender)).error).toBe('TOOL_NOT_GRANTED');
  const g = await grant(); expect(g.write).toBeUndefined(); expect(g.shell).toBeUndefined();
  for (const tool of ['linux_act', 'linux_observe', 'computer', 'click', 'exec_command']) {
    expect((await gateway.call({ ...request(g.runId, { what: 'windows' }), tool }, sender)).error).toBe('TOOL_NOT_GRANTED');
  }
  expect(backend.version).not.toHaveBeenCalled(); expect(backend.run).not.toHaveBeenCalled();
});
it.each(['screen', 'enabled'] as const)('refuses before native/version access when live %s is OFF', async setting => {
  const g = await grant(); await config({ [setting]: false });
  const reply = await gateway.call(request(g.runId, { what: 'windows' }), sender);
  expect(reply.result).toMatchObject({ isError: true });
  expect(text(reply)).toContain(setting === 'enabled' ? 'LINUX_DESKTOP_DISABLED' : 'TOOL_DISABLED');
  expect(backend.version).not.toHaveBeenCalled(); expect(backend.run).not.toHaveBeenCalled();
});
it('bounds Linux window inventory, records exact attribution and replays after revoke without native access', async () => {
  backend.run.mockResolvedValue(good('windows', Array.from({ length: 83 }, (_, n) => ({ ...window, id: `w-${n}` }))));
  const g = await grant(), call = request(g.runId, { what: 'windows' });
  const reply = await gateway.call(call, sender);
  expect(reply).toMatchObject({ state: 'completed', result: { structuredContent: { value: { total: 83, truncated: true } } } });
  expect((reply.result as { structuredContent: { value: { items: unknown[] } } }).structuredContent.value.items).toHaveLength(80);
  expect(selected.dispatched).toEqual(['linux']);
  expect(backend.version).toHaveBeenCalledTimes(1); expect(backend.run).toHaveBeenCalledExactlyOnceWith({ kind: 'windows' });
  gateway.revoke(g.runId); expect(await gateway.call(call, sender)).toEqual(reply);
  expect((await gateway.call(request(g.runId, { what: 'windows' }), sender)).error).toBe('RUN_REVOKED');
  expect(backend.run).toHaveBeenCalledTimes(1);
  const calls = (await readEvents(sessionId, { limit: 100 })).filter(event => event.kind === 'tool_call' && event.call.tool === 'observe');
  expect(calls.at(-1)).toMatchObject({ call: { attribution: 'host_admitted', tool: 'observe' } });
});
it('passes a returned string window identity to the existing AT-SPI snapshot owner', async () => {
  const g = await grant(), reply = await gateway.call(request(g.runId, { what: 'snapshot', window_id: window.id }), sender);
  expect(reply.result).toMatchObject({ structuredContent: { value: snapshot } });
  expect(backend.run.mock.calls.map(([arg]) => arg.kind)).toEqual(['windows', 'snapshot']);
  expect(backend.run.mock.calls[1]![0]).toMatchObject({ windowId: window.id, session: expect.stringMatching(/^cos-[a-f0-9]{40}$/) });
});
it('refuses foreign documents and macOS/Windows arguments without falling back to a display capture', async () => {
  const g = await grant();
  expect((await gateway.call(request(g.runId, { what: 'windows' }), { ...sender, documentId: 'other' })).error).toBe('RUN_NOT_AUTHORIZED');
  for (const args of [{ what: 'window', window: 42 }, { what: 'snapshot', window_id: 42 }, { what: 'snapshot', window_id: window.id, screenshot: true }, { what: 'screenshot', window_id: window.id }, { what: 'screenshot', display: 1 }]) {
    expect((await gateway.call(request(g.runId, args), sender)).result).toMatchObject({ isError: true });
  }
  expect(backend.run).not.toHaveBeenCalled();
});
it.each(['browser', 'self', 'duplicate'] as const)('refuses %s window snapshots before reading the accessibility tree', async kind => {
  backend.run.mockResolvedValueOnce(good('windows', kind === 'duplicate' ? [window, window] : [{ ...window, ...(kind === 'browser' ? { app_name: 'org.mozilla.firefox' } : { pid: process.pid }) }]));
  const g = await grant(), reply = await gateway.call(request(g.runId, { what: 'snapshot', window_id: window.id }), sender);
  expect(text(reply)).toContain('DESKTOP_TARGET_UNPROVEN'); expect(reply.result).toMatchObject({ isError: true });
  expect(backend.run).toHaveBeenCalledExactlyOnceWith({ kind: 'windows' });
});
it.each(['incomplete', 'wrong-window', 'invalid-ref'] as const)('withholds a %s snapshot instead of issuing unproven refs', async defect => {
  const data = { ...snapshot, ...(defect === 'incomplete' ? { complete: false } : defect === 'wrong-window' ? { window: { id: 'other' } } : { tree: { children: [{ ref_id: '@other:e1', name: 'private-invalid-tree' }] } }) };
  backend.run.mockImplementation(async ({ kind }: { kind: string }) => good(kind, kind === 'windows' ? [window] : data));
  const g = await grant(), reply = await gateway.call(request(g.runId, { what: 'snapshot', window_id: window.id }), sender);
  expect(text(reply)).toContain('DESKTOP_SNAPSHOT_UNPROVEN'); expect(text(reply)).not.toContain('private-invalid-tree');
});
it('publishes a separate PNG with explicit display scope, never pretending it is a window image', async () => {
  const g = await grant(), reply = await gateway.call(request(g.runId, { what: 'screenshot', display: 0 }), sender);
  expect(reply.result).toMatchObject({ content: [{ type: 'text', text: expect.stringContaining('"scope":"display"') }, { type: 'image', mimeType: 'image/png', data: png }], structuredContent: { value: { scope: 'display', display: 0, width: 1, height: 1 } } });
  const content = (reply.result as { content: Array<{ type: string; text?: string }> }).content;
  expect(content[0]!.text).not.toContain(png);
  expect(backend.run).toHaveBeenCalledExactlyOnceWith({ kind: 'screenshot', display: 0 });
});
it('rejects malformed screenshot bytes without echoing them or making a second capture', async () => {
  backend.run.mockResolvedValue(good('screenshot', { data: 'PRIVATE-NOT-PNG', format: 'png', width: 1, height: 1 }));
  const g = await grant(), reply = await gateway.call(request(g.runId, { what: 'screenshot', display: 0 }), sender);
  expect(reply.result).toMatchObject({ isError: true }); expect(text(reply)).toContain('DESKTOP_IMAGE_INVALID'); expect(text(reply)).not.toContain('PRIVATE-NOT-PNG');
  expect(backend.run).toHaveBeenCalledTimes(1);
});
it.each(['revoke', 'screen', 'enabled'] as const)('withholds screenshot pixels if %s changes during portal wait', async change => {
  let entered!: () => void, release!: () => void;
  const ready = new Promise<void>(resolve => { entered = resolve; }), hold = new Promise<void>(resolve => { release = resolve; });
  backend.run.mockImplementationOnce(async () => { entered(); await hold; return good('screenshot', { data: png, format: 'png', width: 1, height: 1 }); });
  const g = await grant(), pending = gateway.call(request(g.runId, { what: 'screenshot', display: 0 }), sender);
  await Promise.race([ready, pending.then(reply => { expect(reply.result).not.toMatchObject({ isError: true }); })]);
  if (change === 'revoke') gateway.revoke(g.runId); else await config({ [change]: false });
  release(); const reply = await pending;
  expect(reply.result).toMatchObject({ isError: true }); expect(text(reply)).not.toContain(png);
});
it('does not start a snapshot if its run is revoked while inventory is awaiting completion', async () => {
  let entered!: () => void, release!: () => void;
  const ready = new Promise<void>(resolve => { entered = resolve; }), hold = new Promise<void>(resolve => { release = resolve; });
  backend.run.mockImplementationOnce(async () => { entered(); await hold; return good('windows', [window]); });
  const g = await grant(), pending = gateway.call(request(g.runId, { what: 'snapshot', window_id: window.id }), sender);
  await Promise.race([ready, pending.then(reply => { expect(reply.result).not.toMatchObject({ isError: true }); })]);
  gateway.revoke(g.runId); release(); const reply = await pending;
  expect(reply.result).toMatchObject({ isError: true });
  expect(backend.run).toHaveBeenCalledExactlyOnceWith({ kind: 'windows' });
});

it.each(['pixels', 'bytes'] as const)('fits a large Linux display PNG into Venice transport by %s without another capture', async bound => {
  const sourceWidth = bound === 'pixels' ? 3200 : 1024, sourceHeight = bound === 'pixels' ? 1800 : 768;
  const pixels = bound === 'pixels'
    ? await sharp({ create: { width: sourceWidth, height: sourceHeight, channels: 3, background: '#175e69' } }).png().toBuffer()
    : await sharp(randomFillSync(Buffer.alloc(sourceWidth * sourceHeight * 3)), { raw: { width: sourceWidth, height: sourceHeight, channels: 3 } }).png().toBuffer();
  if (bound === 'pixels') expect(sourceWidth * sourceHeight).toBeGreaterThan(4_000_000);
  else expect(pixels.length).toBeGreaterThan(700_000);
  backend.run.mockResolvedValue(good('screenshot', { data: pixels.toString('base64'), format: 'png', width: sourceWidth, height: sourceHeight }));
  const g = await grant(), reply = await gateway.call(request(g.runId, { what: 'screenshot', display: 0 }), sender);
  expect(reply.error).toBeUndefined();
  const result = reply.result as { isError?: boolean; content: Array<{ type: string; data?: string }>; structuredContent: { value: Record<string, unknown> } };
  expect(result.isError).not.toBe(true);
  const output = Buffer.from(result.content.find(part => part.type === 'image')!.data!, 'base64');
  const metadata = await sharp(output).metadata();
  expect(output.length).toBeLessThanOrEqual(700_000); expect(metadata.width! * metadata.height!).toBeLessThanOrEqual(4_000_000);
  expect(result.structuredContent.value).toMatchObject({ scope: 'display', sourceWidth, sourceHeight, width: metadata.width, height: metadata.height, resized: true });
  expect(backend.run).toHaveBeenCalledExactlyOnceWith({ kind: 'screenshot', display: 0 });
});
it('preserves the ordinary Linux name and image budget for non-Venice callers', async () => {
  const pixels = await sharp({ create: { width: 3200, height: 1800, channels: 3, background: '#175e69' } }).png().toBuffer();
  backend.run.mockResolvedValue(good('screenshot', { data: pixels.toString('base64'), format: 'png', width: 3200, height: 1800 }));
  let handler!: (input: { what: 'screenshot'; display: 0 }) => Promise<import('../src/main/mcp/kernel.js').ToolResult>;
  const names: string[] = [];
  registerLinuxDesktopObservationTool({ exposedCaps: { screen: true }, register: (name: string, _config: unknown, run: typeof handler) => { names.push(name); handler = run; },
    guarded: (_capability: unknown, _name: unknown, run: () => unknown) => run() } as unknown as import('../src/main/mcp/kernel.js').SurfaceRegistrar);
  expect(names).toEqual(['linux_observe']);
  const result = await handler({ what: 'screenshot', display: 0 });
  expect(result.structuredContent).toMatchObject({ value: { width: 3200, height: 1800, resized: false } });
  expect(result.content?.find(part => part.type === 'image')).toMatchObject({ data: pixels.toString('base64') });
});
