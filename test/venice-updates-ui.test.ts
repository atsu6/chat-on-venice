import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { mountChat, waitFor, settle } from './renderer-state.harness.js';
import { SOURCE_UPDATE_ONLY } from '../src/shared/application-updates.js';
vi.mock('../src/renderer/workspace-terminal.js', () => ({ createWorkspaceTerminal: () => ({ update: vi.fn(), show: vi.fn(), hide: vi.fn(), newTab: vi.fn(() => null), tabs: vi.fn(() => []), selectTab: vi.fn(), closeTab: vi.fn() }) }));
vi.mock('../src/renderer/pet.js', () => ({ initPet: () => Object.assign(() => {}, { toggle: () => {}, isVisible: () => false }) }));

it.each(['idle', 'ready', 'failed'] as const)('never exposes CoS release or installer actions from an old %s snapshot', async stage => {
  const { window, push, state } = await mountChat({ chatProvider: 'venice' });
  state.update = { current: '2.1.55', latest: '99.0.0', stage, checkedAt: 1, error: 'old release error', notInstalled: '99.0.0' };
  push(structuredClone(state)); await settle(); const doc = window.document;
  await waitFor(() => expect(doc.getElementById('veniceUpdatePolicy')!.hidden).toBe(false));
  expect(doc.getElementById('veniceUpdatePolicy')!.textContent).toBe(SOURCE_UPDATE_ONLY);
  for (const id of ['updateNotice', 'updateLine', 'updateGet', 'updateInstall', 'installUpdate', 'updateReadinessCard']) expect(doc.getElementById(id)!.hidden, id).toBe(true);
  expect(doc.getElementById('updateReadinessCard')!.inert).toBe(true);
  expect([...doc.querySelectorAll('.toast')].some(n => n.textContent?.includes('99.0.0'))).toBe(false);
});
it('keeps the Venice companion reload warning without a release download button', async () => {
  const { window, push, state } = await mountChat({ chatProvider: 'venice' });
  state.bridge.extensionVersion = '2.1.54'; state.update = { current: '2.1.55', latest: '99.0.0', stage: 'idle', checkedAt: 1, error: null };
  push(structuredClone(state)); await settle(); const doc = window.document;
  expect(doc.getElementById('updateNotice')!.hidden).toBe(false);
  expect(doc.getElementById('updateText')!.textContent).toContain('2.1.54 → 2.1.55');
  expect(doc.getElementById('updateText')!.textContent).toContain('Venice page');
  expect(doc.getElementById('updateExtension')!.hidden).toBe(false);
  for (const id of ['updateGet', 'updateInstall', 'installUpdate']) expect(doc.getElementById(id)!.hidden).toBe(true);
  expect(doc.getElementById('updateText')!.textContent).not.toContain('99.0.0');
});
it('does not turn a missing ChatGPT presence signal or a newer extension into a Venice update warning', async () => {
  const { window, push, state } = await mountChat({ chatProvider: 'venice' });
  state.bridge = { ...state.bridge, running: true, present: false, paired: true, extensionVersion: '99.0.0' };
  state.status.state = 'connected'; push(structuredClone(state)); await settle();
  expect(window.document.getElementById('updateNotice')!.hidden).toBe(true);
});
it('keeps the original host release UI and updater card available', async () => {
  const { window, push, state } = await mountChat();
  state.update = { current: '2.1.55', latest: '99.0.0', stage: 'idle', checkedAt: 1, error: null };
  push(structuredClone(state)); await settle(); const doc = window.document;
  expect(doc.getElementById('updateGet')!.hidden).toBe(false);
  expect(doc.getElementById('updateText')!.textContent).toContain('Chat On Steroids 99.0.0 is out');
  expect(doc.getElementById('updateReadinessCard')!.hidden).toBe(false);
  expect(doc.getElementById('veniceUpdatePolicy')!.hidden).toBe(true);
});
it('registers both new texts directly in ja/en and repaints the manual update guidance', async () => {
  const { window } = await mountChat({ chatProvider: 'venice' });
  const extensionKey = 'Reload this checkout’s Venice extension: {0} → {1}. Finish active tasks, reload the extension, then reload the Venice page.';
  for (const language of ['en', 'ja']) {
    const catalog = JSON.parse(readFileSync(`src/renderer/locales/${language}.json`, 'utf8'));
    for (const key of [SOURCE_UPDATE_ONLY, extensionKey]) expect(catalog[key], `${language}: ${key}`).toBeTruthy();
  }
  const { setLanguage } = await import('../src/renderer/i18n.js'); setLanguage('ja');
  expect(window.document.getElementById('veniceUpdatePolicy')!.textContent).toBe('このVenice版はソースから手動で更新します。通常版Chat On Steroidsの更新は適用しません。');
});
