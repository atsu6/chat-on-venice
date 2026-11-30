import { expect, it, vi } from 'vitest';
import { mountChat, settle, waitFor } from './renderer-state.harness.js';
vi.mock('../src/renderer/workspace-terminal.js', () => ({ createWorkspaceTerminal: () => ({ update: vi.fn(), show: vi.fn(), hide: vi.fn(), newTab: vi.fn(() => null), tabs: vi.fn(() => []), selectTab: vi.fn(), closeTab: vi.fn() }) }));
vi.mock('../src/renderer/pet.js', () => ({ initPet: () => Object.assign(() => {}, { toggle: () => {}, isVisible: () => false }) }));

it.each(['en', 'ja'] as const)('removes Goal controls but retains common task and process owners (%s)', async language => {
  const mounted = await mountChat({ chatProvider: 'venice' });
  const { setLanguage } = await import('../src/renderer/i18n.js'); setLanguage(language);
  const doc = mounted.window.document;
  for (const id of ['composerSettings', 'automationSwitch', 'chatAutomation', 'sessionObjective', 'sessionObjectiveMode', 'saveSessionObjective', 'loopDelivery', 'activeGoalRow', 'goalLifecycle', 'generateFinishGoal']) expect(doc.getElementById(id), id).toBeNull();
  for (const id of ['agentPlan', 'userRequests', 'backgroundExecStatus', 'backgroundExecList', 'finishQueue', 'recoveryStatus', 'composerImages', 'veniceWorkspaceEntry']) expect(doc.getElementById(id), id).not.toBeNull();
  expect(doc.getElementById('queueAtFinish')?.closest('#sendOptions')).not.toBeNull();
  const { APP_COMMANDS } = await import('../src/renderer/skills.js');
  for (const name of ['goal', 'loop']) expect(APP_COMMANDS.map(row => String(row.command))).not.toContain(name);
  expect(mounted.calls).toEqual([]);
});

it.each([true, false])('does not rewrite saved automation preferences during a shared save (%s)', async present => {
  const mounted = await mountChat({ chatProvider: 'venice' });
  const state = structuredClone(mounted.state);
  if (present) { state.config.ui.goalBackend = 'api'; state.config.ui.loopBackend = 'chatgpt'; }
  else { delete state.config.ui.goalBackend; delete state.config.ui.loopBackend; }
  state.config.multiAgent.strictChatAllowlist = false;
  state.config.goal.enabled = true; state.config.goal.prompt = 'Synthetic saved objective policy';
  mounted.push(state);
  const field = mounted.window.document.getElementById('recordingStorageLimit') as HTMLSelectElement;
  field.value = '10'; field.dispatchEvent(new mounted.window.Event('change', { bubbles: true }));
  await waitFor(() => expect(mounted.calls).toHaveLength(1));
  const saved = mounted.calls[0];
  for (const key of ['goalBackend', 'loopBackend'] as const) {
    expect(Object.hasOwn(saved.ui, key)).toBe(present);
    expect(saved.ui[key]).toBe(state.config.ui[key]);
  }
  expect(saved.goal).toEqual(state.config.goal);
  expect(saved.multiAgent).toEqual(state.config.multiAgent);
  expect(saved.capabilities).toEqual(state.config.capabilities);
});

it('does not call retired generation or automation APIs on Venice boot and navigation', async () => {
  const methods = Object.fromEntries(['draftGoalOpening', 'generateFinishGoal', 'setSessionObjective', 'setSessionAutomation', 'setInputAutomation', 'cancelTaskRequest', 'sendInput'].map(name => [name, vi.fn()]));
  const mounted = await mountChat({ chatProvider: 'venice' }, [], methods);
  for (const tab of ['agents-tools', 'agents-browser', 'home']) mounted.window.document.querySelector<HTMLButtonElement>(`[data-tab="${tab}"]`)!.click();
  await settle();
  for (const call of Object.values(methods)) expect(call).not.toHaveBeenCalled();
});
