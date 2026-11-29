import {EventEmitter} from 'node:events';
import {expect,it,vi} from 'vitest';
const native=vi.hoisted(()=>({windows:[] as any[]}));
vi.mock('electron',()=>({BaseWindow:class{},WebContentsView:class{},nativeTheme:{shouldUseDarkColors:false},
  app:{},nativeImage:{},session:{},shell:{openExternal:vi.fn()},
  BrowserWindow:class extends EventEmitter{
    webContents=Object.assign(new EventEmitter(),{setWindowOpenHandler:vi.fn()});
    loadURL=vi.fn(async()=>{});destroy=vi.fn();isDestroyed=()=>false;show=vi.fn();
    constructor(){super();native.windows.push(this);}
  }
}));
import {CosBrowser} from '../src/main/cos-browser/host.js';
function fixture(relative:unknown){
  native.windows.length=0;
  const browser=new CosBrowser({preloadDir:'unused',rendererUrl:()=>null,rendererDir:'unused'}) as any;
  browser.extensionId='synthetic-extension';
  browser.ses={extensions:{getExtension:()=>({manifest:{action:{default_popup:relative}}})}};
  const frame={base:{getContentBounds:()=>({x:0,y:0,width:900,height:700})}};
  return {browser,frame};
}
it('opens the action page named by the loaded manifest, not a retired popup filename',async()=>{
  const {browser,frame}=fixture('panels/venice-popup.html');browser.openExtensionPopup(frame);
  expect(native.windows).toHaveLength(1);
  expect(native.windows[0].loadURL).toHaveBeenCalledExactlyOnceWith('chrome-extension://synthetic-extension/panels/venice-popup.html');
});
it.each([undefined,'','https://example.invalid/popup.html','chrome-extension://another-extension/popup.html'])(
  'does not open an absent or non-owned extension action %s',relative=>{
    const {browser,frame}=fixture(relative);browser.openExtensionPopup(frame);expect(native.windows).toHaveLength(0);
  }
);
