import {readFileSync, promises as fs} from 'node:fs';
import path from 'node:path';
import {afterAll, afterEach, beforeAll, expect, it, vi} from 'vitest';
vi.mock('electron', () => ({safeStorage: {
  isAsyncEncryptionAvailable: async () => true, getSelectedStorageBackend: () => 'unknown',
  encryptStringAsync: async (value: string) => Buffer.from(value),
  decryptStringAsync: async (value: Buffer) => ({result: value.toString(), shouldReEncrypt: false})
}, shell: {}, clipboard: {}}));
import vm from 'node:vm';
import {transformSync} from 'esbuild';
import {CHATGPT_UNAVAILABLE} from '../src/shared/chat-provider.js';
import {configureChatProvider, chatProvider, chatgptAutomationEnabled, chatgptIpcChannel, chatgptBridgeRoute} from '../src/main/chat-provider.js';
import {initConfigPath, defaultConfig, saveConfig} from '../src/main/config.js';
import * as durable from '../src/main/durable.js';
import {initDurableStore} from '../src/main/durable.js';
import {initSessionStore, createSession, getSession, appendEvent, flushSessions} from '../src/main/session/store.js';
import {initSecretsPath} from '../src/main/secrets.js';
import {startBridge, shutdownBridge, restoreCommands} from '../src/main/bridge.js';
import {enqueueInput} from '../src/main/session/input.js';
import {sendDesktopInput} from '../src/main/session/start-input.js';
import {spawn} from '../src/main/agents.js';
import {startGoalDraft, draftTaskPlan, draftOpeningMessage, listGoalModels} from '../src/main/goal.js';
import {makeTempDir, removeTempDir} from './helpers.js';
let dir: string, port: number | null;
let startupReads: string[] = [];
beforeAll(async () => {
  dir = await makeTempDir('venice-provider-');
  initConfigPath(dir); initDurableStore(dir); initSessionStore(dir); initSecretsPath(dir);
  const config = defaultConfig(); config.goal.enabled = true; config.multiAgent.enabled = true; config.ui.autoConnect = true;
  await saveConfig(config);
  await fs.mkdir(path.join(dir,'state'),{recursive:true});
  await fs.writeFile(path.join(dir,'state','bridge-commands.json'),'synthetic retained old command data');
  configureChatProvider('venice');
  const reads = vi.spyOn(durable, 'readDurable');
  try {
    port = await startBridge();
    startupReads = reads.mock.calls.map(([name]) => name);
  } finally { reads.mockRestore(); }
  configureChatProvider('chatgpt');
});
afterEach(() => {configureChatProvider('chatgpt'); vi.restoreAllMocks();});
afterAll(async () => {await shutdownBridge(); await removeTempDir(dir);});

it('preserves the original library host and selects Venice only through the host initializer', () => {
  expect(chatProvider()).toBe('chatgpt'); expect(chatgptAutomationEnabled()).toBe(true);
  configureChatProvider('venice'); expect(chatProvider()).toBe('venice'); expect(chatgptAutomationEnabled()).toBe(false);
});

it('rejects direct send, enqueue, worker and Goal before validation, network or ledger writes', async () => {
  configureChatProvider('venice');
  const before = await fs.readdir(dir, {recursive: true});
  const savedConfig = await fs.readFile(path.join(dir,'config.json'),'utf8');
  const network = vi.spyOn(globalThis, 'fetch');
  await expect(enqueueInput({} as never)).rejects.toThrow(CHATGPT_UNAVAILABLE);
  await expect(sendDesktopInput({} as never)).rejects.toThrow(CHATGPT_UNAVAILABLE);
  expect(() => spawn({} as never)).toThrow(CHATGPT_UNAVAILABLE);
  expect(() => startGoalDraft({} as never)).toThrow(CHATGPT_UNAVAILABLE);
  await expect(draftTaskPlan('synthetic', 'api')).rejects.toThrow(CHATGPT_UNAVAILABLE);
  await expect(draftOpeningMessage('synthetic', 'goal')).rejects.toThrow(CHATGPT_UNAVAILABLE);
  await expect(listGoalModels()).rejects.toThrow(CHATGPT_UNAVAILABLE);
  expect(network).not.toHaveBeenCalled();
  expect(await fs.readdir(dir, {recursive: true})).toEqual(before);
  expect(await fs.readFile(path.join(dir,'config.json'),'utf8')).toBe(savedConfig);
});

it.each(['sessions:send','sessions:automation','sessions:goalOpening','sessions:plan','sessions:compact','chatModels:request','swarm:reset','schedules:runNow'])(
  'classifies the retired IPC %s while preserving the shared surfaces', channel => {expect(chatgptIpcChannel(channel)).toBe(true);}
);
it.each(['venice:grantAnswer','sessions:events','sessions:answerApproval','sessions:runningProcesses','sessions:stopProcess','sessions:search','settings:save','sessions:bookmark'])(
  'keeps shared IPC %s available', channel => {expect(chatgptIpcChannel(channel)).toBe(false);}
);

