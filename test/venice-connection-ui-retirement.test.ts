import {expect, it, vi} from 'vitest';
import {mountChat, settle, waitFor} from './renderer-state.harness.js';

vi.mock('../src/renderer/workspace-terminal.js', () => ({createWorkspaceTerminal: () => ({update: vi.fn(), show: vi.fn(), hide: vi.fn(), newTab: vi.fn(() => null), tabs: vi.fn(() => []), selectTab: vi.fn(), closeTab: vi.fn()})}));
vi.mock('../src/renderer/pet.js', () => ({initPet: () => Object.assign(() => {}, {toggle: () => {}, isVisible: () => false})}));

it.each(['en', 'ja'] as const)('removes ChatGPT connection choices in %s while retaining installation and common forms', async language => {
  const openSetupBrowser = vi.fn(async () => ({ok: true, data: true}));
  const openChatGpt = vi.fn(); const showCosBrowser = vi.fn(); const signOutChatGpt = vi.fn();
  const mounted = await mountChat({chatProvider: 'venice'}, [], {openSetupBrowser, openChatGpt, showCosBrowser, signOutChatGpt});
  const {setLanguage} = await import('../src/renderer/i18n.js'); setLanguage(language);
  const doc = mounted.window.document;
  expect(doc.querySelector('#browserLocationStage, #chatBrowser, #cosBrowserMinimize, #showCosBrowser, #openSelectedChatGpt, #openChatGptBrowser, #wizChatgpt, #workspaceMemberHelp, [data-step="chatgpt"], #pluginsOpenChatGPT')).toBeNull();
  for (const id of ['apiKey', 'removeApiKey', 'setupProfile', 'groups', 'connectorCards', 'connectorSuffix', 'bridgeUnpair', 'browserBridgePort', 'bridgeFolder', 'bridgeDownload', 'openFirefoxAddon', 'extensionPictureDev', 'extensionPictureLoad']) expect(doc.getElementById(id), id).not.toBeNull();
  doc.querySelector<HTMLButtonElement>('[data-external-browser="edge"]')!.click();
  doc.getElementById('openExtensionSettings')!.click(); await settle();
  expect(openSetupBrowser).toHaveBeenCalledExactlyOnceWith('edge', 'extensions');
  expect(mounted.calls).toEqual([]);
  expect(openChatGpt).not.toHaveBeenCalled(); expect(showCosBrowser).not.toHaveBeenCalled(); expect(signOutChatGpt).not.toHaveBeenCalled();
});

it.each([true, false])('preserves saved legacy browser values and absence during a common settings save (present=%s)', async present => {
  const mounted = await mountChat({chatProvider: 'venice'});
  const state = structuredClone(mounted.state);
  if (present) Object.assign(state.config.ui, {chatBrowser: 'cos', cosBrowserMinimize: 'tray'});
  else { delete state.config.ui.chatBrowser; delete state.config.ui.cosBrowserMinimize; }
  mounted.push(state);
  const doc = mounted.window.document;
  doc.querySelector<HTMLButtonElement>('[data-external-browser="firefox"]')!.click();
  doc.getElementById('desktopTunnelId')!.dispatchEvent(new mounted.window.Event('change', {bubbles: true}));
  await waitFor(() => expect(mounted.calls).toHaveLength(1));
  for (const key of ['chatBrowser', 'cosBrowserMinimize'] as const) {
    expect(Object.hasOwn(mounted.calls[0].ui, key)).toBe(present);
    expect(mounted.calls[0].ui[key]).toBe(state.config.ui[key]);
  }
  expect(mounted.calls[0].capabilities).toEqual(state.config.capabilities);
  expect(mounted.calls[0].readOnly).toBe(state.config.readOnly);
});

it('treats extension installation as installation, not ChatGPT login or a successful Venice task', async () => {
  const mounted = await mountChat(); const state = structuredClone(mounted.state);
  state.config.ui.chatBrowser = 'cos'; state.cosBrowserSignedIn = false;
  state.bridge = {...state.bridge, running: true, paired: true, externalExtension: {present: true, version: state.update.current, lastSeenAt: Date.now(), signedIn: false, chatgptAccess: false}};
  mounted.push(state);
  const doc = mounted.window.document;
  expect(doc.querySelector('[data-step="browser"]')!.classList.contains('is-done')).toBe(true);
  expect(doc.getElementById('extensionStatus')!.textContent).toBe('Extension connected and up to date');
  expect(doc.getElementById('extensionSetupDetail')!.textContent).not.toContain('chatgpt.com');
  expect(mounted.calls).toEqual([]);
});

