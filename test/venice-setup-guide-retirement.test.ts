import {existsSync, readdirSync} from 'node:fs';
import {expect, it, vi} from 'vitest';
import {mountChat, settle, waitFor} from './renderer-state.harness.js';

vi.mock('../src/renderer/workspace-terminal.js', () => ({createWorkspaceTerminal: () => ({update: vi.fn(), show: vi.fn(), hide: vi.fn(), newTab: vi.fn(() => null), tabs: vi.fn(() => []), selectTab: vi.fn(), closeTab: vi.fn()})}));
vi.mock('../src/renderer/pet.js', () => ({initPet: () => Object.assign(() => {}, {toggle: () => {}, isVisible: () => false})}));

it.each(['en', 'ja'] as const)('omits old Setup pictures and approval reminders in %s without removing shared forms', async language => {
  const onToolApprovalNotice = vi.fn(() => () => {});
  const mounted = await mountChat({chatProvider: 'venice'}, [], {onToolApprovalNotice});
  const {setLanguage} = await import('../src/renderer/i18n.js');
  setLanguage(language);
  const doc = mounted.window.document;
  expect(doc.querySelector('[data-setup-guide], .setup-image-dialog, .tool-approval-dialog, #pluginMoves, .step-side')).toBeNull();
  for (const id of ['apiKey', 'removeApiKey', 'tunnelId', 'desktopTunnelId', 'setupProfile', 'groups', 'connectorCards', 'extensionPictureDev', 'extensionPictureLoad']) {
    expect(doc.getElementById(id), id).not.toBeNull();
  }
  mounted.push(structuredClone(mounted.state));
  await settle();
  expect(onToolApprovalNotice).not.toHaveBeenCalled();
  expect(mounted.calls).toEqual([]);
});

it('keeps the API-key save entry point and ownership after retiring the visual guide', async () => {
  const setApiKey = vi.fn(async () => ({ok: true, data: {...mounted.state, hasApiKey: true}}));
  const mounted = await mountChat({chatProvider: 'venice'}, [], {setApiKey});
  const input = mounted.window.document.getElementById('apiKey') as HTMLInputElement;
  input.value = 'synthetic-key-no-account';
  input.dispatchEvent(new mounted.window.Event('blur'));
  await waitFor(() => expect(setApiKey).toHaveBeenCalledExactlyOnceWith('synthetic-key-no-account', mounted.state.config.tunnel.profileId));
  await waitFor(() => expect(input.value).toBe(''));
  expect(mounted.calls).toEqual([]);
});

it('keeps browser-extension installation captures but drops provider-specific guide assets', () => {
  expect(existsSync('src/renderer/setup-guide.ts')).toBe(false);
  expect(existsSync('src/renderer/tool-approval.ts')).toBe(false);
  expect(existsSync('src/renderer/setup-images/pages')).toBe(false);
  for (const name of ['cos-browser-sign-in.png', 'external-browser-chatgpt.png', 'plugin-permissions.png', 'tool-approval.jpg']) {
    expect(existsSync(`src/renderer/setup-images/${name}`), name).toBe(false);
  }
  expect(existsSync('src/renderer/setup-images/extensions/manifest.json')).toBe(true);
  expect(readdirSync('src/renderer/setup-images/extensions').filter(name => name.endsWith('.webp'))).toHaveLength(78);
});
