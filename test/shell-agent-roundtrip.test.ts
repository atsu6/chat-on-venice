/** Synthetic transport evidence exercises the real recorder, request registry and HTTP MCP
 * handlers. The retired ChatGPT page/Fiber extractor is no longer part of this boundary. */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { makeTempDir, removeTempDir } from './helpers.js';

vi.mock('electron', () => ({
  safeStorage: {
    isAsyncEncryptionAvailable: async () => true,
    getSelectedStorageBackend: () => 'gnome_libsecret',
    encryptStringAsync: async (value: string) => Buffer.from(value),
    decryptStringAsync: async (value: Buffer) => ({ result: value.toString(), shouldReEncrypt: false })
  },
  clipboard: { readText: () => '', writeText: () => undefined },
  shell: { openExternal: async () => undefined }
}));

const { defaultConfig, initConfigPath, saveConfig } = await import('../src/main/config.js');
const { initDurableStore, flushDurable, resetDurableForTests, writeDurableNow } = await import('../src/main/durable.js');
const { initSessionStore, resetSessionStoreForTests, findSessionByConversation, getSession, readEvents, flushSessions } = await import('../src/main/session/store.js');
const { requestCorrelation, resetCorrelationRegistryForTests } = await import('../src/main/session/correlation.js');
const { recordRequestEvidence, recordChatObservations, noteChatOrigin, resetRecorderForTests, flushRecorder } = await import('../src/main/session/recorder.js');
const broker = await import('../src/main/agents.js');
const { startMcpServer } = await import('../src/main/mcp/server.js');
const { inFlightMcpRequests } = await import('../src/main/mcp/call-context.js');
let directory: string, endpoint: Awaited<ReturnType<typeof startMcpServer>>;

beforeAll(async () => {
  directory = await makeTempDir('clf-shell-agent-wire-');
  initConfigPath(directory); initDurableStore(directory); initSessionStore(directory);
  const config = defaultConfig();
  await saveConfig({ ...config, multiAgent: { ...config.multiAgent, enabled: true, maxWorkers: 2, allowUnattributedCalls: true } });
  broker.onSwarmPersistNow(snapshot => writeDurableNow('swarm', snapshot));
  endpoint = await startMcpServer(() => ({ roots: [{ name: 'workspace', path: directory }],
    caps: config.capabilities, readOnly: false, agentTools: true, sessionTools: true }));
});
afterAll(async () => {
  await endpoint?.stop(); await flushRecorder(); await flushSessions(); await flushDurable();
  broker.resetAgentsForTests(); resetRecorderForTests(); resetCorrelationRegistryForTests();
  resetSessionStoreForTests(); resetDurableForTests(); await removeTempDir(directory);
});

async function call(requestId: string, name: string, args: object): Promise<any> {
  const response = await fetch(endpoint.urls.core, { method: 'POST', headers: {
    'content-type': 'application/json', accept: 'application/json, text/event-stream', 'x-request-id': `${requestId}/fixture`
  }, body: JSON.stringify({ jsonrpc: '2.0', id: randomUUID(), method: 'tools/call', params: { name, arguments: args } }) });
  const raw = await response.text();
  const envelope = JSON.parse(raw.startsWith('{') ? raw : [...raw.matchAll(/^data: (.+)$/gm)].at(-1)![1]!);
  expect(envelope.error).toBeUndefined();
  return envelope.result;
}
const textOf = (result: any): string => result.content.filter((item: any) => item.type === 'text').map((item: any) => item.text).join('\n');
async function agents(requestId: string, args: object) {
  const result = await call(requestId, 'agents', args);
  expect(result.isError, textOf(result)).not.toBe(true);
  return result;
}

async function publishEvidence(conversationId: string, requestId: string) {
  const evidence = { kind: 'tool_evidence' as const, time: Date.now(), calls: [
    { messageId: randomUUID(), requestId, tool: 'agents', order: 0, answered: true }
  ] };
  await recordRequestEvidence(conversationId, [evidence]);
  await recordChatObservations(conversationId, [evidence]);
  await vi.waitFor(() => expect(requestCorrelation(requestId)?.conversationId).toBe(conversationId), { timeout: 10_000 });
  await broker.reconcileAgentRequestOwners();
}

async function callWhileIdentityCommits(conversationId: string, requestId: string, args: object) {
  await vi.waitFor(() => expect(inFlightMcpRequests()).toBe(0));
  const reply = agents(requestId, args);
  await vi.waitFor(() => expect(inFlightMcpRequests()).toBeGreaterThan(0));
  // The HTTP handler is already waiting; committed transport evidence supplies
  // the exact fresh request identity through the real recorder.
  await publishEvidence(conversationId, requestId);
  return reply;
}

