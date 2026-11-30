import {expect,it,vi} from 'vitest';
import {mountChat,waitFor,settle} from './renderer-state.harness.js';
vi.mock('../src/renderer/workspace-terminal.js',()=>({createWorkspaceTerminal:()=>({update:vi.fn(),show:vi.fn(),hide:vi.fn(),newTab:vi.fn(()=>null),tabs:vi.fn(()=>[]),selectTab:vi.fn(),closeTab:vi.fn()})}));
vi.mock('../src/renderer/pet.js',()=>({initPet:()=>Object.assign(()=>{}, {toggle:()=>{},isVisible:()=>false})}));

it('removes ChatGPT sending/Goal/worker surfaces while keeping access, files and history', async () => {
  const send=vi.fn(async()=>({ok:true,data:null})),open=vi.fn(async()=>({ok:true,data:true}));
  const {window,state,push}=await mountChat({chatProvider:'venice'},[],{sendInput:send,openLink:open});
  const doc=window.document;
  await waitFor(()=>expect(doc.documentElement.dataset.chatProvider).toBe('venice'));
  for(const selector of ['#composer','#sidebarScheduled','#groups [data-group="agents"]']) {
    const node=doc.querySelector<HTMLElement>(selector)!;
    expect(node.hidden,selector).toBe(true);expect(node.inert,selector).toBe(true);
  }
  for(const selector of ['[data-tab="agents-goal"]','[data-tab="agents-models"]','[data-tab="agents-workers"]','[data-agents-page="goal"]','[data-chatgpt-instructions]','#chatPersonality','#chatWritingStyle'])expect(doc.querySelector(selector),selector).toBeNull();
  expect(doc.getElementById('veniceWorkspaceEntry')!.hidden).toBe(false);
  expect(doc.querySelector('[data-tab="agents-tools"]')!.hasAttribute('data-chatgpt-only')).toBe(false);
  expect(doc.getElementById('timeline')).not.toBeNull();expect(doc.getElementById('backgroundExecStatus')).not.toBeNull();
  (doc.getElementById('openVenice') as HTMLButtonElement).click();
  await waitFor(()=>expect(open).toHaveBeenCalledExactlyOnceWith('https://venice.ai/chat/agent',{external:true}));
  const input=doc.getElementById('chatInput') as HTMLTextAreaElement;
  input.value='synthetic retired send'; input.dispatchEvent(new window.Event('input',{bubbles:true}));
  doc.getElementById('composer')!.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  await settle();expect(send).not.toHaveBeenCalled();expect(input.value).toBe('synthetic retired send');
  push({...state,config:{...state.config,goal:{...state.config.goal,enabled:true},multiAgent:{...state.config.multiAgent,enabled:true}}});
  await settle();expect(doc.getElementById('composer')!.hidden).toBe(true);
});

it('excludes retired settings from search without removing common access/appearance settings',async()=>{
  const {window}=await mountChat({chatProvider:'venice'});
  await waitFor(()=>expect(window.document.documentElement.dataset.chatProvider).toBe('venice'));
  const {collectSettings}=await import('../src/renderer/settings-search.js');
  const entries=collectSettings(window.document);
  expect(entries.some(e=>['agents-goal','agents-workers','agents-models','setup'].includes(e.tab))).toBe(false);
  expect(entries.some(e=>e.tab==='agents-tools')).toBe(true);
  expect(entries.some(e=>e.tab==='agents-browser')).toBe(true);
  expect(entries.some(e=>e.tab==='appearance')).toBe(true);
});

it('keeps an older host snapshot on its existing composer contract',async()=>{
  const {window}=await mountChat();
  await waitFor(()=>expect(window.document.getElementById('chatInput')).not.toBeNull());
  expect(window.document.documentElement.dataset.chatProvider).toBeUndefined();
  expect(window.document.getElementById('veniceWorkspaceEntry')!.hidden).toBe(true);
  expect(window.document.getElementById('composer')!.hidden).toBe(false);
});
