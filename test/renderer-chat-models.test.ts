import { JSDOM } from 'jsdom';
import { afterEach, expect, it, vi } from 'vitest';
import type { Config } from '../src/shared/types.js';
import { readFile } from 'node:fs/promises';

let dom: JSDOM;
afterEach(() => { dom?.window.close(); vi.unstubAllGlobals(); vi.resetModules(); });








it.each([true, false])('a model-rejection refresh waits beyond cached availability (still available=%s)', async available => {
  dom = new JSDOM(await readFile('src/renderer/index.html', 'utf8'));
  vi.stubGlobal('window', dom.window); vi.stubGlobal('document', dom.window.document);
  let receive!: (catalog: any) => void;
  const models = [{ id: 'gpt-6', label: 'GPT-6', efforts: ['high'] }];
  const requestChatModels = vi.fn(async () => ({ ok: true, data: { state: 'pending', models } }));
  Object.assign(dom.window, { api: { requestChatModels,
    getChatModels: async () => ({ ok: true, data: { state: 'ready', models } }),
    onChatModelsChanged: (listener: typeof receive) => { receive = listener; } } });
  const { initChatModels, applyChatModels, ensureComposerModel } = await import('../src/renderer/chat-models.js');
  initChatModels(); applyChatModels({ multiAgent: {}, goal: {} } as Config); await Promise.resolve();
  let done = false;
  const result = ensureComposerModel(true).then(value => { done = true; return value; });
  await Promise.resolve(); await Promise.resolve();
  expect(done).toBe(false); expect(requestChatModels).toHaveBeenCalledTimes(1);
  receive({ state: 'ready', models: available ? models : [{ id: 'gpt-6', label: 'GPT-6', efforts: ['medium'] }] });
  expect(await result).toEqual(available ? { model: 'gpt-6', reasoningEffort: 'high' } : null);
});

it('a send for an exact default requests missing models once and waits for the pushed catalog before selecting', async () => {
  dom = new JSDOM(await readFile('src/renderer/index.html', 'utf8'));
  vi.stubGlobal('window', dom.window); vi.stubGlobal('document', dom.window.document);
  const requestChatModels = vi.fn(async () => ({ ok: true, data: { state: 'pending', requestedAt: 1, observedAt: null, models: [] } }));
  const models = [{ id: 'gpt-6', label: 'GPT-6', efforts: ['high'] }];
  let ready = false;
  Object.assign(dom.window, { api: { requestChatModels, getChatModels: async () => ({ ok: true,
    data: ready ? { state: 'ready', requestedAt: 1, observedAt: 2, models } : { state: 'unknown', requestedAt: null, observedAt: null, models: [] } }) } });
  const { initChatModels, ensureComposerModel, applyChatModels, applyComposerSessionModel } = await import('../src/renderer/chat-models.js');
  initChatModels();
  const config = { ui: { defaultChatModel: 'gpt-6', defaultChatReasoning: 'high' }, multiAgent: {}, goal: {} } as Config;
  applyChatModels(config); await Promise.resolve();
  applyComposerSessionModel(null, null);
  const first = ensureComposerModel(), second = ensureComposerModel();
  let resolved = false; void first.then(() => { resolved = true; });
  await Promise.resolve(); await Promise.resolve();
  expect(requestChatModels).toHaveBeenCalledTimes(1); expect(resolved).toBe(false);
  ready = true;
  applyChatModels(config); await Promise.resolve();
  expect(await first).toEqual({ model: 'gpt-6', reasoningEffort: 'high' });
  expect(await second).toEqual({ model: 'gpt-6', reasoningEffort: 'high' });
});

