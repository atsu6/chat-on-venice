// Current production renderer in real Electron; only the backend is synthetic.
// No provider requests, installed-app state or user's browser are touched.
const {app, BrowserWindow} = require('electron');
const {withoutScripts} = require('./ui-check-page.cjs');
const {resizeWindow} = require('./ui-check-window.cjs');
const {fixtureConfigSource, BENIGN_RENDERER_ERRORS} = require('./fixtures/app-defaults.cjs');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'outputs/venice-workspace');
fs.mkdirSync(output, {recursive:true});
app.setPath('userData', path.join(output, 'runtime'));
app.whenReady().then(async () => {
  let win, server;
  try {
    const {createServer} = await import('vite');
    const fixture = `
      localStorage.clear(); window.fixtureErrors=[]; window.fixtureCalls=[]; window.fixtureKeys=[];
      window.addEventListener('error',e=>{if(!${JSON.stringify(BENIGN_RENDERER_ERRORS)}.includes(e.message))window.fixtureErrors.push(e.message)});
      window.addEventListener('unhandledrejection',e=>window.fixtureErrors.push(String(e.reason)));
      ${fixtureConfigSource()}
      const config=fixtureConfig({ui:{chatPersonality:'Synthetic Core personality',chatWritingStyle:'',autoConnect:true,theme:'dark',followUp:'queue',enterSends:false,playfulContinue:true,mentionCore:false,mentionPlugins:true,tourDone:true,backgroundChats:false,backgroundPlacement:'group',browserOnly:true,autoRefreshPlugins:false,autoRefreshPluginsAsked:false},sessions:{checkWebChatTitles:true,advisoryTokens:12345,limitTokens:77777},compaction:{auto:false,autoTokens:45678,handoffLength:'short'},goal:{enabled:true},multiAgent:{enabled:true}});
      const state={chatProvider:'venice',displayName:'Chat On Venice (dev)',config,hasApiKey:false,hasGoalKey:false,resolvedBinary:null,bundledTunnelVersion:null,
        status:{state:'disconnected',detail:'',publicUrl:null,localUrl:null,handshakeAt:null,lastRequestAt:null,lastToolCallAt:null,health:null,surfaces:[]},
        bridge:{running:true,port:8766,paired:true,present:true,lastSeenAt:Date.now(),extensionVersion:'2.1.55'},
        update:{current:'2.1.55',latest:null,stage:'idle',error:null,checkedAt:null}};
      const rows=[{id:'recorded-history',title:'Synthetic retained history',conversationId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        chatIds:[],startedAt:1,updatedAt:10,endedAt:2,events:2,userMessages:1,toolCalls:0,lastToolCallAt:null,
        processExitNonzero:0,toolRejected:0,toolInternalErrors:0,errors:0,estimatedTokens:0,contextTokens:0,
        lastHandoffId:null,lastHandoffAt:null,lastTurnOutcome:'completed',activeTurnId:null,agents:[],origin:{kind:'desktop'}}];
      const ok=data=>Promise.resolve({ok:true,data});
      const handlers=new Map();
      let localAccess=[], rejectRevoke=false;
      window.api=new Proxy({getState:()=>ok(state),getLog:()=>ok([]),getZoom:()=>ok(1),listProjects:()=>ok([]),veniceActiveRuns:()=>ok(localAccess),
        veniceRevokeRun:runId=>{window.fixtureCalls.push({method:'veniceRevokeRun',args:[runId]});if(rejectRevoke){rejectRevoke=false;return Promise.resolve({ok:false,error:'synthetic shutdown unconfirmed'})}localAccess=localAccess.filter(row=>row.runId!==runId);handlers.get('onVeniceRunsChanged')?.();return ok({revoked:true})},
        petsList:()=>ok({pets:[]}),petsOverlayState:()=>ok({visible:false,ready:true,activeCount:0,activityCount:0}),
        listSessions:()=>ok({sessions:rows,total:1,nextCursor:null,activeId:null,pressure:[],blocked:[]}),
        getSession:()=>ok({events:[
          {seq:1,time:1,source:'extension',kind:'user_message',messageId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',message:{text:'Synthetic old question',chars:22,truncated:false}},
          {seq:2,time:2,source:'extension',kind:'assistant_message',messageId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',final:true,state:'final',message:{text:'Synthetic retained answer',chars:25,truncated:false}}
        ],total:2,nextFrom:3}),
        getSwarm:()=>ok({enabled:false,running:false,agents:[]}),getChatModels:()=>ok({state:'unknown',models:[]}),
        listInputs:()=>ok([]),getSessionPlan:()=>ok(null),browserPreferences:()=>ok({overwrite:true,durations:false}),
        saveSettings:patch=>{window.fixtureCalls.push({method:'saveSettings',args:[patch]});state.config={...state.config,...patch};return ok(state)},
        openLink:(...args)=>{window.fixtureCalls.push({method:'openLink',args});return ok(true)},
        getImageStorage:()=>ok({usedBytes:268435456,limitBytes:2147483648}),
        setGoalKey:value=>{window.fixtureKeys.push({kind:'openrouter',value});state.hasGoalKey=!!value;return ok(state)},
        setCustomProviderKey:value=>{window.fixtureKeys.push({kind:'custom',value});state.hasCustomProviderKey=!!value;return ok(state)},
        listWorktreeCleanupOffers:()=>{window.fixtureCalls.push({method:'listWorktreeCleanupOffers',args:[]});return ok([{runId:'f0ebc42e-c880-4701-971e-b1797e568883',agentId:'worker-2',label:'Synthetic retained checkout',reason:'completed',workspace:'/synthetic/retained/worker-2',dirty:false,ignoredFiles:false,uniqueCommits:false,changeCount:0}])},
        extensionPath:()=>ok('/synthetic/extension'),
        openSetupBrowser:(...args)=>{window.fixtureCalls.push({method:'openSetupBrowser',args});return ok(true)},
        skillLibrary:()=>ok({skills:[],roots:[],errors:[],includeInstructions:true}),listSkills:()=>ok([])
      },{get:(target,key)=>key in target?target[key]:String(key).startsWith('on')?fn=>{handlers.set(key,fn);return()=>handlers.delete(key)}:
        (...args)=>{window.fixtureCalls.push({method:key,args});return ok(null)}});
      await import('/main.ts');
      const {setLanguage}=await import('/i18n.ts');
      window.fixture={setLanguage,push:()=>handlers.get('onStateChanged')?.(state),bridge:value=>{state.bridge={...state.bridge,...value};handlers.get('onStateChanged')?.(state)},access:rows=>{localAccess=rows;handlers.get('onVeniceRunsChanged')?.();handlers.get('onVeniceOpenSession')?.('recorded-history')},rejectRevoke:()=>{rejectRevoke=true},theme:theme=>{state.config.ui.theme=theme;handlers.get('onStateChanged')?.(state)}};
      window.fixture.incompleteGit=async()=>{
        const {createFilePanel}=await import('/file-panel.ts');
        const {t}=await import('/i18n.ts');
        const host=document.createElement('div');host.id='incompleteGitCheck';
        host.style.cssText='position:fixed;inset:20px;z-index:10000;background:var(--bg);display:flex';
        document.body.append(host);
        window.api.getProjectGitSnapshot=projectId=>ok({projectId,state:'ready',changes:[],truncated:true,revision:'omitted-name',currentBranch:'main',branches:[],branchesTruncated:false,checkpoints:[]});
        const panel=createFilePanel({host,mount:host,reviewOnly:true});
        panel.update({id:'synthetic-omitted',name:'Synthetic incomplete Git changes',path:'/synthetic',createdAt:1});
        await panel.show();
        const pane=host.querySelector('.review-panel');pane.style.cssText='position:static;width:100%;max-width:none;height:100%';
        return {expected:t('More changes exist than can be shown at once.'),clean:t('Working tree is clean')};
      };

      window.fixtureReady=true;
    `;
    server=await createServer({configFile:false,root:path.join(root,'src/renderer'),server:{host:'127.0.0.1',port:0},plugins:[{
      name:'venice-workspace-fixture',configureServer(vite){vite.middlewares.use('/fixture.html',async(_req,res)=>{
        const source=withoutScripts(fs.readFileSync(path.join(root,'src/renderer/index.html'),'utf8')).replace('</body>','<script type="module">'+fixture+'</script></body>');
        res.setHeader('Content-Type','text/html');res.end(await vite.transformIndexHtml('/fixture.html',source));
      })}
    }]});
    await server.listen();
    win=new BrowserWindow({show:false,width:1280,height:900,webPreferences:{sandbox:true,contextIsolation:true,backgroundThrottling:false}});
    const js=code=>win.webContents.executeJavaScript(code);
    const until=async expression=>{const deadline=Date.now()+12000;while(Date.now()<deadline){if(await js(expression))return;await new Promise(r=>setTimeout(r,30))}throw new Error('Timed out: '+expression+' '+JSON.stringify(await js('window.fixtureErrors')))};
    const capture=async name=>{await js('document.getAnimations().forEach(a=>{if(a.effect.getTiming().iterations!==Infinity)a.finish()})');await win.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true});await new Promise(r=>setTimeout(r,150));fs.writeFileSync(path.join(output,name+'.png'),(await win.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG())};
    await win.loadURL(server.resolvedUrls.local[0]+'fixture.html');
    await until('window.fixtureReady && document.documentElement.dataset.chatProvider === "venice" && document.querySelector(".sess[data-id]")');
    await js(`document.querySelector('.sess[data-id="recorded-history"]').click()`);
    await until('document.getElementById("timeline").innerText.includes("Synthetic retained answer") && document.getElementById("chatTitle").textContent === "Synthetic retained history"');
    const visible = selector => js(`(()=>{const n=document.querySelector(${JSON.stringify(selector)});return !!n&&n.getBoundingClientRect().width>0&&n.getBoundingClientRect().height>0&&getComputedStyle(n).visibility!=='hidden'})()`);
    for(const selector of ['#composer','#newChat','#sidebarScheduled','#sidebarConnection','[data-tab="agents-goal"]','[data-tab="agents-workers"]','.answer-branch','.question-edit']) assert.equal(await visible(selector),false,selector);
    assert.ok(await visible('#openVenice'));
    assert.ok(await visible('#timeline'));
    assert.equal(await js('document.getElementById("openVenice").textContent'),'Open Venice');
    await js('document.getElementById("openVenice").click()');
    assert.deepEqual(await js('window.fixtureCalls.filter(c=>c.method==="openLink")'),[{method:'openLink',args:['https://venice.ai/chat/agent',{external:true}]}]);
    await capture('history-en-dark');
    const checkInstallation=async (locale)=>{
      assert.ok(await visible('#veniceInstallExtension'));
      assert.ok(await js(`(()=>{const r=document.getElementById('veniceInstallExtension').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight})()`));
      await js(`document.getElementById('veniceInstallExtension').click()`);
      await until(`document.getElementById('extensionInstallDialog').open`);
      assert.ok(await visible('#extensionInstallDialog #openExtensionSettings'));
      assert.ok(await visible('#extensionInstallDialog #bridgeFolder'));
      assert.equal(await js(`document.getElementById('bridgeFolder').disabled`),false);
      await js(`document.getElementById('bridgeFolder').click()`);
      await until(`window.fixtureCalls.some(c=>c.method==='openExtensionFolder')`);
      assert.equal(await js(`document.querySelectorAll('#bridgeFolder').length`),1);
      assert.equal(await js(`document.querySelector('#browserLocationStage, #chatBrowser, #openChatGptBrowser, #pluginsOpenChatGPT') === null`),true);
      await js(`document.querySelector('[data-external-browser=edge]').click();document.getElementById('openExtensionSettings').click()`);
      await until(`window.fixtureCalls.some(c=>c.method==='openSetupBrowser')`);
      assert.deepEqual(await js(`window.fixtureCalls.filter(c=>c.method==='openSetupBrowser').at(-1).args`),['edge','extensions']);
      await js(`document.querySelector('[data-external-browser=chrome]').click()`);
      await until(`[...document.querySelectorAll('.ext-picture img')].every(i=>i.complete&&i.naturalWidth>0)`);
      await capture('installation-'+locale);
      const bounds=await js(`(()=>{const d=document.getElementById('extensionInstallDialog'),t=document.getElementById('browserExtensionTitle').getBoundingClientRect(),p=document.querySelector('.browser-picker').getBoundingClientRect();return{overflow:d.scrollWidth>d.clientWidth,separated:t.bottom<=p.top}})()`);
      assert.deepEqual(bounds,{overflow:false,separated:true});
      await js(`document.getElementById('extensionInstallClose').click()`);
      assert.equal(await js(`document.getElementById('extensionInstallDialog').open`),false);
    };
    await checkInstallation('en-desktop');
    await js(`document.getElementById('workspaceSettings').click()`);
    await until(`document.querySelector('[data-tab="agents-tools"]')?.getBoundingClientRect().height>0`);
    assert.ok(await visible('[data-tab="agents-tools"]'));
    assert.equal(await visible('#homeMaEnabled'),false);
    await js(`document.querySelector('[data-tab="agents-tools"]').click()`);
    await until(`document.querySelector('[data-agents-page="tools"]')?.getBoundingClientRect().height>0`);
    assert.equal(await visible('[data-agents-page="goal"]'),false);
    for(const id of ['chatPersonality','chatWritingStyle']) for(const suffix of ['','Edit','Panel','State','Reset'])
      assert.equal(await js(`document.getElementById('${id+suffix}')===null`),true,id+suffix);
    assert.equal(await js(`document.querySelector('[data-chatgpt-instructions]')===null`),true);
    await capture('access-en-dark');
    const checkSharedManagement=async locale=>{
      for (const id of ['createPlan','taskPlanPreview']) assert.equal(await js(`document.getElementById('${id}')===null`),true,id);
      await js(`document.querySelector('[data-tab="agents-tools"]').click()`);
      await until(`document.querySelector('.automation-content').dataset.agentsCurrent==='tools'`);
      for(const selector of ['[data-tab="agents-goal"]','[data-tab="agents-models"]','[data-tab="agents-workers"]','#goalPrompt','#goalProvider','#goalPick','#maWorkers','#swarmReset','#composerSettings','#sessionObjective','#goalLifecycle','#activeGoalRow','#generateFinishGoal'])assert.equal(await js(`document.querySelector(${JSON.stringify(selector)})===null`),true,selector);
      for(const id of ['goalKey','goalKeyRemove','goalCustomKey','goalCustomKeyRemove'])assert.ok(await visible('#'+id),id);
      await js(`document.getElementById('goalKeyField').scrollIntoView({block:'center'})`);
      if(locale==='en-desktop') {
        const before=await js(`window.fixtureCalls.filter(c=>c.method==='saveSettings').length`);
        await js(`const key=document.getElementById('goalKey');key.value='synthetic-native-key';key.dispatchEvent(new Event('blur'))`);
        await until(`window.fixtureKeys.length===1 && document.getElementById('goalKey').value===''`);
        assert.deepEqual(await js('window.fixtureKeys'),[{kind:'openrouter',value:'synthetic-native-key'}]);
        assert.equal(await js(`window.fixtureCalls.filter(c=>c.method==='saveSettings').length`),before);
      }
      assert.equal(await js(`document.getElementById('goalKey').placeholder`),await js(`import('/i18n.ts').then(({t})=>t('•••••••• stored'))`));
      await capture('stored-keys-'+locale);
      assert.equal(await js(`window.fixtureCalls.filter(c=>c.method==='listWorktreeCleanupOffers').length`),locale==='en-desktop'?0:1);
      await js(`document.getElementById('worktreeCleanupReview').scrollIntoView({block:'center'});document.getElementById('worktreeCleanupReview').click()`);
      await until(`document.querySelector('#worktreeCleanupList .worktree-checkout-row')?.textContent.includes('Synthetic retained checkout')`);
      assert.ok(await visible('#worktreeCleanupList [data-worktree-remove]'));
      assert.equal(await js(`document.getElementById('worktreeCleanupList').scrollWidth<=document.getElementById('worktreeCleanupList').clientWidth+1`),true);
      await capture('retained-checkouts-'+locale);
    };
    await checkSharedManagement('en-desktop');
    const checkConnection=async locale=>{
      assert.ok(await visible('[data-tab="agents-browser"]'));
      await js(`document.querySelector('[data-tab="agents-browser"]').click()`);
      await until(`document.querySelector('.automation-content').dataset.agentsCurrent==='browser'`);
      for(const id of ['bridgeUnpair','browserBridgePort','recordingStorageLimit','settingsFreeImageStorage'])assert.ok(await visible('#'+id),id);
      for(const id of ['backgroundChats','backgroundPlacement','browserOnly','autoRefreshPlugins','browserOverwrite','browserDurations','checkWebChatTitles','autoCompact','autoCompactTokens','handoffLength','pluginRefreshOffer','pluginRefreshReminder','pluginRefreshRecovery'])assert.equal(await js(`document.getElementById('${id}')===null`),true,id);
      await capture('connection-'+locale);
      await js(`document.getElementById('settingsFreeImageStorage').click()`);
      await until(`document.querySelector('.image-storage-dialog')?.open&&document.querySelector('.image-storage-global-status').textContent.includes('0.25')`);
      await capture('recording-storage-'+locale);
      await js(`document.querySelector('.image-storage-close').click()`);
      await until(`!document.querySelector('.image-storage-dialog')`);
      assert.deepEqual(await js(`window.fixtureCalls.filter(c=>c.method==='clearImageStorage')`),[]);
    };
    await checkConnection('en-desktop');
    await js(`document.querySelector('[data-tab="general"]').click()`);
    await until(`document.querySelector('[data-panel="general"]').classList.contains('is-active')`);
    for (const id of ['followUp','enterSends','playfulContinue','mentionCore','mentionPlugins','takeTour','tourOffer','tourCard','tourRing']) {
      assert.equal(await js(`document.getElementById('${id}') === null`),true,id);
    }
    for (const id of ['followOutput','showMessageTimes','turnNotifications','soundCues','keepAwake']) assert.ok(await visible('#'+id),id);
    await capture('general-en-dark');
    await js(`document.getElementById('showMessageTimes').click()`);
    await until(`window.fixtureCalls.filter(c=>c.method==='saveSettings').length===1 && document.documentElement.classList.contains('show-message-times')`);
    const saved=await js(`window.fixtureCalls.find(c=>c.method==='saveSettings').args[0].ui`);
    assert.equal(saved.showMessageTimes,true);
    for (const [key,value] of Object.entries({chatPersonality:'Synthetic Core personality',chatWritingStyle:'',followUp:'queue',enterSends:false,playfulContinue:true,mentionCore:false,mentionPlugins:true,tourDone:true,backgroundChats:false,backgroundPlacement:'group',browserOnly:true,autoRefreshPlugins:false,autoRefreshPluginsAsked:false})) assert.equal(saved[key],value,key);
    await js(`document.getElementById('backToChat').click();window.fixture.setLanguage('ja')`);
    await until('document.getElementById("openVenice").textContent === "Veniceを開く"');
    await resizeWindow(win,800,900);await capture('history-ja-narrow');await checkInstallation('ja-narrow');
    assert.ok(await visible('#openVenice'));
    assert.ok(await js(`(()=>{const n=document.getElementById('openVenice').getBoundingClientRect();return n.left>=0&&n.right<=innerWidth&&n.bottom<=innerHeight})()`));
    await js(`document.getElementById('workspaceSettings').click();document.querySelector('[data-tab="general"]').click()`);
    await until(`document.querySelector('[data-panel="general"]').classList.contains('is-active') && document.getElementById('followOutput').closest('.setting').textContent.includes('ローカルのタイムライン')`);
    await capture('general-ja-narrow');
    await checkConnection('ja-narrow');
    await checkSharedManagement('ja-narrow');
    await js(`document.getElementById('backToChat').click()`);
    assert.ok(await visible('#sidebarPlugins'));
    await js(`document.getElementById('sidebarPlugins').click()`);
    await until(`document.querySelector('[data-panel="plugins"]').classList.contains('is-active')`);
    assert.ok(await visible('#pluginsSetupLink'));
    assert.equal(await js(`document.querySelector('[data-panel="plugins"]').innerText.includes('ChatGPT')`),false);
    await capture('plugins-ja-narrow');
    await js(`document.getElementById('pluginsSetupLink').click()`);
    await until(`document.getElementById('pluginDialog')?.open`);
    assert.equal(await js(`document.getElementById('pluginDialog').innerText.includes('ChatGPT')`),false);
    assert.ok(await visible('#pluginDialog input'));
    await capture('plugin-connection-ja-narrow');
    await js(`document.querySelector('#pluginDialog .plugin-dialog-head button').click()`);
    await until(`!document.getElementById('pluginDialog')`);
    const savedSettings=await js(`window.fixtureCalls.find(c=>c.method==='saveSettings').args[0]`);
    assert.deepEqual([savedSettings.sessions.advisoryTokens,savedSettings.sessions.limitTokens,savedSettings.sessions.checkWebChatTitles],[12345,77777,true]);
    assert.deepEqual([savedSettings.compaction.auto,savedSettings.compaction.autoTokens,savedSettings.compaction.handoffLength],[false,45678,'short']);
    const calls=await js('window.fixtureCalls');
    const forbidden=['draftGoalOpening','generateFinishGoal','setSessionObjective','setSessionAutomation','setInputAutomation','cancelTaskRequest','sendInput','draftTaskPlan','planTask','goalOpening','requestChatModels','resetSwarm','runScheduleNow','chatgptProjectChoices','markTourDone','openChatGpt','signOutChatGpt','showCosBrowser','browserPreferences','resetPluginRefresh','answerPluginRefreshOffer','clearImageStorage','listGoalModels','requestChatModels','resetSwarm'];
    assert.deepEqual(calls.filter(c=>forbidden.includes(c.method)),[]);
    for (const [locale,width] of [['en',1280],['ja',800]]) {
      await resizeWindow(win,width,900);
      await js(`window.fixture.setLanguage(${JSON.stringify(locale)})`);
      const snapshot=await js('window.fixture.incompleteGit()');
      await until(`document.querySelector('#incompleteGitCheck .file-changes-limit')?.textContent === ${JSON.stringify(snapshot.expected)}`);
      const text=await js(`document.getElementById('incompleteGitCheck').innerText`);
      assert.ok(text.includes(snapshot.expected),JSON.stringify({text,...snapshot}));
      assert.ok(!text.includes(snapshot.clean),JSON.stringify({text,...snapshot}));
      assert.ok(await visible('#incompleteGitCheck .file-changes-limit'));
      await capture('incomplete-git-'+locale);
      await js(`document.getElementById('incompleteGitCheck').remove()`);
    }
    // Quick start is guidance: native dialog behavior, accurate local status and no implicit authority.
    await resizeWindow(win,1280,900);await js(`window.fixture.setLanguage('en');window.fixture.theme('light');window.fixture.access([])`);
    assert.equal(await js(`document.getElementById('veniceBridgeStatus').textContent`),'Local bridge listening on port 8766');
    await capture('venice-entry-en-light');
    const beforeGuide=await js(`window.fixtureCalls.length`);
    await js(`document.getElementById('veniceQuickStart').click()`);
    assert.equal(await js(`document.getElementById('veniceQuickStartDialog').open`),true);
    assert.equal(await js(`document.querySelectorAll('#veniceQuickStartDialog ol > li').length`),3);
    assert.equal(await js(`window.fixtureCalls.length`),beforeGuide);
    await capture('quick-start-en-light');
    const axeSource=fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8');await js(axeSource);
    const guideAxe=await js(`axe.run(document.getElementById('veniceQuickStartDialog'),{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}).then(r=>r.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})))`);
    assert.deepEqual(guideAxe,[]);
    await win.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});await win.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'});
    await until(`!document.getElementById('veniceQuickStartDialog').open`);
    assert.equal(await js(`document.activeElement.id`),'veniceQuickStart');
    await resizeWindow(win,800,900);await js(`window.fixture.setLanguage('ja');window.fixture.theme('dark');document.getElementById('veniceQuickStart').click()`);
    assert.equal(await js(`document.getElementById('veniceQuickStartTitle').textContent`),'Veniceで作業を始める');
    await capture('quick-start-ja-narrow');
    const guideAxeJa=await js(`axe.run(document.getElementById('veniceQuickStartDialog'),{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}).then(r=>r.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})))`);assert.deepEqual(guideAxeJa,[]);
    assert.deepEqual(await js(`(()=>{const n=document.getElementById('veniceQuickStartDialog'),r=n.getBoundingClientRect(),c=document.getElementById('veniceGuideClose').getBoundingClientRect();return{overflow:n.scrollWidth>n.clientWidth,inside:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,closeVisible:c.top>=0&&c.bottom<=innerHeight}})()`),{overflow:false,inside:true,closeVisible:true});
    const guideSetupCalls=await js(`window.fixtureCalls.slice(${beforeGuide}).map(c=>c.method)`);
    // Existing locale delivery and retained-session tab tracking are setup, not guide actions.
    assert.deepEqual(guideSetupCalls,['setStopNoticeTexts','setMainTexts','setUiLanguage','followSessionTab']);
    const beforeGuideActions=await js(`window.fixtureCalls.length`);
    await js(`document.getElementById('veniceGuideInstall').click()`);
    assert.equal(await js(`document.getElementById('veniceQuickStartDialog').open`),false);
    assert.equal(await js(`document.getElementById('extensionInstallDialog').open`),true);
    await js(`document.getElementById('extensionInstallClose').click();document.getElementById('veniceQuickStart').click();document.getElementById('veniceGuideOpen').click()`);
    assert.deepEqual(await js(`window.fixtureCalls.slice(${beforeGuideActions})`),[{method:'openLink',args:['https://venice.ai/chat/agent',{external:true}]}]);
    await js(`window.fixture.bridge({running:false,port:null})`);
    await until(`document.getElementById('veniceBridgeStatus').textContent==='ローカル接続を待ち受けできません。設定の「接続と履歴」を確認してください。'`);
    await capture('quick-start-bridge-unavailable');
    await js(`window.fixture.bridge({running:true,port:8766})`);
    const accessA={runId:'11111111-1111-4111-8111-111111111111',sessionId:'synthetic-a',sessionTitle:'Synthetic analysis A',instructionSummary:'Inspect the synthetic project and verify its result.',roots:['/synthetic/日本語のプロジェクト/long-folder-name'],tools:['core/read','core/find','core/exec_command','core/write_stdin'],screenWindowTitle:null};
    const accessB={...accessA,runId:'22222222-2222-4222-8222-222222222222',sessionId:'synthetic-b',sessionTitle:'Synthetic observation B',instructionSummary:'Read only the synthetic window; no input.',tools:['core/read','desktop/observe'],screenWindowTitle:'Synthetic fixture only'};
    await resizeWindow(win,1280,900);await js(`window.fixture.setLanguage('en');window.fixture.theme('light');window.fixture.access(${JSON.stringify([accessA,accessB])})`);
    await until(`document.querySelectorAll('#veniceRunAccess [data-run-id]').length===2 && document.querySelector('[data-panel="chat"]').classList.contains('is-active')`);
    assert.ok(await visible('#veniceRunAccess'));assert.ok(await visible('#openVenice'));
    assert.equal(await js(`document.querySelector('#veniceRunAccess > details').open`),false);
    const insideViewport=async selector=>{
      const detail=await js(`(()=>{const n=document.querySelector(${JSON.stringify(selector)}),r=n.getBoundingClientRect(),d=document.getElementById('composerDock').getBoundingClientRect();return{inside:r.width>0&&r.height>0&&r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth,rect:{x:r.x,y:r.y,width:r.width,height:r.height},viewport:{width:innerWidth,height:innerHeight},dock:{x:d.x,y:d.y,width:d.width,height:d.height}}})()`);
      if(!detail.inside){console.error('Local permission viewport: '+JSON.stringify({selector,...detail}));await capture('local-access-viewport-failure')}
      return detail.inside;
    };
    await capture('local-access-collapsed-en');
    assert.ok(await insideViewport('#openVenice'));
    await js(`document.querySelector('#veniceRunAccess > details > summary').click()`);
    assert.equal(await js(`document.querySelector('#veniceRunAccess > details').open`),true);
    await js(`document.querySelector('#veniceRunAccess button.venice-access-revoke').focus()`);
    assert.ok(await js(`document.activeElement.classList.contains('venice-access-revoke')`));
    await capture('local-access-en-light');
    assert.ok(await insideViewport('#openVenice'));
    await resizeWindow(win,800,900);await js(`window.fixture.setLanguage('ja');window.fixture.theme('dark')`);
    assert.ok(await js(`document.activeElement.classList.contains('venice-access-revoke')`));
    assert.equal(await js(`document.querySelector('#veniceRunAccess [data-run-id="${accessA.runId}"] .venice-access-scopes').textContent.includes('コマンド')`),true);
    const overflow=await js(`(()=>{const h=document.getElementById('veniceRunAccess');return{outer:h.scrollWidth>h.clientWidth,rows:[...h.querySelectorAll('[data-run-id]')].some(n=>n.scrollWidth>n.clientWidth)}})()`);
    assert.deepEqual(overflow,{outer:false,rows:false});await capture('local-access-ja-narrow');
    await js(`window.fixture.rejectRevoke();document.querySelector('#veniceRunAccess [data-run-id="${accessA.runId}"] button').click()`);
    await until(`document.querySelector('#veniceRunAccess [role="alert"]').textContent==='許可の取り消しを確認できませんでした。'`);
    assert.equal(await js(`document.querySelector('#veniceRunAccess [data-run-id="${accessA.runId}"] button').disabled`),false);
    await capture('local-access-retry-ja-narrow');
    assert.ok(await insideViewport('#veniceRunAccess [role="alert"]'));
    await js(`[...document.querySelectorAll('#veniceRunAccess .venice-access-retry')].find(n=>!n.hidden).click()`);
    await until(`document.querySelectorAll('#veniceRunAccess [data-run-id]').length===1`);
    assert.ok(await js(`document.querySelector('#veniceRunAccess [data-run-id="${accessB.runId}"]')!==null`));
    assert.deepEqual(await js(`window.fixtureCalls.filter(c=>c.method==='veniceRevokeRun').map(c=>c.args[0])`),[accessA.runId,accessA.runId]);
    await capture('local-access-revoked-ja-narrow');
    await js(`document.querySelector('#veniceRunAccess [data-run-id="${accessB.runId}"] button').click()`);
    await until(`document.getElementById('veniceRunAccess').hidden`);
    assert.equal(await js(`document.activeElement.id`),'openVenice');
    await capture('local-access-cleared-ja-narrow');assert.ok(await insideViewport('#openVenice'));
    const errors=await js('window.fixtureErrors');assert.deepEqual(errors,[]);
    const result={renderer:'production renderer source in real Electron; synthetic backend',retainedHistory:true,retiredActionsHidden:true,sharedAccess:true,quickStartGuide:true,quickStartAxeViolations:{en:guideAxe,ja:guideAxeJa},localPermissionRevocation:true,sharedGeneral:true,preservedLegacyPreferences:true,openVenice:true,extensionInstallation:true,sharedPluginConnection:true,sharedConnectionAndStorage:true,incompleteGitSnapshot:true,sharedStoredApiKeys:true,retainedCheckoutReview:true,preservedCoreStylePreferences:true,locales:['en','ja'],widths:[1280,800],errors};
    fs.writeFileSync(path.join(output,'results.json'),JSON.stringify(result,null,2));
    for(const name of ['history-en-dark.png','access-en-dark.png','history-ja-narrow.png','general-en-dark.png','general-ja-narrow.png','installation-en-desktop.png','installation-ja-narrow.png','plugins-ja-narrow.png','plugin-connection-ja-narrow.png','connection-en-desktop.png','connection-ja-narrow.png','recording-storage-en-desktop.png','recording-storage-ja-narrow.png','incomplete-git-en.png','incomplete-git-ja.png','stored-keys-en-desktop.png','stored-keys-ja-narrow.png','retained-checkouts-en-desktop.png','retained-checkouts-ja-narrow.png','venice-entry-en-light.png','quick-start-en-light.png','quick-start-ja-narrow.png','quick-start-bridge-unavailable.png','local-access-collapsed-en.png','local-access-en-light.png','local-access-ja-narrow.png','local-access-retry-ja-narrow.png','local-access-revoked-ja-narrow.png','local-access-cleared-ja-narrow.png','results.json'])assert.ok(fs.statSync(path.join(output,name)).size>0,name);
    console.log('PASS: Venice workspace, General preferences, retained history and shared access. '+output);
  } finally {win?.destroy();await server?.close()}
  app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
