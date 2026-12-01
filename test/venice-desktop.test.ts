import { randomUUID } from 'node:crypto';
import { beforeAll, afterAll, afterEach, expect, it, vi } from 'vitest';
vi.mock('electron', () => ({ safeStorage: {
  isAsyncEncryptionAvailable: async () => true, getSelectedStorageBackend: () => 'unknown',
  encryptStringAsync: async (value: string) => Buffer.from(value),
  decryptStringAsync: async (value: Buffer) => ({ result: value.toString(), shouldReEncrypt: false })
}, shell: {}, clipboard: {} }));
// Deterministic macOS adapter for this synthetic contract test on every host.
// The opt-in native harness separately exercises actual platform dispatch and OS permissions.
vi.mock('../src/main/mcp/tools-desktop.js', async () => {
  const { registerMacOSDesktopTools } = await import('../src/main/mcp/tools-desktop-macos.js');
  const { guardDesktopTools } = await import('../src/main/mcp/desktop-caller.js');
  return { registerVeniceDesktopTools: (reg: import('../src/main/mcp/kernel.js').SurfaceRegistrar) => registerMacOSDesktopTools(guardDesktopTools(reg)) };
});
import { veniceToolGateway as gateway, type VeniceSender } from '../src/main/venice-tool-gateway.js';
import { createRegistrar } from '../src/main/mcp/kernel.js';
import { defaultConfig, initConfigPath, saveConfig, getConfig, effectiveCapabilities } from '../src/main/config.js';
import { initDurableStore, readDurable } from '../src/main/durable.js';
import { createSession, initSessionStore, readEvents } from '../src/main/session/store.js';
import { initSecretsPath } from '../src/main/secrets.js';
import * as computer from '../src/main/computer/index.js';
import { makeTempDir, removeTempDir } from './helpers.js';
import type { VeniceRunGrant, VeniceToolCallRequest } from '../src/shared/venice-integration.js';

