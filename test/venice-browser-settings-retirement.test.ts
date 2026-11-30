import {existsSync} from 'node:fs';
import {expect, it, vi} from 'vitest';
import {mountChat, settle, waitFor} from './renderer-state.harness.js';

vi.mock('../src/renderer/workspace-terminal.js', () => ({createWorkspaceTerminal: () => ({update: vi.fn(), show: vi.fn(), hide: vi.fn(), newTab: vi.fn(() => null), tabs: vi.fn(() => []), selectTab: vi.fn(), closeTab: vi.fn()})}));
vi.mock('../src/renderer/pet.js', () => ({initPet: () => Object.assign(() => {}, {toggle: () => {}, isVisible: () => false})}));

const retired = ['backgroundChats', 'backgroundPlacement', 'autoRefreshPlugins', 'browserOnly', 'browserOverwrite', 'browserDurations', 'browserPreferencesRefresh', 'checkWebChatTitles', 'autoCompact', 'autoCompactTokens', 'handoffLength', 'pluginRefreshOffer', 'pluginRefreshReminder', 'pluginRefreshRecovery'];
const legacyUi = ['backgroundChats', 'backgroundPlacement', 'autoRefreshPlugins', 'autoRefreshPluginsAsked', 'browserOnly'];
it.each(['en', 'ja'] as const)('keeps connection and recording controls accessible without retired Browser UI (%s)', async language => {
  const mounted = await mountChat({chatProvider: 'venice'});
  const {setLanguage} = await import('../src/renderer/i18n.js'); setLanguage(language);
  const doc = mounted.window.document;
  for (const id of retired) expect(doc.getElementById(id), id).toBeNull();
  doc.querySelector<HTMLButtonElement>('[data-tab="agents-browser"]')!.click();
  expect(doc.querySelector('[data-tab="agents-browser"]')!.hasAttribute('data-chatgpt-only')).toBe(false);
  expect(doc.querySelector('[data-agents-page="browser"].settings-page-head')!.textContent).toContain(language === 'en' ? 'Connection & history' : '接続と履歴');
  for (const id of ['bridgeUnpair', 'browserBridgePort', 'settingsFreeImageStorage', 'recordingStorageLimit']) {
    const node = doc.getElementById(id)!;
    expect(node, id).not.toBeNull(); expect(node.closest('[hidden], [inert]'), id).toBeNull();
  }
  expect(mounted.calls).toEqual([]);
});

it.each([true, false])('preserves retired values and optional absence on an unrelated storage save (%s)', async present => {
  const mounted = await mountChat({chatProvider: 'venice'}); const state = structuredClone(mounted.state);
  Object.assign(state.config.ui, {backgroundChats: false, backgroundPlacement: 'group', autoRefreshPlugins: false, autoRefreshPluginsAsked: false, browserOnly: true});
  state.config.sessions.advisoryTokens = 12345; state.config.sessions.limitTokens = 77777;
  state.config.sessions.checkWebChatTitles = true;
  Object.assign(state.config.compaction, {auto: false, autoTokens: 45678, handoffLength: 'short'});
  if (!present) {
    for (const key of legacyUi) Reflect.deleteProperty(state.config.ui, key);
    Reflect.deleteProperty(state.config.sessions, 'checkWebChatTitles'); Reflect.deleteProperty(state.config.compaction, 'handoffLength');
  }
  mounted.push(state);
  const field = mounted.window.document.getElementById('recordingStorageLimit') as HTMLSelectElement;
  field.value = '10'; field.dispatchEvent(new mounted.window.Event('change', {bubbles: true}));
  await waitFor(() => expect(mounted.calls).toHaveLength(1));
  const saved = mounted.calls[0];
  for (const key of legacyUi) {
    expect(Object.hasOwn(saved.ui, key)).toBe(present);
    expect(saved.ui[key]).toBe((state.config.ui as unknown as Record<string, unknown>)[key]);
  }
  for (const key of ['advisoryTokens', 'limitTokens', 'checkWebChatTitles'] as const) {
    expect(Object.hasOwn(saved.sessions, key)).toBe(Object.hasOwn(state.config.sessions, key));
    expect(saved.sessions[key]).toBe(state.config.sessions[key]);
  }
  for (const key of ['auto', 'autoTokens', 'handoffLength'] as const) {
    expect(Object.hasOwn(saved.compaction, key)).toBe(Object.hasOwn(state.config.compaction, key));
    expect(saved.compaction[key]).toBe(state.config.compaction[key]);
  }
  expect(saved.sessions.storageLimitGiB).toBe(10); expect(saved.sessions.record).toBe(true); expect(saved.sessions.retainDays).toBe(0);
  expect(saved.capabilities).toEqual(state.config.capabilities); expect(saved.readOnly).toBe(state.config.readOnly);
});

it('keeps bridge-port saving and explicit Disconnect on the shared settings page', async () => {
  const unpairExtension = vi.fn(async () => ({ok: true, data: mounted.state}));
  const mounted = await mountChat({chatProvider: 'venice', bridge: {running: true, paired: true, present: true, port: 8766, lastSeenAt: Date.now()}}, [], {unpairExtension});
  const doc = mounted.window.document;
  doc.querySelector<HTMLButtonElement>('[data-tab="agents-browser"]')!.click();
  const port = doc.getElementById('browserBridgePort') as HTMLSelectElement;
  expect([...port.options].map(option => option.value)).toEqual(['auto', '8765', '8766', '8767', '8768', '8769']);
  port.value = '8767'; port.dispatchEvent(new mounted.window.Event('change', {bubbles: true}));
  await waitFor(() => expect(mounted.calls).toHaveLength(1)); expect(mounted.calls[0].ui.browserBridgePort).toBe(8767);
  doc.getElementById('bridgeUnpair')!.click(); await settle(); expect(unpairExtension).toHaveBeenCalledExactlyOnceWith();
});

it('does not probe retired preferences, reset refresh state or mutate its saved acknowledgement', async () => {
  const browserPreferences = vi.fn(), resetPluginRefresh = vi.fn(), answerPluginRefreshOffer = vi.fn();
  const mounted = await mountChat({chatProvider: 'venice', pluginRefreshUnreadable: true, connectorSchemas: {core: 'synthetic-schema'}}, [], {browserPreferences, resetPluginRefresh, answerPluginRefreshOffer});
  const key = 'cos.plugins.refreshReminder.acknowledgedSchemas';
  expect(mounted.window.localStorage.getItem(key)).toBeNull();
  const old = '{"core":"kept-legacy-schema"}'; mounted.window.localStorage.setItem(key, old);
  mounted.push({...mounted.state, connectorSchemas: {core: 'another-schema'}});
  mounted.window.document.querySelector<HTMLButtonElement>('[data-tab="agents-browser"]')!.click(); await settle();
  expect(mounted.window.localStorage.getItem(key)).toBe(old);
  expect(browserPreferences).not.toHaveBeenCalled(); expect(resetPluginRefresh).not.toHaveBeenCalled(); expect(answerPluginRefreshOffer).not.toHaveBeenCalled();
  expect(mounted.calls).toEqual([]);
});

it('retires only the renderer preference and ChatGPT refresh presenters', () => {
  for (const file of ['browser-preferences.ts', 'plugin-refresh-offer.ts', 'plugin-refresh-reminder.ts']) expect(existsSync(`src/renderer/${file}`), file).toBe(false);
  for (const file of ['src/shared/browser-preferences.ts', 'src/main/plugin-refresh.ts', 'src/renderer/image-storage.ts']) expect(existsSync(file), file).toBe(true);
});
