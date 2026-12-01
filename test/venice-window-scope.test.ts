import { randomUUID } from 'node:crypto';
import { beforeAll, afterAll, afterEach, expect, it, vi } from 'vitest';
const savedEnvironment = vi.hoisted(() => {
  const before = process.env.COS_VENICE_SCREEN_WINDOW;
  process.env.COS_VENICE_SCREEN_WINDOW = JSON.stringify({title:'Synthetic pinned window'});
  return before;
});
vi.mock('electron', () => ({safeStorage:{isAsyncEncryptionAvailable:async()=>true,getSelectedStorageBackend:()=> 'unknown',encryptStringAsync:async(v:string)=>Buffer.from(v),decryptStringAsync:async(v:Buffer)=>({result:v.toString(),shouldReEncrypt:false})},shell:{},clipboard:{}}));
import { veniceToolGateway as gateway, parseVeniceScreenConstraint, veniceGrantRequestSchema } from '../src/main/venice-tool-gateway.js';
import { scopedVeniceObserveArgs } from '../src/main/mcp/kernel.js';
import { scopedWindowObservationAllowed } from '../src/main/mcp/tools-desktop-macos.js';
import { defaultConfig,initConfigPath,saveConfig } from '../src/main/config.js';
import { initDurableStore } from '../src/main/durable.js';
import { initSessionStore,createSession } from '../src/main/session/store.js';
import { initSecretsPath } from '../src/main/secrets.js';
import * as computer from '../src/main/computer/index.js';
import { makeTempDir,removeTempDir } from './helpers.js';
const target={id:42,title:'Synthetic pinned window',process:'Synthetic fixture'};
const window={...target,x:0,y:0,width:640,height:420,state:'open' as const};
const shot:computer.Screenshot={data:'synthetic',frameId:1,width:640,height:420,region:{x:0,y:0,width:640,height:420},scale:1,focused:false,captureMode:'window',windowId:42};
const sender={browserId:'a'.repeat(32),tabId:7,documentId:'synthetic-pinned-document'};
let base:string,sessionId:string;
beforeAll(async()=>{base=await makeTempDir('venice-window-');initConfigPath(base);initSessionStore(base);initDurableStore(base);initSecretsPath(base);await saveConfig({...defaultConfig(),capabilities:{...defaultConfig().capabilities,screen:true},roots:[{name:'synthetic',path:base}]});sessionId=(await createSession({title:'Synthetic window scope'})).id;});
afterEach(()=>vi.restoreAllMocks());
afterAll(async()=>{await gateway.stop();if(savedEnvironment===undefined)delete process.env.COS_VENICE_SCREEN_WINDOW;else process.env.COS_VENICE_SCREEN_WINDOW=savedEnvironment;await removeTempDir(base);});
it('parses only a host title constraint and never turns malformed configuration into broad access',()=>{
  expect(parseVeniceScreenConstraint(undefined)).toBeUndefined();
  expect(parseVeniceScreenConstraint(JSON.stringify({title:target.title}))).toEqual({title:target.title});
  for(const raw of ['', '{}', '{"title":""}', '{"title":"x","window":42}', 'null'])expect(()=>parseVeniceScreenConstraint(raw)).toThrow('VENICE_INVALID_SCREEN_CONSTRAINT');
  expect(()=>veniceGrantRequestSchema.parse({requestId:randomUUID(),tools:['core/read'],instructionSummary:'synthetic',screenConstraint:{title:target.title}})).toThrow();
});
it('accepts the exact id or exact title alias without native substring selection',()=>{
  expect(scopedVeniceObserveArgs({what:'window',window:42,screenshot:true},target,'darwin')).toEqual({what:'window',window:42,screenshot:true});
  expect(scopedVeniceObserveArgs({what:'window',wait_for:target.title,timeout_ms:1000,max_width:640},target,'darwin')).toEqual({what:'window',window:42,max_width:640});
  expect(scopedVeniceObserveArgs({what:'ui',window:42},target,'darwin')).toEqual({what:'ui',window:42});
});
it('refuses active, global listings, alternate windows and wait aliases before capture',()=>{
  for(const args of [{what:'ui',window:42,match:'button'},{},{what:'active'},{what:'windows'},{what:'ui'},{what:'window',window:43},{what:'window',window:'42'},{what:'window',wait_for:'Synthetic'},{what:'window',window:42,wait_for:target.title}])expect(()=>scopedVeniceObserveArgs(args,target,'darwin')).toThrow('DESKTOP_WINDOW_NOT_GRANTED');
  for(const platform of ['win32','linux'] as const)expect(()=>scopedVeniceObserveArgs({what:'window',window:42},target,platform)).toThrow('DESKTOP_WINDOW_SCOPE_UNSUPPORTED');
});
it('keeps original read grants usable under the optional screen constraint',async()=>{
  const windows=vi.spyOn(computer,'listWindows');const g=await gateway.grant(sessionId,[base],sender);
  expect(g.screen).toBeUndefined();expect(g.screenWindow).toBeUndefined();expect(windows).not.toHaveBeenCalled();
});
it('binds a unique native window and refuses foreign tool args, or fails closed on unsupported hosts',async()=>{
  const windows=vi.spyOn(computer,'listWindows').mockResolvedValue({windows:[window],screen:{x:0,y:0,width:1000,height:800}});
  const native=vi.spyOn(computer,'getWindowState');
  if(process.platform!=='darwin'){await expect(gateway.grant(sessionId,[base],sender,false,false,false,true)).rejects.toThrow('DESKTOP_WINDOW_SCOPE_UNSUPPORTED');expect(windows).not.toHaveBeenCalled();return;}
  const g=await gateway.grant(sessionId,[base],sender,false,false,false,true);expect(g.screenWindow).toEqual(target);expect(g.write).toBeUndefined();expect(g.shell).toBeUndefined();
  for(const args of [{what:'windows'},{what:'window',window:43},{what:'active'}])expect((await gateway.call({runId:g.runId,callId:randomUUID(),surface:'desktop',tool:'observe',args},sender)).error).toBe('DESKTOP_WINDOW_NOT_GRANTED');
  expect(native).not.toHaveBeenCalled();gateway.revoke(g.runId);
});
it('requires one exact title match, not a missing or ambiguous window',async()=>{
  for(const rows of [[],[window,{...window,id:43}]]){
    vi.spyOn(computer,'listWindows').mockResolvedValue({windows:rows,screen:{x:0,y:0,width:1000,height:800}});
    await expect(gateway.grant(sessionId,[base],sender,false,false,false,true)).rejects.toThrow(process.platform==='darwin'?'DESKTOP_WINDOW_UNAVAILABLE':'DESKTOP_WINDOW_SCOPE_UNSUPPORTED');vi.restoreAllMocks();
  }
});
it('withholds wrong identity, missing images and visible-screen fallback pixels',()=>{
  expect(scopedWindowObservationAllowed({window,screenshot:shot},target,true)).toBe(true);
  expect(scopedWindowObservationAllowed({window,screenshot:null},target,false)).toBe(true);
  expect(scopedWindowObservationAllowed({window,screenshot:null},target,true)).toBe(false);
  for(const changed of [{...window,id:43},{...window,title:'Another window'},{...window,process:'Another program'}])expect(scopedWindowObservationAllowed({window:changed,screenshot:shot},target,true)).toBe(false);
  for(const changed of [{...shot,captureMode:'screen_fallback' as const},{...shot,captureMode:'screen' as const},{...shot,windowId:43}])expect(scopedWindowObservationAllowed({window,screenshot:changed},target,true)).toBe(false);
});