let base: string, sessionId: string;
const sender: VeniceSender = { browserId: 'a'.repeat(32), tabId: 3, documentId: 'synthetic-desktop-document' };
const grant = (screen = true) => gateway.grant(sessionId, [base], sender, false, false, false, screen);
const request = (runId: string, args: Record<string, unknown> = {}): VeniceToolCallRequest => ({ runId, callId: randomUUID(), surface: 'desktop', tool: 'observe', args: { what: 'window', window: 42, screenshot: false, ...args } });
const state: Awaited<ReturnType<typeof computer.getWindowState>> = {
  window: { id: 42, title: 'Synthetic observation only', process: 'Synthetic', x: 0, y: 0, width: 640, height: 480, state: 'open' },
  snapshotId: 1, uiUnavailable: null, elements: [{ ref: 'synthetic-ref', automationId: '', imageBounds: null, imageCenter: null, role: 'button', name: 'Synthetic button', bounds: { x: 1, y: 2, width: 30, height: 20 }, enabled: true, offscreen: false }],
  screenshot: null
};
const shot = (data: string): computer.Screenshot => ({ data, frameId: 2, width: 640, height: 480, region: { x: 0, y: 0, width: 640, height: 480 }, scale: 1, focused: false, captureMode: 'window', windowId: 42 });
beforeAll(async () => {
  base = await makeTempDir('venice-desktop-'); initConfigPath(base); initSessionStore(base); initDurableStore(base); initSecretsPath(base);
  await saveConfig({ ...defaultConfig(), capabilities: { ...defaultConfig().capabilities, screen: true }, roots: [{ name: 'synthetic', path: base }] });
  sessionId = (await createSession({ title: 'Synthetic Desktop owner' })).id;
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => { await gateway.stop(); await removeTempDir(base); });

it('keeps screen OFF for old read, write and shell grants; no native observation occurs', async () => {
  const observe = vi.spyOn(computer, 'getWindowState');
  for (const [write, shell] of [[false, false], [true, false], [false, true]]) {
    const g = await gateway.grant(sessionId, [base], sender, write, shell);
    expect(g.screen).toBeUndefined(); expect(g.tools).not.toContain('desktop/observe');
    expect((await gateway.call(request(g.runId), sender)).error).toBe('TOOL_NOT_GRANTED');
  }
  expect(observe).not.toHaveBeenCalled();
});
it('observes through the existing schema/kernel with exact run identity, records once and replays after revoke', async () => {
  const observe = vi.spyOn(computer, 'getWindowState').mockResolvedValue(state);
  const g = await grant(), req = request(g.runId);
  expect(g.write).toBeUndefined(); expect(g.shell).toBeUndefined();
  const [first, repeat] = await Promise.all([gateway.call(req, sender), gateway.call(req, sender)]);
  expect(first).toMatchObject({ state: 'completed', result: { content: [{ type: 'text', text: expect.stringContaining('synthetic-ref') }] } });
  expect(repeat).toEqual(first); expect(observe).toHaveBeenCalledTimes(1);
  expect(observe).toHaveBeenCalledWith(expect.objectContaining({ window: 42, includeScreenshot: false, includeUi: true }));
  const calls = (await readEvents(sessionId, { limit: 100 })).filter(row => row.kind === 'tool_call');
  expect(calls).toHaveLength(1); expect(calls[0]).toMatchObject({ call: { tool: 'observe', attribution: 'host_admitted' } });
  gateway.revoke(g.runId); expect(await gateway.call(req, sender)).toEqual(first);
  expect((await gateway.call(request(g.runId), sender)).error).toBe('RUN_REVOKED'); expect(observe).toHaveBeenCalledTimes(1);
});
it('never upgrades observation into computer/browser/clipboard control or accepts a different document', async () => {
  const g = await grant();
  for (const tool of ['computer', 'browser', 'exec_command', 'read', 'write_stdin']) {
    expect((await gateway.call({ ...request(g.runId), tool }, sender)).error).toBe('TOOL_NOT_GRANTED');
  }
  expect((await gateway.call(request(g.runId), { ...sender, documentId: 'different' })).error).toBe('RUN_NOT_AUTHORIZED');
  expect((await gateway.call({ ...request(g.runId), surface: 'core' }, sender)).error).toBe('TOOL_NOT_GRANTED');
  const caps = effectiveCapabilities(getConfig());
  const reg = createRegistrar(null, { roots: [], caps, readOnly: false }, 'desktop');
  expect(await reg.invokeHostAdmitted('computer', {}, { type: 'venice', screen: true, runId: g.runId, sessionId, roots: [], current: () => true })).toMatchObject({ isError: true });
  expect(await reg.invokeHostAdmitted('observe', {}, { type: 'venice', runId: g.runId, sessionId, roots: [], current: () => true })).toMatchObject({ isError: true, content: [{ text: 'TOOL_NOT_GRANTED' }] });
});
it('validates observe arguments and honors live screen permission before touching native state', async () => {
  const observe = vi.spyOn(computer, 'getWindowState').mockResolvedValue(state), g = await grant(), config = getConfig();
  expect((await gateway.call(request(g.runId, { window: -1 }), sender)).result).toMatchObject({ isError: true });
  await saveConfig({ ...config, capabilities: { ...config.capabilities, screen: false } });
  try { expect((await gateway.call(request(g.runId), sender)).result).toMatchObject({ isError: true }); expect(observe).not.toHaveBeenCalled(); }
  finally { await saveConfig(config); }
});
it.each(['revoke', 'screen'])('withholds an in-flight screenshot when %s changes', async change => {
  let release!: () => void, entered!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; }), ready = new Promise<void>(resolve => { entered = resolve; });
  vi.spyOn(computer, 'getWindowState').mockImplementationOnce(async () => { entered(); await hold; return state; });
  const g = await grant(), config = getConfig(), pending = gateway.call(request(g.runId), sender);
  await ready;
  if (change === 'revoke') gateway.revoke(g.runId); else await saveConfig({ ...config, capabilities: { ...config.capabilities, screen: false } });
  release();
  try { expect((await pending).result).toMatchObject({ isError: true }); expect(JSON.stringify(await pending)).not.toContain('synthetic-ref'); }
  finally { await saveConfig(config); }
});
it('returns a bounded native image without converting it into textual base64', async () => {
  const png = Buffer.from('synthetic image bytes').toString('base64');
  vi.spyOn(computer, 'getWindowState').mockResolvedValue({ ...state, screenshot: shot(png) } as Awaited<ReturnType<typeof computer.getWindowState>>);
  const g = await grant(), reply = await gateway.call(request(g.runId, { screenshot: true }), sender);
  expect(reply.result).toMatchObject({ content: [{ type: 'text', text: expect.not.stringContaining(png) }, { type: 'image', data: png, mimeType: 'image/png' }] });
});
it('refuses oversized screenshot publication instead of truncating image bytes', async () => {
  vi.spyOn(computer, 'getWindowState').mockResolvedValue({ ...state, screenshot: shot('A'.repeat(1_010_000)) } as Awaited<ReturnType<typeof computer.getWindowState>>);
  const g = await grant(); expect((await gateway.call(request(g.runId, { screenshot: true }), sender)).error).toBe('RESULT_TOO_LARGE');
});
it('requires an explicit app checkbox, persists screen consent without write/shell and never mutates global roots', async () => {
  gateway.setApprovalUi({ notify: () => {}, context: async () => ({ sessionId, sessionTitle: 'Synthetic owner', project: null }) });
  const reply = gateway.requestGrant({ requestId: randomUUID(), tools: ['core/read'], instructionSummary: 'Synthetic observation' }, sender, 'https://venice.ai/chat/synthetic');
  await vi.waitFor(() => expect(gateway.pendingApprovals()).toHaveLength(1)); const row = gateway.pendingApprovals()[0]!;
  await gateway.chooseApprovalRoots(row.id, [base]); await gateway.answerApproval(row.id, true, false, false, true);
  const approved = await reply; if (!('runId' in approved)) throw new Error(approved.error);
  const saved = await readDurable<Array<{ value: VeniceRunGrant }>>('venice-grants');
  expect(saved?.find(row => row.value.runId === approved.runId)?.value).toMatchObject({ screen: true, tools: ['core/read', 'desktop/observe'] });
  expect(getConfig().ui.desktopUnattributed).not.toBe(true);
});
