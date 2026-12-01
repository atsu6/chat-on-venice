import { createRequire, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';
import { afterEach, expect, it, vi } from 'vitest';
const require = createRequire(import.meta.url);
const { agentHarness, read, tick } = require('./venice-bridge-harness.cjs');
const image = require('./fixtures/venice-synthetic-image.cjs');
const cleanups: Array<() => void> = [], scope = { after: (close: () => void) => cleanups.push(close) };
afterEach(() => { for (const close of cleanups.splice(0)) close(); });
async function settled(check: () => boolean) { for (let i = 0; i < 100; i++) { await tick(); if (check()) return; } throw new Error('Synthetic image UI did not settle'); }
function panel() {
  const h = agentHarness(scope);
  vm.runInNewContext(read('venice-panel.js'), { window: h.brain, location: h.brain.location, document: h.brain.document, crypto: h.brain.crypto });
  const root: ShadowRoot = h.brain.document.getElementById('cos-venice-panel').shadowRoot;
  return { h, root };
}
it('screen approval defaults OFF, sends an independent fifth argument and resets for another run', async () => {
  const source = readFileSync('src/renderer/chat.ts', 'utf8'), start = source.indexOf('export function initVeniceGrantDialog()');
  const code = stripTypeScriptTypes(source.slice(start, source.indexOf('export function initChat(', start)).replace('export function', 'function'));
  const html = readFileSync('src/renderer/index.html', 'utf8').match(/<dialog class="plugin-dialog" id="veniceGrantDialog"[\s\S]*?<\/dialog>/)![0];
  const dom = new JSDOM(html, { runScripts: 'outside-only' }); cleanups.push(() => dom.window.close()); const w = dom.window;
  const dialog = w.document.querySelector('dialog')!; dialog.showModal = () => dialog.setAttribute('open', ''); dialog.close = () => dialog.removeAttribute('open');
  let publish!: (rows: unknown[]) => void; const answer = vi.fn(async () => ({ ok: true }));
  const pending = { id: 'first', sessionId: 'local', sessionTitle: 'Synthetic owner', project: null, tab: { id: 1, url: 'https://venice.ai/chat/synthetic' }, instructionSummary: 'synthetic', tools: ['core/read'], roots: ['/synthetic'] };
  Object.assign(w, { api: { onVeniceGrantPending: (fn: typeof publish) => { publish = fn; }, veniceGrantPending: async () => ({ ok: true, data: [] }), veniceGrantAnswer: answer } });
  w.eval('const api=window.api;' + code + ';initVeniceGrantDialog();'); await Promise.resolve(); publish([pending]);
  const screen = w.document.getElementById('veniceGrantScreen') as HTMLInputElement;
  expect(screen.checked).toBe(false); expect(w.document.getElementById(screen.getAttribute('aria-describedby')!)!.textContent).toContain('クリックや文字入力は許可しません');
  screen.click(); w.document.getElementById('veniceGrantAllow')!.click(); await Promise.resolve();
  expect(answer).toHaveBeenCalledExactlyOnceWith('first', true, false, false, true);
  publish([{ ...pending, id: 'second' }]); expect(screen.checked).toBe(false);
});
it('registers independent desktop and image UI explanations in both required catalogs directly', () => {
  for (const lang of ['ja', 'en']) {
    const catalog = JSON.parse(readFileSync(`src/renderer/locales/${lang}.json`, 'utf8'));
    for (const key of ['Also allow reading the desktop', 'Venice can receive screenshots and UI text from other apps, outside the selected folders. This does not allow clicks or typing.']) expect(catalog[key]?.trim()).toBeTruthy();
    const messages = JSON.parse(readFileSync(`extension/_locales/${lang}/messages.json`, 'utf8'));
    for (const key of ['venice_attach_png', 'venice_image_notice', 'venice_image_invalid', 'venice_remove_image', 'venice_observation_image']) expect(messages[key]?.message?.trim()).toBeTruthy();
  }
});
it('previews/removes one selected PNG and blocks unsupported image data without sending', async () => {
  const { h, root } = panel(); await settled(() => root.getElementById('state')!.textContent === '待機中');
  const input = root.getElementById('image') as HTMLInputElement;
  const file = new h.brain.File([Buffer.from(image.data, 'base64')], image.name, { type: 'image/png' });
  Object.defineProperty(input, 'files', { configurable: true, value: [file] }); input.dispatchEvent(new h.brain.Event('change'));
  await settled(() => !!root.querySelector('#imagePreview img'));
  expect(root.querySelector('#imagePreview img')!.getAttribute('src')).toBe(`data:image/png;base64,${image.data}`);
  expect((root.getElementById('removeImage') as HTMLElement).hidden).toBe(false); root.getElementById('removeImage')!.click();
  expect(root.querySelector('#imagePreview img')).toBeNull();
  Object.defineProperty(input, 'files', { value: [new h.brain.File(['<svg>'], 'unsafe.svg', { type: 'image/svg+xml' })] }); input.dispatchEvent(new h.brain.Event('change'));
  expect(root.getElementById('message')!.textContent).toContain('PNG 1枚'); expect(h.prompts).toHaveLength(0);
});
it('renders native text literally and a bounded image; malformed images cannot create active markup', async () => {
  const { h, root } = panel(); await settled(() => root.getElementById('state')!.textContent === '待機中');
  let id = ''; h.brain.addEventListener('message', (event: MessageEvent) => { if (event.data?.op === 'run') id = event.data.id; });
  h.brain.__cosVeniceAgent = { ...h.api, runTask: () => new Promise(() => {}) };
  (root.getElementById('instruction') as HTMLTextAreaElement).value = 'synthetic only'; root.getElementById('instruction')!.dispatchEvent(new h.brain.Event('input', { bubbles: true })); root.getElementById('run')!.click(); await settled(() => !!id);
  const content = [{ type: 'text', text: '<button onclick=bad>literal</button>\0\nlong line' }, { type: 'image', ...image }];
  h.brain.postMessage({ type: 'cos-venice-panel-event', event: 'observation', id, index: 1, result: { content } }, 'https://venice.ai');
  await settled(() => !!root.querySelector('.observation'));
  expect(root.querySelector('.observation pre')!.textContent).toBe('<button onclick=bad>literal</button> \nlong line');
  expect(root.querySelector('.observation button')).toBeNull(); expect(root.querySelector('.observation img')!.getAttribute('src')).toBe(`data:image/png;base64,${image.data}`);
  h.brain.postMessage({ type: 'cos-venice-panel-event', event: 'observation', id, index: 2, result: { content: [{type: 'image', data: '<script>', mimeType: 'image/svg+xml'}] } }, 'https://venice.ai'); await tick();
  expect(root.querySelectorAll('.observation')).toHaveLength(1);
});

it('shows the host window constraint only with screen consent and resets it for another request', async () => {
  const source=readFileSync('src/renderer/chat.ts','utf8'),start=source.indexOf('export function initVeniceGrantDialog()');
  const code=stripTypeScriptTypes(source.slice(start,source.indexOf('export function initChat(',start)).replace('export function','function'));
  const html=readFileSync('src/renderer/index.html','utf8').match(/<dialog class="plugin-dialog" id="veniceGrantDialog"[\s\S]*?<\/dialog>/)![0];
  const dom=new JSDOM(html,{runScripts:'outside-only'});cleanups.push(()=>dom.window.close());const w=dom.window,dialog=w.document.querySelector('dialog')!;dialog.showModal=()=>dialog.setAttribute('open','');dialog.close=()=>dialog.removeAttribute('open');
  let publish!:(rows:unknown[])=>void;Object.assign(w,{api:{onVeniceGrantPending:(fn:typeof publish)=>{publish=fn;},veniceGrantPending:async()=>({ok:true,data:[]})}});
  w.eval('const api=window.api;'+code+';initVeniceGrantDialog();');await Promise.resolve();
  const request={id:'pinned',sessionId:'local',sessionTitle:'Synthetic',project:null,tab:{id:1,url:'https://venice.ai/chat/synthetic'},tools:['core/read'],instructionSummary:'synthetic',roots:['/synthetic'],screenConstraint:{title:'<img src=x> synthetic only'}};
  publish([request]);const screen=w.document.getElementById('veniceGrantScreen') as HTMLInputElement;const row=w.document.getElementById('veniceGrantScreenConstraint')!;expect(row.hidden).toBe(true);screen.click();expect(row.hidden).toBe(false);expect(w.document.getElementById('veniceGrantScreenTarget')!.textContent).toBe(request.screenConstraint.title);expect(row.querySelector('img')).toBeNull();
  publish([{...request,id:'another',screenConstraint:undefined}]);expect(row.hidden).toBe(true);expect(screen.checked).toBe(false);expect(w.document.getElementById('veniceGrantScreenTarget')!.textContent).toBe('');
  for(const lang of ['ja','en'])expect(JSON.parse(readFileSync(`src/renderer/locales/${lang}.json`,'utf8'))['Desktop limited to this window:']).toBeTruthy();
});