it('sends Automatic at once when no particular model was asked for and no list is readable yet (#864)', async () => {
  dom = new JSDOM(await readFile('src/renderer/index.html', 'utf8'));
  vi.stubGlobal('window', dom.window); vi.stubGlobal('document', dom.window.document);
  const requestChatModels = vi.fn(async () => ({ ok: true, data: { state: 'pending', requestedAt: 1, observedAt: null, models: [] } }));
  Object.assign(dom.window, { api: { requestChatModels, getChatModels: async () => ({ ok: true, data: { state: 'pending', requestedAt: 1, observedAt: null, models: [] } }) } });
  const { initChatModels, ensureComposerModel, applyChatModels, applyComposerSessionModel, composerSendModel } = await import('../src/renderer/chat-models.js');
  initChatModels(); applyChatModels({ multiAgent: {}, goal: {} } as Config); await Promise.resolve();
  applyComposerSessionModel(null, null);
  // Go and Free accounts have no picker at all; Send used to wait two minutes for a list that never came.
  expect(composerSendModel()).toEqual({ model: null, reasoningEffort: null });
  expect(await ensureComposerModel()).toEqual({ model: null, reasoningEffort: null });
  expect(requestChatModels).not.toHaveBeenCalled();
});

it('a failed discovery confirms no exact default and settles its wait', async () => {
  dom = new JSDOM(await readFile('src/renderer/index.html', 'utf8'));
  vi.stubGlobal('window', dom.window); vi.stubGlobal('document', dom.window.document);
  Object.assign(dom.window, { api: { requestChatModels: async () => ({ ok: true, data: { state: 'unavailable', requestedAt: 1, observedAt: 2, models: [] } }),
    getChatModels: async () => ({ ok: true, data: { state: 'unknown', requestedAt: null, observedAt: null, models: [] } }) } });
  const { initChatModels, ensureComposerModel, applyChatModels, applyComposerSessionModel } = await import('../src/renderer/chat-models.js');
  initChatModels(); applyChatModels({ ui: { defaultChatModel: 'gpt-6', defaultChatReasoning: 'high' }, multiAgent: {}, goal: {} } as Config);
  applyComposerSessionModel(null, null);
  expect(await ensureComposerModel()).toBeNull();
});









