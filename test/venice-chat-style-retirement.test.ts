import { expect, it, vi } from 'vitest';
import { mountChat, settle, waitFor } from './renderer-state.harness.js';

vi.mock('../src/renderer/workspace-terminal.js', () => ({ createWorkspaceTerminal: () => ({
  update: vi.fn(), show: vi.fn(), hide: vi.fn(), newTab: vi.fn(() => null),
  tabs: vi.fn(() => []), selectTab: vi.fn(), closeTab: vi.fn()
}) }));
vi.mock('../src/renderer/pet.js', () => ({
  initPet: () => Object.assign(() => {}, { toggle: () => {}, isVisible: () => false })
}));

const fields = ['chatPersonality', 'chatWritingStyle'] as const;
it.each(['en', 'ja'] as const)('removes retired style editors while retaining shared management (%s)', async language => {
  const mounted = await mountChat({ chatProvider: 'venice' });
  const { setLanguage } = await import('../src/renderer/i18n.js');
  setLanguage(language);
  const doc = mounted.window.document;
  doc.querySelector<HTMLButtonElement>('[data-tab="agents-tools"]')!.click();
  for (const id of fields) for (const suffix of ['', 'Panel', 'State', 'Edit', 'Reset']) {
    expect(doc.getElementById(id + suffix), id + suffix).toBeNull();
  }
  expect(doc.querySelector('[data-chatgpt-instructions]')).toBeNull();
  for (const id of ['goalKey', 'goalCustomKey', 'worktreeCleanupReview', 'allowUnattributedCalls', 'strictChatAllowlist', 'autoSelectSkills']) {
    const control = doc.getElementById(id)!;
    expect(control, id).not.toBeNull();
    expect(control.closest('[hidden], [inert]'), id).toBeNull();
  }
  const { collectSettings } = await import('../src/renderer/settings-search.js');
  const names = collectSettings(doc).map(entry => entry.title);
  expect(names).not.toContain(language === 'en' ? 'Personality' : 'パーソナリティ');
  expect(names).not.toContain(language === 'en' ? 'Writing style' : '文章スタイル');
  await settle();
  expect(mounted.calls).toEqual([]);
});

it.each(['absent', 'unset', 'empty', 'custom'] as const)('preserves the Core instruction fields on unrelated shared saves: %s', async mode => {
  const mounted = await mountChat({ chatProvider: 'venice' });
  const state = structuredClone(mounted.state);
  for (const field of fields) {
    if (mode === 'absent') delete state.config.ui[field];
    else state.config.ui[field] = mode === 'unset' ? undefined : mode === 'empty' ? '' : `  Existing ${field}\n# Kept text  `;
  }
  mounted.push(state);
  const field = mounted.window.document.getElementById('recordingStorageLimit') as HTMLSelectElement;
  field.value = '10';
  field.dispatchEvent(new mounted.window.Event('change', { bubbles: true }));
  await waitFor(() => expect(mounted.calls).toHaveLength(1));
  const saved = mounted.calls[0];
  for (const name of fields) {
    expect(Object.hasOwn(saved.ui, name), name).toBe(Object.hasOwn(state.config.ui, name));
    expect(saved.ui[name], name).toBe(state.config.ui[name]);
  }
  expect(saved.sessions.storageLimitGiB).toBe(10);
  expect(saved.goal).toEqual(state.config.goal);
  expect(saved.compaction).toEqual(state.config.compaction);
  expect(saved.capabilities).toEqual(state.config.capabilities);
  expect(saved.commandAllowlist).toEqual(state.config.commandAllowlist);
});
