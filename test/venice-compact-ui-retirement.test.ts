import { expect, it, vi } from 'vitest';
import { mountChat, settle, waitFor } from './renderer-state.harness.js';
import { typed } from './renderer-timeline.harness.js';
vi.mock('../src/renderer/workspace-terminal.js', () => ({ createWorkspaceTerminal: () => ({ update: vi.fn(), show: vi.fn(), hide: vi.fn(), hasTabs: () => false, newTab: () => null, tabs: () => [], selectTab: vi.fn(), closeTab: vi.fn() }) }));
vi.mock('../src/renderer/pet.js', () => ({ initPet: () => Object.assign(() => {}, { toggle: () => {}, isVisible: () => false }) }));

it.each(['en', 'ja'] as const)('keeps recorded context and shared owners without retired compaction controls (%s)', async language => {
  const methods = { compactSession: vi.fn(), cancelSessionCompaction: vi.fn(), resumeFromHandoff: vi.fn() };
  const app = await mountChat({ chatProvider: 'venice' }, [], methods);
  (await import('../src/renderer/i18n.js')).setLanguage(language);
  for (const id of ['compactSession', 'cancelCompaction', 'resumeLastSummary', 'contextMeterNotice', 'sessionControlStatus']) expect(app.window.document.getElementById(id), id).toBeNull();
  for (const id of ['contextMeter', 'contextMeterInfo', 'contextTokens', 'agentPlan', 'userRequests', 'backgroundExecStatus', 'veniceWorkspaceEntry']) expect(app.window.document.getElementById(id), id).not.toBeNull();
  await settle();
  for (const method of Object.values(methods)) expect(method).not.toHaveBeenCalled();
});

it('preserves saved compaction data during a shared storage save', async () => {
  const app = await mountChat({ chatProvider: 'venice' });
  const state = structuredClone(app.state);
  state.config.compaction.auto = true; state.config.compaction.autoTokens = 123456;
  app.push(state);
  const field = app.window.document.getElementById('recordingStorageLimit') as HTMLSelectElement;
  field.value = '10'; field.dispatchEvent(new app.window.Event('change', { bubbles: true }));
  await waitFor(() => expect(app.calls).toHaveLength(1));
  expect(app.calls[0].compaction).toEqual(state.config.compaction);
});

it('retains an actual compact Skill without restoring the retired app command', async () => {
  const { live } = await typed('/compact Summarize the synthetic document', [{ id: 'compact', name: 'Compact Skill' }]);
  expect(live.sent).toHaveLength(1);
  expect(live.sent[0]?.text).toBe('/compact Summarize the synthetic document');
  expect((await import('../src/renderer/skills.js')).APP_COMMANDS.map(row => String(row.command))).not.toContain('compact');
});