it('binds composer selection to the selected session across delayed catalog and A-B-A navigation', async () => {
  dom = new JSDOM(await readFile('src/renderer/index.html', 'utf8'));
  vi.stubGlobal('window', dom.window); vi.stubGlobal('document', dom.window.document);
  const models = [{ id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol', efforts: ['high', 'xhigh'] }];
  let resolve!: (value: unknown) => void;
  Object.assign(dom.window, { api: { getChatModels: () => new Promise(done => { resolve = done; }) } });
  const { initChatModels, applyChatModels, applyComposerSessionModel, confirmedComposerModel } = await import('../src/renderer/chat-models.js');
  initChatModels(); applyChatModels({ multiAgent: {}, goal: {} } as Config);
  const high = { model: 'GPT-5.6 Sol', reasoningEffort: 'high' as const, observedAt: 1 };
  applyComposerSessionModel('worker:1', high);
  expect(confirmedComposerModel()).toBeNull();
  resolve({ ok: true, data: { state: 'ready', requestedAt: 1, observedAt: 2, models } }); await Promise.resolve();
  expect(confirmedComposerModel()).toEqual({ model: 'gpt-5.6-sol', reasoningEffort: 'high' });
  applyComposerSessionModel('other:2', null);
  expect(confirmedComposerModel()).toBeNull();
  applyComposerSessionModel('worker:3', high);
  expect(confirmedComposerModel()?.reasoningEffort).toBe('high');
  applyComposerSessionModel('worker:3', { ...high, reasoningEffort: 'xhigh', observedAt: 4 });
  expect(confirmedComposerModel()?.reasoningEffort).toBe('xhigh');
  applyComposerSessionModel('worker:3', high);
  expect(confirmedComposerModel()?.reasoningEffort).toBe('xhigh');
});

it('uses ordinary new-chat defaults only when there is no per-conversation selection', async () => {
  dom = new JSDOM(await readFile('src/renderer/index.html', 'utf8'));
  vi.stubGlobal('window', dom.window); vi.stubGlobal('document', dom.window.document);
  const models = [
    { id: 'gpt-6-pro', label: 'GPT-6 Pro', efforts: ['pro'] },
    { id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol', efforts: ['high', 'xhigh'] }
  ];
  Object.assign(dom.window, { api: { getChatModels: async () => ({ ok: true, data: { state: 'ready', requestedAt: 1, observedAt: 2, models } }) } });
  const { initChatModels, applyChatModels, applyComposerSessionModel, confirmedComposerModel } = await import('../src/renderer/chat-models.js');
  const config = {
    ui: { defaultChatModel: 'gpt-5.6-sol', defaultChatReasoning: 'xhigh' },
    multiAgent: { defaultModel: 'gpt-6-pro', defaultReasoning: 'pro' },
    goal: { helperModel: 'gpt-5.6-sol', helperReasoning: 'high' }
  } as unknown as Config;
  initChatModels(); applyChatModels(config); await Promise.resolve();

  applyComposerSessionModel(null, null);
  expect(confirmedComposerModel()).toEqual({ model: 'gpt-5.6-sol', reasoningEffort: 'xhigh' });

  applyComposerSessionModel('existing:1', { model: 'gpt-5.6-sol', reasoningEffort: 'high', observedAt: 3 });
  expect(confirmedComposerModel()).toEqual({ model: 'gpt-5.6-sol', reasoningEffort: 'high' });
  applyComposerSessionModel('existing:2', null);
  expect(confirmedComposerModel()).toBeNull();
  applyComposerSessionModel(null, null);
  expect(confirmedComposerModel()).toEqual({ model: 'gpt-5.6-sol', reasoningEffort: 'xhigh' });
});
















it('paints catalog pushes immediately and refuses late startup reads without refetching on unrelated state', async () => {
  dom = new JSDOM(await readFile('src/renderer/index.html', 'utf8'));
  vi.stubGlobal('window', dom.window); vi.stubGlobal('document', dom.window.document);
  let receive!: (catalog: any) => void, resolve!: (result: any) => void;
  const getChatModels = vi.fn(() => new Promise<any>(done => { resolve = done; }));
  Object.assign(dom.window, { api: { getChatModels, onChatModelsChanged: (listener: typeof receive) => { receive = listener; } } });
  const { initChatModels, applyChatModels, confirmedComposerModel } = await import('../src/renderer/chat-models.js');
  const config = { multiAgent: {}, goal: {} } as Config;
  initChatModels(); applyChatModels(config);
  receive({ state: 'ready', requestedAt: 1, observedAt: 2, models: [{ id: '5.6', label: 'GPT-5.6 Sol', efforts: ['high', 'pro'] }] });
  expect(confirmedComposerModel()).toEqual({ model: '5.6', reasoningEffort: 'high' });
  resolve({ ok: true, data: { state: 'pending', requestedAt: 1, observedAt: null, models: [] } }); await Promise.resolve();
  expect(confirmedComposerModel()).toEqual({ model: '5.6', reasoningEffort: 'high' });
  applyChatModels(config); applyChatModels(config);
  expect(getChatModels).toHaveBeenCalledTimes(1);
});




it('keeps an exact saved default exact without a list (#104, #864)', async () => {
  dom = new JSDOM(await readFile('src/renderer/index.html', 'utf8'));
  vi.stubGlobal('window', dom.window); vi.stubGlobal('document', dom.window.document);
  let receive!: (catalog: any) => void;
  Object.assign(dom.window, { api: {
    getChatModels: async () => ({ ok: true, data: { state: 'pending', requestedAt: 1, observedAt: null, models: [] } }),
    onChatModelsChanged: (listener: typeof receive) => { receive = listener; } } });
  const { initChatModels, applyChatModels, applyComposerSessionModel, composerSendModel } = await import('../src/renderer/chat-models.js');
  initChatModels(); applyChatModels({ ui: { defaultChatModel: 'gpt-6', defaultChatReasoning: 'high' }, multiAgent: {}, goal: {} } as Config); await Promise.resolve();
  applyComposerSessionModel(null, null);
  expect(composerSendModel()).toBeNull();
  receive({ state: 'unavailable', requestedAt: 1, observedAt: 2, models: [], error: 'ChatGPT’s native model picker could not be read.' });
  expect(composerSendModel(), 'never replace an exact default with Automatic').toBeNull();
});
