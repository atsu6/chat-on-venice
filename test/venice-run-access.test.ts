import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
const h = vi.hoisted(() => ({ handlers: new Map<string, (event: any, payload: any) => Promise<any>>() }));
vi.mock('electron', () => ({
  ipcMain: { handle: (channel: string, fn: any) => h.handlers.set(channel, fn), removeHandler: (channel: string) => h.handlers.delete(channel) },
  BrowserWindow: class {}, clipboard: {}, dialog: {}, shell: {}, nativeTheme: { themeSource: 'system' },
  app: { on: vi.fn(), once: vi.fn(), getPath: () => '', getLocale: () => 'en-US', getVersion: () => '2.1.55', getAppPath: () => process.cwd(), isPackaged: false },
  safeStorage: { isAsyncEncryptionAvailable: async () => true, getSelectedStorageBackend: () => 'unknown', encryptStringAsync: async (value: string) => Buffer.from(value), decryptStringAsync: async (value: Buffer) => ({ result: value.toString(), shouldReEncrypt: false }) }
}));
import { VeniceToolGateway, veniceToolGateway as gateway } from '../src/main/venice-tool-gateway.js';
import { defaultConfig, initConfigPath, saveConfig } from '../src/main/config.js';
import { initDurableStore, flushDurable } from '../src/main/durable.js';
import { createSession, initSessionStore, flushSessions } from '../src/main/session/store.js';
import { initSecretsPath } from '../src/main/secrets.js';
import { registerIpc } from '../src/main/ipc.js';
import { configureChatProvider } from '../src/main/chat-provider.js';
import { makeTempDir, removeTempDir } from './helpers.js';
let base: string, sessionId: string;
const frame = {}, send = vi.fn(), webContents = { mainFrame: frame, send };
const window = { webContents, isDestroyed: () => false };
const event = { sender: webContents, senderFrame: frame };
const sender = { browserId: 'a'.repeat(32), tabId: 3, documentId: 'synthetic-access-document' };
const owned: string[] = [];
const grant = async (shell = false) => { const g = await gateway.grant(sessionId, [base], sender, false, shell); owned.push(g.runId); return g; };
const ipc = (channel: string, payload: unknown = undefined, source: unknown = event) => h.handlers.get(channel)!(source, payload);
beforeAll(async () => {
  base = await makeTempDir('venice-run-access-'); initConfigPath(base); initSessionStore(base); initDurableStore(base); initSecretsPath(base);
  await saveConfig({ ...defaultConfig(), roots: [{ name: 'synthetic', path: base }] });
  sessionId = (await createSession({ title: 'Synthetic Electron permission owner' })).id;
  configureChatProvider('venice'); registerIpc(() => window as never, () => {});
});
afterEach(async () => { for (const id of owned.splice(0)) gateway.revoke(id); await gateway.waitForRevocation(); vi.restoreAllMocks(); });
afterAll(async () => { await gateway.stop(); await flushSessions(); await flushDurable(); configureChatProvider('chatgpt'); await removeTempDir(base); });

