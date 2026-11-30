import { expect, it, vi } from 'vitest';
import { mountChat, settle, waitFor } from './renderer-state.harness.js';
vi.mock('../src/renderer/workspace-terminal.js', () => ({ createWorkspaceTerminal: () => ({ update: vi.fn(), show: vi.fn(), hide: vi.fn(), newTab: vi.fn(() => null), tabs: vi.fn(() => []), selectTab: vi.fn(), closeTab: vi.fn() }) }));
vi.mock('../src/renderer/pet.js', () => ({ initPet: () => Object.assign(() => {}, { toggle: () => {}, isVisible: () => false }) }));

it.each(['en', 'ja'] as const)('removes the legacy workflow generator while retaining common dock owners (%s)', async language => {
  const mounted = await mountChat({ chatProvider: 'venice' });
  const { setLanguage } = await import('../src/renderer/i18n.js');
  setLanguage(language);
  const doc = mounted.window.document;
  for (const id of ['createPlan', 'taskPlanPreview']) expect(doc.getElementById(id), id).toBeNull();
  for (const id of ['backgroundExecStatus', 'backgroundExecLiveStatus', 'backgroundExecList', 'userRequests', 'agentPlan', 'finishQueue', 'veniceWorkspaceEntry']) {
    expect(doc.getElementById(id), id).not.toBeNull();
  }
  const { APP_COMMANDS } = await import('../src/renderer/skills.js');
  expect(APP_COMMANDS.map(row => String(row.command)).includes('plan')).toBe(false);
  expect(APP_COMMANDS.some(row => row.command === 'review')).toBe(true);
  expect(mounted.calls).toEqual([]);
});

it.each([true, false])('preserves the stored plan backend and common Core settings (%s)', async present => {
  const mounted = await mountChat({ chatProvider: 'venice' });
  const state = structuredClone(mounted.state);
  if (present) state.config.ui.planBackend = 'api'; else delete state.config.ui.planBackend;
  state.config.ui.chatPersonality = 'Synthetic Core instructions';
  state.config.ui.chatWritingStyle = '';
  mounted.push(state);
  const field = mounted.window.document.getElementById('recordingStorageLimit') as HTMLSelectElement;
  field.value = '10'; field.dispatchEvent(new mounted.window.Event('change', { bubbles: true }));
  await waitFor(() => expect(mounted.calls).toHaveLength(1));
  const saved = mounted.calls[0];
  expect(Object.hasOwn(saved.ui, 'planBackend')).toBe(present);
  expect(saved.ui.planBackend).toBe(state.config.ui.planBackend);
  expect(saved.ui.chatPersonality).toBe(state.config.ui.chatPersonality);
  expect(saved.ui.chatWritingStyle).toBe('');
  expect(saved.goal).toEqual(state.config.goal);
  expect(saved.capabilities).toEqual(state.config.capabilities);
});

it('does not start generation or cancel unrelated requests on Venice boot and navigation', async () => {
  const draftTaskPlan = vi.fn(), cancelTaskRequest = vi.fn(), sendInput = vi.fn();
  const mounted = await mountChat({ chatProvider: 'venice' }, [], { draftTaskPlan, cancelTaskRequest, sendInput });
  for (const tab of ['agents-tools', 'agents-browser', 'home']) mounted.window.document.querySelector<HTMLButtonElement>(`[data-tab="${tab}"]`)!.click();
  await settle();
  for (const call of [draftTaskPlan, cancelTaskRequest, sendInput]) expect(call).not.toHaveBeenCalled();
});
