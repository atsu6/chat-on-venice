import {afterAll,beforeAll,expect,it,vi} from 'vitest';
import {CHATGPT_UNAVAILABLE} from '../src/shared/chat-provider.js';
const h=vi.hoisted(()=>({handlers:new Map<string,(event:any,payload:any)=>Promise<any>>()}));
vi.mock('electron',()=>({
  ipcMain:{handle:(channel:string,fn:any)=>h.handlers.set(channel,fn),removeHandler:(channel:string)=>h.handlers.delete(channel)},
  BrowserWindow:class{},clipboard:{},dialog:{},shell:{},nativeTheme:{themeSource:'system'},
  app:{on:vi.fn(),once:vi.fn(),getPath:()=>'',getLocale:()=> 'en-US',getVersion:()=> '2.1.55',getAppPath:()=>process.cwd(),isPackaged:false},
  safeStorage:{isAsyncEncryptionAvailable:async()=>true,getSelectedStorageBackend:()=> 'unknown',
    encryptStringAsync:async(v:string)=>Buffer.from(v),decryptStringAsync:async(v:Buffer)=>({result:v.toString(),shouldReEncrypt:false})}
}));
import {configureChatProvider} from '../src/main/chat-provider.js';
import {getConfig,initConfigPath} from '../src/main/config.js';
import {initDurableStore,flushDurable} from '../src/main/durable.js';
import {initSecretsPath} from '../src/main/secrets.js';
import {initSessionStore,createSession,appendEvent,flushSessions,resetSessionStoreForTests} from '../src/main/session/store.js';
import {shutdownBridge} from '../src/main/bridge.js';
import {registerIpc} from '../src/main/ipc.js';
import {makeTempDir,removeTempDir} from './helpers.js';
let dir:string,sessionId:string;
beforeAll(async()=>{
  dir=await makeTempDir('venice-provider-ipc-');
  initConfigPath(dir);initDurableStore(dir);initSecretsPath(dir);initSessionStore(dir);
  const session=await createSession({title:'Recorded Venice task'});sessionId=session.id;
  await appendEvent(sessionId,{time:1,source:'app',kind:'note',message:{text:'synthetic history',chars:17,truncated:false}});
  await flushSessions();configureChatProvider('venice');registerIpc(()=>null,()=>{});
});
afterAll(async()=>{await shutdownBridge();configureChatProvider('chatgpt');await flushDurable();resetSessionStoreForTests();await removeTempDir(dir);});
it.each(['sessions:send','sessions:plan','sessions:automation','sessions:goalOpening','swarm:reset','chatgpt:open','schedules:runNow','projects:chatgpt-create'])(
  'the real registered IPC %s rejects before payload parsing or effects',async channel=>{
    expect(await h.handlers.get(channel)!({},{})).toEqual({ok:false,error:CHATGPT_UNAVAILABLE});
  }
);
it('serves history and an empty legacy outbox while preserving the real Venice renderer guard',async()=>{
  const events=await h.handlers.get('sessions:events')!({},{id:sessionId});
  expect(events.ok).toBe(true);expect(events.data.events).toEqual(expect.arrayContaining([expect.objectContaining({kind:'note',message:expect.objectContaining({text:'synthetic history'})})]));
  expect(await h.handlers.get('sessions:outbox')!({},{})).toEqual({ok:true,data:[]});
  expect(await h.handlers.get('venice:grantPending')!({},{})).toEqual({ok:false,error:'venice_invalid_renderer'});
});

it('saves common settings without a worker persistence sink or disconnecting the Venice gateway',async()=>{
  const before=getConfig();
  const reply=await h.handlers.get('settings:save')!({}, {base:before,patch:{...before,ui:{...before.ui,theme:'dark'}}});
  expect(reply.ok).toBe(true);
  expect(reply.data.chatProvider).toBe('venice');expect(reply.data.config.ui.theme).toBe('dark');
  expect(reply.data.bridge.running).toBe(true);
});
