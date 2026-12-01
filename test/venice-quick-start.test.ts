import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import type { AppState } from '../src/shared/types.js';
let dom: JSDOM, apply: typeof import('../src/renderer/provider-workspace.js').applyProviderWorkspace;
let language: typeof import('../src/renderer/i18n.js').setLanguage, state: AppState;
const open=vi.fn(async (..._args: unknown[])=>({ok:true,data:true}));
const install=vi.fn(()=>{});
const node = <T extends HTMLElement>(id: string) => dom.window.document.getElementById(id) as T;
beforeEach(async () => {
  vi.resetModules();
  dom = new JSDOM(readFileSync('src/renderer/index.html', 'utf8'), {url:'https://synthetic.invalid/'});
  vi.stubGlobal('window', dom.window); vi.stubGlobal('document', dom.window.document);
  open.mockClear(); install.mockClear();
  Object.assign(dom.window, {api: {openLink:open}});
  node('veniceInstallExtension').addEventListener('click',()=>install());
  const dialog=node<HTMLDialogElement>('veniceQuickStartDialog');
  dialog.showModal=function(){this.open=true;}; dialog.close=function(){this.open=false;};
  apply=(await import('../src/renderer/provider-workspace.js')).applyProviderWorkspace;
  language=(await import('../src/renderer/i18n.js')).setLanguage; language('en');
  state={chatProvider:'venice',bridge:{running:true,port:8766,paired:false,present:false}} as AppState;
});
afterEach(()=>{dom.window.close();vi.unstubAllGlobals();});
it('opens a labelled three-step guide without opening a site, installing or changing permissions',()=>{
  apply(state); node('veniceQuickStart').click();
  const d=node<HTMLDialogElement>('veniceQuickStartDialog'); expect(d.open).toBe(true);
  expect(d.getAttribute('aria-labelledby')).toBe('veniceQuickStartTitle'); expect(d.getAttribute('aria-describedby')).toBe('veniceQuickStartIntro');
  expect(d.querySelectorAll('ol > li')).toHaveLength(3); expect(node('veniceQuickStartTitle').textContent).toBe('Start a task in Venice');
  expect(node('veniceGuidePrivacy').textContent).toContain('outside the selected folders');
  expect(open).not.toHaveBeenCalled(); expect(install).not.toHaveBeenCalled();
  node('veniceGuideClose').click(); expect(d.open).toBe(false);
});
it('reuses the existing installation action and closes the guide first',()=>{
  apply(state); node('veniceQuickStart').click(); node('veniceGuideInstall').click();
  expect(node<HTMLDialogElement>('veniceQuickStartDialog').open).toBe(false); expect(install).toHaveBeenCalledTimes(1); expect(open).not.toHaveBeenCalled();
});
it('opens only the existing Venice URL and does not duplicate listeners on state updates',async()=>{
  apply(state); apply(state); apply(state); node('veniceQuickStart').click(); node('veniceGuideOpen').click();
  expect(node<HTMLDialogElement>('veniceQuickStartDialog').open).toBe(false); expect(open).toHaveBeenCalledExactlyOnceWith('https://venice.ai/chat/agent',{external:true});
});
it('reports only the listening bridge port, never a paired browser as a successful Venice connection',()=>{
  apply(state); expect(node('veniceBridgeStatus').textContent).toBe('Local bridge listening on port 8766');
  apply({...state,bridge:{...state.bridge,paired:true,present:true}}); expect(node('veniceBridgeStatus').textContent).toBe('Local bridge listening on port 8766');
  apply({...state,bridge:{...state.bridge,port:8767}});expect(node('veniceBridgeStatus').textContent).toBe('Local bridge listening on port 8767');
  apply({...state,bridge:{...state.bridge,running:false,port:null}});expect(node('veniceBridgeStatus').textContent).toBe('Local bridge unavailable. Check Connection & history in Settings.');
});
it('does not initialize this entry point or its guide for an older host',()=>{
  apply({...state,chatProvider:undefined}); expect(node('veniceWorkspaceEntry').hidden).toBe(true);node('veniceQuickStart').click(); expect(node<HTMLDialogElement>('veniceQuickStartDialog').open).toBe(false); expect(open).not.toHaveBeenCalled();
});
it('repaints the guide, actions and bridge caption in Japanese without replacing the focused control',()=>{
  apply(state); node('veniceQuickStart').click();const button=node<HTMLButtonElement>('veniceGuideOpen');button.focus();language('ja');
  expect(node('veniceQuickStartTitle').textContent).toBe('Veniceで作業を始める'); expect(button.textContent).toBe('Veniceを開く'); expect(dom.window.document.activeElement).toBe(button);
  expect(node('veniceBridgeStatus').textContent).toBe('ローカル接続の待受ポート：8766'); expect(node('veniceGuidePrivacy').textContent).toContain('選択したフォルダーの外');
});
it.each(['ja','en'])('requires every guide and status key directly in %s rather than relying on fallback',lang=>{
  const catalog=JSON.parse(readFileSync(`src/renderer/locales/${lang}.json`,'utf8'));
  const source=readFileSync('src/renderer/venice-quick-start.ts','utf8');
  const keys=[...source.matchAll(/^    \w+: (.+),?$/gm)].map(match=>JSON.parse('"'+match[1]!.replace(/,$/,'').slice(1,-1).replace(/"/g,'\\"')+'"'));
  expect(keys).toHaveLength(13);
  for(const key of [...keys,'Your local workspace','Local bridge listening on port {0}','Local bridge unavailable. Check Connection & history in Settings.'])expect(catalog[key],key).toBeTruthy();
});
