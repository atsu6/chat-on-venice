import { expect, it, vi } from 'vitest';
import { mountChat } from './renderer-state.harness.js';
import { typed } from './renderer-timeline.harness.js';
vi.mock('../src/renderer/workspace-terminal.js', () => ({ createWorkspaceTerminal: () => ({ update: vi.fn(), show: vi.fn(), hide: vi.fn(), hasTabs: () => false, newTab: () => null, tabs: () => [], selectTab: vi.fn(), closeTab: vi.fn() }) }));
vi.mock('../src/renderer/pet.js', () => ({ initPet: () => Object.assign(() => {}, { toggle: () => {}, isVisible: () => false }) }));
it.each(['en', 'ja'] as const)('has no retired model picker or discovery action on Venice boot (%s)', async language => {
  const requestChatModels = vi.fn();
  const app = await mountChat({ chatProvider: 'venice' }, [], { requestChatModels });
  (await import('../src/renderer/i18n.js')).setLanguage(language);
  for (const id of ['modelMenu', 'composerModel', 'composerReasoning', 'composerSpark', 'refreshComposerModels']) expect(app.window.document.getElementById(id), id).toBeNull();
  for (const id of ['contextMeter', 'agentPlan', 'userRequests', 'backgroundExecStatus', 'veniceWorkspaceEntry']) expect(app.window.document.getElementById(id), id).not.toBeNull();
  expect(requestChatModels).not.toHaveBeenCalled();
});
it.each(['model', 'reasoning'])('preserves a real %s Skill without a retired app command', async name => {
  const authored = `/${name} Inspect the synthetic example`;
  const { live } = await typed(authored, [{ id: name, name: 'Synthetic Skill' }]);
  expect(live.sent).toHaveLength(1); expect(live.sent[0]?.text).toBe(authored);
  expect((await import('../src/renderer/skills.js')).APP_COMMANDS.map(row => String(row.command))).not.toContain(name);
});
