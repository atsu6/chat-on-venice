import {expect, it, vi} from 'vitest';
import {mountChat, settle, waitFor} from './renderer-state.harness.js';

vi.mock('../src/renderer/workspace-terminal.js', () => ({createWorkspaceTerminal: () => ({update: vi.fn(), show: vi.fn(), hide: vi.fn(), newTab: vi.fn(() => null), tabs: vi.fn(() => []), selectTab: vi.fn(), closeTab: vi.fn()})}));
vi.mock('../src/renderer/pet.js', () => ({initPet: () => Object.assign(() => {}, {toggle: () => {}, isVisible: () => false})}));
const retired = ['followUp', 'enterSends', 'playfulContinue', 'mentionCore', 'mentionPlugins', 'tourDone'] as const;

it.each(['en', 'ja'] as const)('removes obsolete General controls and composer tour from %s UI and search', async language => {
  const markTourDone = vi.fn();
  const {window, calls} = await mountChat({chatProvider: 'venice'}, [], {markTourDone});
  const {setLanguage} = await import('../src/renderer/i18n.js');
  setLanguage(language);
  const doc = window.document;
  for (const id of [...retired.filter(id => id !== 'tourDone'), 'takeTour', 'tourOffer', 'tourCard', 'tourRing', 'followUpHint', 'enterSendsHint', 'enterSendsModifier']) {
    expect(doc.getElementById(id), id).toBeNull();
  }
  const {collectSettings} = await import('../src/renderer/settings-search.js');
  expect(collectSettings(doc).some(entry => retired.some(id => entry.target.id === id || entry.target.querySelector(`[id="${id}"]`) !== null))).toBe(false);
  for (const id of ['followOutput', 'showMessageTimes', 'turnNotifications', 'soundCues', 'keepAwake', 'privacyScreenshots', 'controlApiEnabled']) {
    expect(doc.getElementById(id), id).not.toBeNull();
  }
  await settle();
  expect(markTourDone).not.toHaveBeenCalled();
  expect(calls).toEqual([]);
});

it.each(['absent', 'saved'] as const)('preserves %s legacy values while saving a shared preference after a state push', async mode => {
  const mounted = await mountChat({chatProvider: 'venice'});
  const ui = {...mounted.state.config.ui};
  for (const key of retired) delete ui[key];
  if (mode === 'saved') Object.assign(ui, {followUp: 'queue', enterSends: false, playfulContinue: true, mentionCore: false, mentionPlugins: true, tourDone: true});
  mounted.push({...mounted.state, config: {...mounted.state.config, ui}});
  const setting = mounted.window.document.getElementById('showMessageTimes') as HTMLInputElement;
  setting.checked = true;
  setting.dispatchEvent(new mounted.window.Event('change', {bubbles: true}));
  await waitFor(() => expect(mounted.calls).toHaveLength(1));
  const saved = mounted.calls[0].ui;
  expect(saved.showMessageTimes).toBe(true);
  for (const key of retired) {
    expect(Object.hasOwn(saved, key), key).toBe(Object.hasOwn(ui, key));
    expect(saved[key], key).toEqual(ui[key]);
  }
});
