import {afterEach,expect,it,vi} from 'vitest';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
const html=await readFile(new URL('../extension/venice-popup.html',import.meta.url),'utf8');
const i18n=await readFile(new URL('../extension/i18n.js',import.meta.url),'utf8');
const shell=await readFile(new URL('../extension/popup-shell.js',import.meta.url),'utf8');
const script=await readFile(new URL('../extension/venice-popup.js',import.meta.url),'utf8');
const manifest=JSON.parse(await readFile(new URL('../extension/manifest.json',import.meta.url),'utf8'));
const catalogs=Object.fromEntries(await Promise.all(['en','ja','tr'].map(async locale=>[locale,JSON.parse(await readFile(new URL(`../extension/_locales/${locale}/messages.json`,import.meta.url),'utf8'))])));
let popup:JSDOM|undefined;
afterEach(()=>{popup?.window.close();});
const settle=()=>new Promise(resolve=>setTimeout(resolve,0));
async function openPopup(reply:unknown={connected:true,port:8766,version:'2.1.55'},language='en'){
  popup=new JSDOM(html,{url:'https://extension-popup.test/',runScripts:'outside-only'});
  const messages:Array<{type:string}>=[];
  const send=vi.fn(async(message:{type:string;language?:string})=>{
    if(message.type==='i18n_catalog')return {ok:true,language:message.language||language,messages:catalogs[message.language||language]};
    messages.push(message);if(reply instanceof Error)throw reply;return reply;
  });
  const interval=vi.fn();
  Object.assign(popup.window,{
    chrome:{i18n:{getMessage:()=>'',getUILanguage:()=>language},runtime:{sendMessage:send},
      storage:{local:{get:async()=>({appLanguage:language})},onChanged:{addListener:vi.fn()}}},
    setInterval:interval
  });
  popup.window.eval(i18n);popup.window.eval(shell);popup.window.eval(script);
  await (popup.window as any).CLF_I18N.ready;await settle();
  return {doc:popup.window.document,send,messages,interval};
}
it('declares Chrome locale placeholders and loads the shared i18n helper before popup code',async()=>{
  expect(manifest.default_locale).toBe('en');expect(manifest.name).toBe('__MSG_extension_name__');
  expect(manifest.description).toBe('__MSG_extension_description__');expect(manifest.action.default_title).toBe('__MSG_extension_action_title__');
  expect(manifest.action.default_popup).toBe('venice-popup.html');
  expect(html.indexOf('src="i18n.js"')).toBeLessThan(html.indexOf('src="popup-shell.js"'));
  expect(html.indexOf('src="popup-shell.js"')).toBeLessThan(html.indexOf('src="venice-popup.js"'));
  expect((html.match(/<script\b[^>]*>/gi)??[]).every(tag=>/\bsrc=/.test(tag))).toBe(true);
  await openPopup();expect((popup!.window as any).CLF_I18N.t('missing_key','Port $1',8765)).toBe('Port 8765');
});
it.each(['en','ja','tr'])('uses chrome.i18n for static and dynamic popup text in %s',async language=>{
  const {doc}=await openPopup(undefined,language);
  const messages=catalogs[language],english=catalogs.en;
  expect(doc.documentElement.lang).toBe(language);
  expect(doc.querySelector('h1')!.textContent).toBe(messages.extension_name.message);
  expect(doc.getElementById('state')!.textContent).toBe((messages.venice_popup_found??english.venice_popup_found).message);
  expect(doc.getElementById('endpoint')!.textContent).toContain('8766');
  expect(doc.getElementById('refresh')!.textContent).toBe((messages.venice_popup_refresh??english.venice_popup_refresh).message);
});
it('identifies its endpoint without pairing, cookie transfer or a grant',async()=>{
  const {doc,messages,interval}=await openPopup();
  expect(messages).toEqual([{type:'cos-venice-status'}]);expect(interval).not.toHaveBeenCalled();
  expect(doc.getElementById('endpoint')!.textContent).toContain('2.1.55');
  for(const id of ['signInTransfer','overwriteToggle','timeToggle','retryBtn','d-chat','d-req'])expect(doc.getElementById(id)).toBeNull();
  expect(doc.querySelector('input,form')).toBeNull();
});
it('re-enables explicit retry after a network exception',async()=>{
  const {doc,messages,send}=await openPopup(new Error('synthetic offline'));
  expect(doc.getElementById('state')!.textContent).toBe(catalogs.en.venice_popup_missing.message);
  expect((doc.getElementById('refresh') as HTMLButtonElement).disabled).toBe(false);
  send.mockImplementation(async message=>{messages.push(message);return {connected:true,port:8766,version:'2.1.55'} as any;});
  doc.getElementById('refresh')!.click();await settle();
  expect(messages).toEqual([{type:'cos-venice-status'},{type:'cos-venice-status'}]);
  expect(doc.getElementById('state')!.textContent).toBe(catalogs.en.venice_popup_found.message);
  expect((doc.getElementById('refresh') as HTMLButtonElement).disabled).toBe(false);
});
it('does not issue another request while the current identification is pending',async()=>{
  const {doc,send}=await openPopup();let release!:(value:any)=>void;
  send.mockImplementation(()=>new Promise(resolve=>{release=resolve;}));
  const button=doc.getElementById('refresh') as HTMLButtonElement;
  button.click();button.click();expect(send.mock.calls.filter(([message])=>message.type==='cos-venice-status')).toHaveLength(2);
  expect(button.disabled).toBe(true);expect(doc.getElementById('state')!.textContent).toBe(catalogs.en.venice_popup_checking.message);
  release({connected:false,error:'venice_app_not_found'});await settle();expect(button.disabled).toBe(false);
});
it.each([
  ['venice_app_not_found','venice_popup_missing'],['incompatible_venice_app','venice_popup_incompatible'],['venice_app_disconnected','venice_popup_disconnected']
])('reports %s without a misleading endpoint',async(error,key)=>{
  const {doc}=await openPopup({connected:false,error});expect(doc.getElementById('state')!.textContent).toBe(catalogs.en[key].message);
  expect(doc.getElementById('endpoint')!.textContent).toBe('');expect(doc.getElementById('pill')!.classList.contains('off')).toBe(true);
});
it('rounds the page up to a whole pixel, so Chrome does not size the popup a fraction short and scroll it',()=>{
  let height=566.56,resized:(()=>void)|undefined;
  popup=new JSDOM(html,{url:'https://extension-popup.test/',runScripts:'outside-only'});
  Object.assign(popup.window,{chrome:{storage:{local:{get:async()=>({})}}},ResizeObserver:class{constructor(callback:()=>void){resized=callback;}observe(){resized?.();}}});
  popup.window.HTMLElement.prototype.getBoundingClientRect=function(){return {height} as DOMRect;};
  popup.window.eval(shell);const root=popup.window.document.documentElement;
  expect(root.style.minHeight).toBe('567px');height=897.3;resized!();expect(root.style.minHeight).toBe('898px');
  height=566.56;resized!();expect(root.style.minHeight).toBe('567px');height=540;resized!();expect(root.style.minHeight).toBe('540px');
});