it('opens the shared installation dialog from Venice and closes it without saving or sending', async () => {
  const mounted = await mountChat({chatProvider: 'venice'}); const doc = mounted.window.document;
  const dialog = doc.getElementById('extensionInstallDialog') as HTMLDialogElement;
  dialog.showModal = function () { this.open = true; };
  dialog.close = function () { this.open = false; };
  const guide = doc.querySelector('.browser-setup');
  doc.getElementById('veniceInstallExtension')!.click();
  expect(dialog.open).toBe(true);
  expect(dialog.querySelector('.browser-setup')).toBe(guide);
  expect(doc.querySelectorAll('#bridgeFolder')).toHaveLength(1);
  doc.getElementById('extensionInstallClose')!.click(); expect(dialog.open).toBe(false);
  doc.getElementById('updateExtension')!.click(); expect(dialog.open).toBe(true);
  expect(doc.querySelectorAll('.browser-setup')).toHaveLength(1);
  expect(mounted.calls).toEqual([]);
});

it('does not label another browser address as copied when its delayed open completes', async () => {
  let finish!: (value: unknown) => void;
  const openSetupBrowser = vi.fn(() => new Promise(resolve => {finish = resolve;}));
  const mounted = await mountChat({chatProvider: 'venice'}, [], {openSetupBrowser}); const doc = mounted.window.document;
  doc.getElementById('openExtensionSettings')!.click();
  doc.querySelector<HTMLButtonElement>('[data-external-browser="edge"]')!.click();
  finish({ok: true, data: true}); await settle();
  expect(doc.getElementById('extensionStepOpenHint')!.textContent).toBe('Click the address to copy it, then paste it into the address bar in Edge and press Enter.');
  doc.getElementById('openExtensionSettings')!.click(); finish({ok: true, data: true}); await settle();
  expect(doc.getElementById('extensionStepOpenHint')!.textContent).toBe('Copied. Paste it into the address bar in Edge and press Enter.');
  doc.querySelector<HTMLButtonElement>('[data-external-browser="chrome"]')!.click();
  expect(doc.getElementById('extensionStepOpenHint')!.textContent).toBe('Click the address to copy it, then paste it into the address bar in Chrome and press Enter.');
  doc.getElementById('openExtensionSettings')!.click();
  finish({ok: false, error: 'Synthetic clipboard failure'}); await settle();
  expect(doc.getElementById('extensionStepOpenHint')!.textContent).toBe('Click the address to copy it, then paste it into the address bar in Chrome and press Enter.');
  expect(doc.querySelector('.toast')!.textContent).toBe('Synthetic clipboard failure');
  expect(mounted.calls).toEqual([]);
});

it('preserves explicit external opening of credential pages without a ChatGPT setup link', async () => {
  const openLink = vi.fn(async () => ({ok: true, data: true}));
  const mounted = await mountChat({}, [], {openLink}); const state = structuredClone(mounted.state);
  state.config.ui.chatBrowser = 'cos'; mounted.push(state);
  const doc = mounted.window.document;
  const links = [...doc.querySelectorAll<HTMLButtonElement>('#wizard [data-link-external]')];
  expect(links.map(node => node.dataset.linkExternal)).toEqual([
    'https://platform.openai.com/settings/organization/tunnels',
    'https://platform.openai.com/settings/organization/api-keys'
  ]);
  for (const link of links) {
    expect(link.hidden).toBe(false);
    expect(link.previousElementSibling?.getAttribute('data-link')).toBe(link.dataset.linkExternal);
  }
  links[0]!.click(); await settle();
  expect(openLink).toHaveBeenCalledExactlyOnceWith('https://platform.openai.com/settings/organization/tunnels', {external: true});
  state.config.ui.chatBrowser = 'chrome'; mounted.push(state);
  for (const link of links) expect(link.hidden).toBe(true);
  expect(mounted.calls).toEqual([]);
});