it('projects only issued active grants without browser/document credentials and returns independent copies', async () => {
  const g = await grant(); const first = await ipc('venice:activeRuns');
  expect(first.ok).toBe(true); expect(first.data).toHaveLength(1);
  expect(first.data[0]).toEqual({ runId: g.runId, sessionId, sessionTitle: 'Synthetic Electron permission owner', instructionSummary: '', roots: [base], tools: ['core/read'], screenWindowTitle: null });
  first.data[0].roots.length = 0; first.data[0].tools.push('desktop/computer');
  expect((await ipc('venice:activeRuns')).data[0].tools).toEqual(['core/read']); expect((await ipc('venice:activeRuns')).data[0].roots).toEqual([base]);
});
it('keeps completed tasks visible until their actual permission is revoked', async () => {
  const g = await grant(); await gateway.runEvent({ runId: g.runId, event: { type: 'completed', message: 'synthetic completion' } }, sender);
  expect((await ipc('venice:activeRuns')).data.map((row: any) => row.runId)).toContain(g.runId);
  expect(await ipc('venice:revokeRun', { runId: g.runId })).toEqual({ ok: true, data: { revoked: true } });
  expect((await ipc('venice:activeRuns')).data).toEqual([]);
});
it.each(['venice:activeRuns', 'venice:revokeRun'])('rejects a foreign renderer or child frame at %s before any gateway action', async channel => {
  const revoke = vi.spyOn(gateway, 'revoke');
  for (const source of [{}, { sender: {}, senderFrame: frame }, { sender: webContents, senderFrame: {} }]) {
    expect(await ipc(channel, { runId: randomUUID() }, source)).toEqual({ ok: false, error: 'venice_invalid_renderer' });
  }
  expect(revoke).not.toHaveBeenCalled();
});
it('accepts only an exact run ID in the native revoke payload, never roots or caller-supplied grants', async () => {
  const revoke = vi.spyOn(gateway, 'revoke');
  for (const payload of [{ runId: 'not-a-uuid' }, { runId: randomUUID(), roots: [base] }, { runId: randomUUID(), grant: { shell: true } }]) {
    expect((await ipc('venice:revokeRun', payload)).ok).toBe(false);
  }
  expect(revoke).not.toHaveBeenCalled();
  expect(await ipc('venice:revokeRun', { runId: randomUUID() })).toEqual({ ok: true, data: { revoked: false } });
});
it('hides a grant until its durable start finishes and notifies only after it is issued', async () => {
  let entered!: () => void, release!: () => void;
  const ready = new Promise<void>(resolve => { entered = resolve; }), hold = new Promise<void>(resolve => { release = resolve; });
  const changed = vi.fn(); const local = new VeniceToolGateway({ load: async () => [], save: async () => {}, execute: async () => ({}), recordRun: async (_grant, event) => { if (event.type === 'started') { entered(); await hold; } } });
  local.setApprovalUi({ notify: () => {}, runsChanged: changed, context: async () => ({ sessionId, sessionTitle: '', project: null }) });
  const pending = local.grant(sessionId, [base], sender); await ready;
  expect(await local.activeRuns()).toEqual([]); expect(changed).not.toHaveBeenCalled();
  release(); const g = await pending; expect((await local.activeRuns()).map(row => row.runId)).toEqual([g.runId]); expect(changed).toHaveBeenCalledTimes(1);
  local.revoke(g.runId); expect(await local.activeRuns()).toEqual([]); expect(changed).toHaveBeenCalledTimes(2); await local.stop();
});
it('does not publish a failed durable grant or restore authority from previous history', async () => {
  const changed = vi.fn(); const local = new VeniceToolGateway({ load: async () => [], save: async () => {}, execute: async () => ({}), recordRun: async () => { throw new Error('synthetic persistence failure'); } });
  local.setApprovalUi({ notify: () => {}, runsChanged: changed, context: async () => ({ sessionId, sessionTitle: '', project: null }) });
  await expect(local.grant(sessionId, [base], sender)).rejects.toThrow('venice_grant_not_durable');
  expect(await local.activeRuns()).toEqual([]); expect(changed).not.toHaveBeenCalled();
  const restored = new VeniceToolGateway({ load: async () => [], save: async () => {}, execute: async () => ({}) }); expect(await restored.activeRuns()).toEqual([]);
  // The failed history sink is intentionally not retried; no native process was started.
});
it('does not undo a durable permission when UI event delivery throws', async () => {
  const local = new VeniceToolGateway({ load: async () => [], save: async () => {}, execute: async () => ({}) });
  local.setApprovalUi({ notify: () => {}, runsChanged: () => { throw new Error('synthetic destroyed renderer'); }, context: async () => ({ sessionId, sessionTitle: '', project: null }) });
  const g = await local.grant(sessionId, [base], sender); expect((await local.activeRuns()).map(row => row.runId)).toEqual([g.runId]); local.revoke(g.runId); await local.stop();
});
it('the real native IPC terminates only the selected run process and refuses later calls', async () => {
  const a = await grant(true), b = await grant(true), windows = process.platform === 'win32';
  const quote = (value: string) => windows ? "'" + value.replace(/'/g, "''") + "'" : "'" + value.replace(/'/g, "'\\''") + "'";
  const cmd = `${windows ? '& ' : ''}${quote(process.execPath)} -e ${quote('process.stdout.write("pid="+process.pid+"\\n");setInterval(()=>{},1000)')}`;
  const start = async (runId: string) => {
    const reply = await gateway.call({ runId, callId: randomUUID(), surface: 'core', tool: 'exec_command', args: { cmd, login: false, yield_time_ms: 1000 } }, sender);
    expect(reply.result).toMatchObject({ structuredContent: { running: true } });
    const output = (reply.result as { structuredContent: { stdout: string } }).structuredContent.stdout; const match = /^pid=(\d+)\n$/.exec(output); expect(match).not.toBeNull(); return Number(match![1]);
  };
  const pidA = await start(a.runId), pidB = await start(b.runId);
  const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ESRCH') return false; throw error; } };
  expect(alive(pidA) && alive(pidB)).toBe(true);
  expect(await ipc('venice:revokeRun', { runId: a.runId })).toEqual({ ok: true, data: { revoked: true } });
  await vi.waitFor(() => expect(alive(pidA)).toBe(false), { timeout: 5000 }); expect(alive(pidB)).toBe(true);
  expect((await gateway.call({ runId: a.runId, callId: randomUUID(), surface: 'core', tool: 'read', args: { paths: [] } }, sender)).error).toBe('RUN_REVOKED');
  expect((await ipc('venice:activeRuns')).data.map((row: any) => row.runId)).toEqual([b.runId]);
  expect(send.mock.calls.some(call => call[0] === 'venice:runsChanged')).toBe(true);
});

it('projects a bounded literal instruction from the issued run, not browser credentials', async () => {
  const local = new VeniceToolGateway({ load: async () => [], save: async () => {}, execute: async () => ({}) });
  local.setApprovalUi({ notify: () => {}, context: async () => ({ sessionId, sessionTitle: 'Synthetic', project: null }) });
  const reply = local.requestGrant({ requestId: randomUUID(), tools: ['core/read'], instructionSummary: 'Synthetic approval', instruction: '<img src=x>\0' + 'synthetic '.repeat(80) }, sender, 'https://venice.ai/chat/synthetic');
  await vi.waitFor(() => expect(local.pendingApprovals()).toHaveLength(1));
  const pending = local.pendingApprovals()[0]!; await local.chooseApprovalRoots(pending.id, [base]); await local.answerApproval(pending.id, true);
  expect(await reply).toHaveProperty('runId'); const [view] = await local.activeRuns();
  expect(view!.instructionSummary).toHaveLength(241); expect(view!.instructionSummary).toContain('<img src=x> '); expect(view!.instructionSummary.endsWith('…')).toBe(true);
  expect(view).not.toHaveProperty('sender'); expect(view).not.toHaveProperty('documentId'); await local.stop();
});
