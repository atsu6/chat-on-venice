import { expect, it, vi } from 'vitest';
import { typed } from './renderer-timeline.harness.js';
vi.mock('../src/renderer/workspace-terminal.js', () => ({ createWorkspaceTerminal: () => ({ update: vi.fn(), show: vi.fn(), hide: vi.fn(), hasTabs: () => false, tabs: () => [], newTab: () => null, selectTab: vi.fn(), closeTab: vi.fn() }) }));
vi.mock('../src/renderer/pet.js', () => ({ initPet: () => Object.assign(() => {}, { toggle: () => {}, isVisible: () => false }) }));

it('does not offer the retired provider image generator as an app command', async () => {
  const { APP_COMMANDS } = await import('../src/renderer/skills.js');
  const names = APP_COMMANDS.map(row => String(row.command));
  expect(names).not.toContain('image');
  expect(names).toContain('usage');
  expect(names).toContain('review');
});

it.each(['/image Draw a synthetic diagram', '/prompt image\nDraw a synthetic diagram'])('keeps an actual image Skill without a provider-only flag (%s)', async message => {
  const { live } = await typed(message, [{ id: 'image', name: 'Image Skill' }]);
  expect(live.sent).toHaveLength(1);
  expect(live.sent[0]?.text).toBe(message);
  expect(live.sent[0]).not.toHaveProperty('imageRequest');
});
