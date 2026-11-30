import {expect, it, vi} from 'vitest';
import {mountChat, settle, waitFor} from './renderer-state.harness.js';

vi.mock('../src/renderer/workspace-terminal.js', () => ({createWorkspaceTerminal: () => ({update: vi.fn(), show: vi.fn(), hide: vi.fn(), newTab: vi.fn(() => null), tabs: vi.fn(() => []), selectTab: vi.fn(), closeTab: vi.fn()})}));
vi.mock('../src/renderer/pet.js', () => ({initPet: () => Object.assign(() => {}, {toggle: () => {}, isVisible: () => false})}));

const retired=['goalBackend','loopBackend','goalPrompt','goalObjectivePrompt','goalLoopPrompt','handoffPrompt','customContinue','autoContinue','goalReviewer','goalReviewerWorkers','goalIncludeToolCalls','finishTool','finishHoldOnStop','finishLeadMinutes','rotateTurnMinutes','rotateStopFallback','planBackend','helperModel','helperReasoning','defaultChatModel','defaultChatReasoning','workerModel','workerReasoning','refreshChatModels','goalProvider','goalBaseUrl','goalCustomModel','goalPick','goalModels','goalReasoning','maWorkers','globalMaWorkers','chatsAtOnce','recoverAgentTabs','waitForSubAgents','autoWorktrees','endSleepingWorkerProcesses','archiveWorkerChats','swarmList','swarmReset'];
it.each(['en','ja'] as const)('removes legacy settings but keeps keys and existing worktree management accessible (%s)', async language=>{
  const mounted=await mountChat({chatProvider:'venice'});
  const {setLanguage}=await import('../src/renderer/i18n.js');setLanguage(language);
  const doc=mounted.window.document;
  for(const id of retired)expect(doc.getElementById(id),id).toBeNull();
  for(const tab of ['agents-goal','agents-models','agents-workers'])expect(doc.querySelector(`[data-tab="${tab}"]`),tab).toBeNull();
  doc.querySelector<HTMLButtonElement>('[data-tab="agents-tools"]')!.click();
  for(const id of ['allowUnattributedCalls','strictChatAllowlist','goalKey','goalKeyRemove','goalCustomKey','goalCustomKeyRemove','worktreeCleanupReview']) {
    const el=doc.getElementById(id)!;expect(el,id).not.toBeNull();expect(el.closest('[hidden],[inert]'),id).toBeNull();
  }
  expect(doc.getElementById('storedApiKeysHelp')!.textContent).toContain(language==='en'?"Manage saved API keys. These keys do not change Venice's browser connection.":'保存済みAPIキーを管理します。Veniceのブラウザー接続には影響しません。' );
  expect(mounted.calls).toEqual([]);
});

it.each([true,false])('keeps all retired values and optional presence on shared storage save (%s)',async present=>{
  const mounted=await mountChat({chatProvider:'venice'}),state=structuredClone(mounted.state);
  Object.assign(state.config.ui,{defaultChatModel:'kept-model',defaultChatReasoning:'max',finishTool:true,finishHoldOnStop:true,finishLeadMinutes:3,planBackend:'api',rotateTurnMinutes:45,rotateStopFallback:false,autoContinue:false,customContinue:'kept recovery'});
  Object.assign(state.config.multiAgent,{strictChatAllowlist:false,maxWorkers:7,globalMaxWorkers:11,chatsAtOnce:9,defaultModel:'kept-worker',defaultReasoning:'high',recoverAgentTabs:true,waitForSubAgents:true,autoWorktrees:true,endSleepingWorkerProcesses:true,archiveWorkerChats:true});
  Object.assign(state.config.goal,{enabled:true,mode:'loop',model:'kept-api-model',reasoning:'high',backend:'api',loopBackend:'chatgpt',helperModel:'kept-helper',helperReasoning:'max',reviewerModel:'kept-reviewer',prompt:'kept goal',objectivePrompt:'kept objective',loopPrompt:'kept loop',includeToolCalls:true,provider:{kind:'custom',baseUrl:'http://localhost:11434/v1'}});
  Object.assign(state.config.compaction,{handoffPrompt:'kept handoff',auto:false,autoTokens:12345});
  if(!present) {
    for(const key of ['defaultChatModel','defaultChatReasoning','finishTool','finishHoldOnStop','finishLeadMinutes','planBackend','rotateTurnMinutes','rotateStopFallback','autoContinue','customContinue'])Reflect.deleteProperty(state.config.ui,key);
    for(const key of ['globalMaxWorkers','chatsAtOnce','defaultModel','defaultReasoning','waitForSubAgents','autoWorktrees','endSleepingWorkerProcesses','archiveWorkerChats'])Reflect.deleteProperty(state.config.multiAgent,key);
    for(const key of ['helperModel','helperReasoning','reviewerModel','objectivePrompt','loopPrompt','loopBackend'])Reflect.deleteProperty(state.config.goal,key);
    Reflect.deleteProperty(state.config.compaction,'handoffPrompt');
  }
  mounted.push(state);
  const field=mounted.window.document.getElementById('recordingStorageLimit') as HTMLSelectElement;
  field.value='10';field.dispatchEvent(new mounted.window.Event('change',{bubbles:true}));
  await waitFor(()=>expect(mounted.calls).toHaveLength(1));
  const saved=mounted.calls[0];
  expect(saved.goal).toEqual(state.config.goal);expect(saved.compaction).toEqual(state.config.compaction);
  expect(saved.multiAgent).toEqual(state.config.multiAgent);
  for(const key of ['defaultChatModel','defaultChatReasoning','finishTool','finishHoldOnStop','finishLeadMinutes','planBackend','rotateTurnMinutes','rotateStopFallback','autoContinue','customContinue']) {
    expect(Object.hasOwn(saved.ui,key),key).toBe(present);expect(saved.ui[key],key).toBe((state.config.ui as unknown as Record<string,unknown>)[key]);
  }
  expect(saved.sessions.storageLimitGiB).toBe(10);expect(saved.capabilities).toEqual(state.config.capabilities);expect(saved.readOnly).toBe(state.config.readOnly);
});