it('delivers live messages, consumes their receipts, then wakes and reports from the same worker', async () => {
  const prime = randomUUID(), worker = randomUUID();
  let primeRequest = `wfr_${randomUUID()}`, workerRequest = `wfr_${randomUUID()}`;
  const spawned = await agents(primeRequest, { action: 'spawn', workers: [{ task: 'Read-only transport diagnostic' }] });
  const run = spawned.structuredContent.run_id;
  // The bridge's exact native bootstrap receipt is the boundary simulated here.
  expect(broker.bindConversation('worker-1', worker, run)).toBe(true);
  await noteChatOrigin(worker, { kind: 'worker', agentId: 'worker-1', fromSessionId: null, task: 'Read-only transport diagnostic' });
  await publishEvidence(worker, workerRequest);
  await publishEvidence(prime, primeRequest);
  const parent = await findSessionByConversation(prime, { requireUnique: true });
  const child = await findSessionByConversation(worker, { requireUnique: true });
  expect((await getSession(child!.id))?.origin?.fromSessionId).toBe(parent!.id);
  expect((await agents(workerRequest, { action: 'status' })).structuredContent.self).toBe('worker-1');

  primeRequest = `wfr_${randomUUID()}`;
  await callWhileIdentityCommits(prime, primeRequest, { action: 'message', to: 'worker-1', text: 'PRIME_TO_WORKER_RECEIVED' });
  expect(broker.pendingCount('worker-1', run)).toBe(1);
  const nested = await call(workerRequest, 'exec', { code: 'const status = await tools.agents({action:"status"}); text(status.structuredContent);' });
  expect(nested.isError, textOf(nested)).not.toBe(true);
  expect(textOf(nested)).toContain('worker-1');
  expect(textOf(nested).match(/PRIME_TO_WORKER_RECEIVED/g)).toHaveLength(1);
  workerRequest = `wfr_${randomUUID()}`;
  await callWhileIdentityCommits(worker, workerRequest, { action: 'message', to: 'prime', text: 'WORKER_TO_PRIME_OK' });
  expect(broker.pendingCount('worker-1', run)).toBe(0);
  expect(textOf(await agents(primeRequest, { action: 'status' }))).toContain('WORKER_TO_PRIME_OK');
  await agents(primeRequest, { action: 'status' });
  expect(broker.pendingCount('prime', run)).toBe(0);

  await agents(workerRequest, { action: 'finish', result: 'EXACT_FIRST_REPORT' });
  expect(textOf(await agents(primeRequest, { action: 'status' }))).toContain('EXACT_FIRST_REPORT');
  const wake = await agents(primeRequest, { action: 'message', to: 'worker-1', text: 'FORWARD_AFTER_WAKE_OK' });
  const revivedRun = wake.structuredContent.run_id;
  expect(wake.structuredContent.waking).toEqual(['worker-1']);
  const workerAfterWake = `wfr_${randomUUID()}`;
  await publishEvidence(worker, workerAfterWake);
  const woke = await agents(workerAfterWake, { action: 'status' });
  expect(woke.structuredContent.self).toBe('worker-1');
  expect(textOf(woke)).toContain('FORWARD_AFTER_WAKE_OK');
  await agents(workerAfterWake, { action: 'message', to: 'prime', text: 'RETURN_AFTER_WAKE_OK' });
  expect(broker.pendingCount('worker-1', revivedRun)).toBe(0);
  const returned = await agents(primeRequest, { action: 'status' });
  expect(textOf(returned)).toContain('RETURN_AFTER_WAKE_OK');
  const outsider = await call(`wfr_${randomUUID()}`, 'agents', { action: 'status', run_id: revivedRun });
  expect(outsider.isError).toBe(true);
  expect(textOf(outsider)).not.toMatch(/RETURN_AFTER_WAKE_OK|FORWARD_AFTER_WAKE_OK/);
  await agents(workerAfterWake, { action: 'finish', result: 'EXACT_LAST_REPORT' });
  await agents(primeRequest, { action: 'status' });
  await agents(primeRequest, { action: 'status' });
  const childEvents = await readEvents(child!.id);
  const delivered = childEvents.filter(event => event.kind === 'agent_message');
  expect(delivered.filter(event => event.delivery === 'delivered' && event.message.text === 'PRIME_TO_WORKER_RECEIVED')).toHaveLength(1);
  expect(delivered.filter(event => event.delivery === 'delivered' && event.message.text === 'FORWARD_AFTER_WAKE_OK')).toHaveLength(1);
  const parentEvents = await readEvents(parent!.id);
  expect(parentEvents.filter(event => event.kind === 'agent_message' && event.delivery === 'delivered' && event.message.text === 'WORKER_TO_PRIME_OK')).toHaveLength(1);
  expect(parentEvents.filter(event => event.kind === 'agent_message' && event.delivery === 'delivered' && event.message.text === 'RETURN_AFTER_WAKE_OK')).toHaveLength(1);
});