it('keeps auth/protocol before rejection and leaves dedicated hello, Venice tools and browser-control routes intact', async () => {
  configureChatProvider('venice');
  const base = `http://127.0.0.1:${port}`;
  const unauth = await fetch(base+'/goal/draft', {method: 'POST', body: '{}'});
  expect(unauth.status).toBe(401);
  const pair = await fetch(base+'/pair', {method: 'POST', headers: {'content-type':'application/json','x-extension-protocol':'15'}, body: JSON.stringify({reuse:true})});
  expect(pair.status).toBe(200); const {token} = await pair.json();
  const headers = {'authorization': `Bearer ${token}`, 'x-extension-protocol':'15', 'content-type':'application/json'};
  for (const route of ['/status','/goal/draft','/input/ack','/commands/redeem','/compact','/worker-archive/next']) {
    expect(chatgptBridgeRoute(route)).toBe(true);
    const response = await fetch(base+route, {method:'POST',headers,body:'{}'});
    expect(response.status).toBe(410); expect(await response.json()).toEqual({error:'chatgpt_provider_disabled'});
  }
  expect((await fetch(base+'/venice/hello')).status).toBe(200);
  for (const route of ['/venice/tools','/browser-control']) {
    expect(chatgptBridgeRoute(route)).toBe(false);
    const response=await fetch(base+route,{method:'POST',headers,body:'{}'});
    expect(response.status).not.toBe(410); // These routes still reach their own validation/owner.
  }
});

it('keeps Venice HTTP body errors explicit without bypassing authentication or the retired-provider gate', async () => {
  configureChatProvider('venice');
  const base = `http://127.0.0.1:${port}`;
  const paired = await fetch(base+'/pair', {method:'POST', headers:{'content-type':'application/json','x-extension-protocol':'15'}, body:JSON.stringify({reuse:true})});
  expect(paired.status).toBe(200);
  const {token} = await paired.json();
  const headers = {'authorization':`Bearer ${token}`, 'x-extension-protocol':'15', 'content-type':'application/json'};
  for (const route of ['/venice/grant/request','/venice/run/event']) {
    const unauth = await fetch(base+route, {method:'POST', body:'{bad json'});
    expect(unauth.status).toBe(401);
    const broken = await fetch(base+route, {method:'POST', headers, body:'{bad json'});
    expect(broken.status).toBe(400); expect(await broken.json()).toEqual({error:'bad_request'});
    for (const body of ['null','{}']) {
      const empty = await fetch(base+route, {method:'POST', headers, body});
      expect(empty.status).toBe(400); expect(await empty.json()).toEqual({error:'invalid_venice_sender'});
    }
    const large = await fetch(base+route, {method:'POST', headers, body:JSON.stringify({a:'x'.repeat(3*1024*1024)})});
    expect(large.status).toBe(413); expect(await large.json()).toEqual({error:'body_too_large'});
  }
  const retired = await fetch(base+'/commands/redeem', {method:'POST', headers, body:'{bad json'});
  expect(retired.status).toBe(410); expect(await retired.json()).toEqual({error:'chatgpt_provider_disabled'});
});

it('continues to write and read canonical Venice history without rewriting provider settings', async () => {
  configureChatProvider('venice');
  const session = await createSession({title:'Venice synthetic history'});
  const text='synthetic note';
  await appendEvent(session.id,{time:1,source:'app',kind:'note',message:{text,chars:text.length,truncated:false},
    venice:{runId:'11111111-1111-4111-8111-111111111111',phase:'started'}});
  await flushSessions();
  expect((await getSession(session.id))?.veniceRuns).toEqual(['11111111-1111-4111-8111-111111111111']);
  const config=JSON.parse(await fs.readFile(path.join(dir,'config.json'),'utf8'));
  expect(config.goal.enabled).toBe(true); expect(config.multiAgent.enabled).toBe(true); expect(config.ui.autoConnect).toBe(true);
});

it('wires the real entry point and every active recovery startup beneath the main provider condition', async () => {
  const source=readFileSync('src/main/index.ts','utf8');
  expect(source.indexOf("configureChatProvider('venice')")).toBeLessThan(source.indexOf('void app.whenReady()'));
  const js=transformSync(source,{loader:'ts',format:'esm',legalComments:'none',treeShaking:false}).code;
  const blocks: Array<{start:number;end:number;text:string}>=[];
  for(const match of js.matchAll(/if \(chatgptAutomationEnabled\(\)\) \{/g)) {
    const start=match.index!, body=start+match[0].length; let depth=1, quote='', escaped=false, at=body;
    for(;at<js.length&&depth;at++) {
      const ch=js[at]!;
      if(quote){if(escaped)escaped=false;else if(ch==='\\')escaped=true;else if(ch===quote)quote='';continue;}
      if(ch==='"'||ch==="'"||ch==='`'){quote=ch;continue;}
      if(ch==='{')depth++;else if(ch==='}')depth--;
    }
    expect(depth).toBe(0); blocks.push({start,end:at,text:js.slice(start,at)});
  }
  const owners=['restoreGoalObjectives','restoreGoalSwitches','restoreGoalOutcomes','restoreGoalReplies',
    'restoreSwarm','restoreContinuations','restoreManagedWorktrees','reconcileAgentRequestOwners','checkSchedules'];
  for(const name of owners) {
    const matches=[...js.matchAll(new RegExp('\\b'+name+'\\(', 'g'))];
    expect(matches.length,name).toBeGreaterThan(0);
    for(const match of matches) expect(blocks.some(block=>match.index!>=block.start&&match.index!<block.end),name).toBe(true);
  }
  // Execute the shipped guarded startup statements, not a second policy implementation.
  for(const block of blocks) await vm.runInNewContext('(async()=>{'+block.text+'})()', {chatgptAutomationEnabled:()=>false});
  expect(source).toContain('startAgentRuntimeGc()'); expect(source).toContain('createVeniceNotifications(');
});

it('starts the shared listener without reading or rewriting old ChatGPT commands', async () => {
  expect(port).not.toBeNull();
  expect(startupReads).not.toContain('bridge-commands');
  // Positive control: the same real legacy owner reaches the instrumented reader.
  const reads = vi.spyOn(durable, 'readDurable');
  await restoreCommands();
  expect(reads).toHaveBeenCalledWith('bridge-commands');
  expect(await fs.readFile(path.join(dir,'state','bridge-commands.json'),'utf8')).toBe('synthetic retained old command data');
});