it('opens shared settings without discovery, worker reset, provider sends or unsolicited checkout review',async()=>{
  const requestChatModels=vi.fn(),listGoalModels=vi.fn(),resetSwarm=vi.fn(),listWorktreeCleanupOffers=vi.fn();
  const mounted=await mountChat({chatProvider:'venice'},[],{requestChatModels,listGoalModels,resetSwarm,listWorktreeCleanupOffers});
  const doc=mounted.window.document;
  for(const tab of ['agents-tools','agents-browser','home'])doc.querySelector<HTMLButtonElement>(`[data-tab="${tab}"]`)!.click();
  await settle();
  for(const call of [requestChatModels,listGoalModels,resetSwarm,listWorktreeCleanupOffers])expect(call).not.toHaveBeenCalled();
  expect(mounted.calls).toEqual([]);
});

it('keeps custom-key save, failure and in-flight replacement separate from settings',async()=>{
  let finish!: (reply:unknown)=>void;
  const setCustomProviderKey=vi.fn(()=>new Promise(resolve=>{finish=resolve}));
  const mounted=await mountChat({chatProvider:'venice'},[],{setCustomProviderKey});
  const input=mounted.window.document.getElementById('goalCustomKey') as HTMLInputElement;
  const blur=()=>input.dispatchEvent(new mounted.window.Event('blur'));
  input.value='   ';blur();await settle();expect(setCustomProviderKey).not.toHaveBeenCalled();
  input.value='synthetic-first';blur();await waitFor(()=>expect(setCustomProviderKey).toHaveBeenCalledExactlyOnceWith('synthetic-first'));
  input.value='synthetic-newer';finish({ok:true,data:{...mounted.state,hasCustomProviderKey:true}});await settle();
  expect(input.value).toBe('synthetic-newer');
  blur();await waitFor(()=>expect(setCustomProviderKey).toHaveBeenCalledTimes(2));
  finish({ok:false,error:'synthetic secure storage refusal'});await settle();expect(input.value).toBe('synthetic-newer');
  expect(mounted.calls).toEqual([]);
});

it('reviews existing checkouts only on request and preserves exact remove identity and cancellation',async()=>{
  const offer={runId:'f0ebc42e-c880-4701-971e-b1797e568883',agentId:'worker-2',label:'Synthetic retained work',reason:'completed',workspace:'/synthetic/worker-2',dirty:false,ignoredFiles:false,uniqueCommits:false,changeCount:0};
  const listWorktreeCleanupOffers=vi.fn(async()=>({ok:true,data:[offer]}));
  const removeWorktreeCleanupOffer=vi.fn(async()=>({ok:true,data:{removed:false}}));
  const mounted=await mountChat({chatProvider:'venice'},[],{listWorktreeCleanupOffers,removeWorktreeCleanupOffer});
  const doc=mounted.window.document;
  doc.querySelector<HTMLButtonElement>('[data-tab="agents-tools"]')!.click();await settle();
  expect(listWorktreeCleanupOffers).not.toHaveBeenCalled();
  const review=doc.getElementById('worktreeCleanupReview') as HTMLButtonElement;review.click();
  await waitFor(()=>expect(doc.querySelector('[data-worktree-remove]')).not.toBeNull());
  const remove=doc.querySelector<HTMLButtonElement>('[data-worktree-remove]')!;
  remove.focus();remove.click();
  await waitFor(()=>expect(removeWorktreeCleanupOffer).toHaveBeenCalledExactlyOnceWith(offer.runId,offer.agentId));
  await waitFor(()=>expect(listWorktreeCleanupOffers).toHaveBeenCalledTimes(2));
  await settle();
  const kept=doc.querySelector<HTMLButtonElement>('[data-worktree-remove]')!;
  expect(kept.disabled).toBe(false);expect(doc.activeElement).toBe(kept);
  expect(doc.getElementById('worktreeCleanupList')!.textContent).toContain('Synthetic retained work');
  expect(mounted.calls).toEqual([]);
});
