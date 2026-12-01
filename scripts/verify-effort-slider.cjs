// Legacy filename retained by verify:ui. The picker/slider was retired, not hidden or disabled.
// Verify its current boundary in real Electron: recorded Instant/reasoning/long-ladder identities
// stay exact, unavailable efforts are refused, and unrelated saves preserve the old defaults.
// Production renderer/model admission, synthetic IPC only; no account or installed app.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { fixtureConfigSource, BENIGN_RENDERER_ERRORS } = require('./fixtures/app-defaults.cjs');
const root = path.resolve(__dirname, '..');
const output = path.join(root, '.tmp/effort-slider');
app.setPath('userData', path.join(output, 'profile'));
app.disableHardwareAcceleration();
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const models = [
  { id: 'gpt-5-6', label: '5.6 Instant', efforts: ['none'] },
  { id: 'gpt-5-6-thinking', label: '5.6 Thinking', efforts: ['medium', 'high', 'xhigh'] },
  { id: 'gpt-6-sol', label: 'GPT-6 Sol', efforts: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'] }
];
let server, win;
app.whenReady().then(async () => {
  const { createServer } = await import('vite');
  const fixture = fixtureConfigSource() + fs.readFileSync(path.join(__dirname, 'fixtures/composer-ui.js'), 'utf8') + `
  (() => {
    localStorage.clear(); localStorage.setItem('cos.ui.language','en');
    window.modelProbe={requests:0,accessReads:0,saves:[],errors:[],catalog:${JSON.stringify(models)}};
    window.addEventListener('error',e=>{if(!${JSON.stringify(BENIGN_RENDERER_ERRORS)}.includes(e.message))window.modelProbe.errors.push(e.message)});
    window.addEventListener('unhandledrejection',e=>window.modelProbe.errors.push(String(e.reason)));
    const old=window.api, ok=data=>Promise.resolve({ok:true,data:structuredClone(data)});
    let state;
    const getState=async()=>{
      if(!state){
        state=(await old.getState()).data;state.chatProvider='venice';
        state.config=fixtureConfig(state.config);
        Object.assign(state.config.ui,{defaultChatModel:'gpt-6-sol',defaultChatReasoning:'ultra',showMessageTimes:false});
      }
      return ok(state);
    };
    const methods={getState,
      veniceActiveRuns:()=>{window.modelProbe.accessReads++;return ok([])},
      getChatModels:()=>ok({state:'ready',requestedAt:1,observedAt:2,models:window.modelProbe.catalog}),
      requestChatModels:()=>{window.modelProbe.requests++;return ok({state:'ready',requestedAt:1,observedAt:2,models:window.modelProbe.catalog})},
      saveSettings:async patch=>{window.modelProbe.saves.push(structuredClone(patch));await getState();state.config={...state.config,...(patch.patch||patch)};window.composerFixture.emit('onStateChanged',state);return ok(state)}
    };
    window.api=new Proxy(methods,{get:(target,key)=>key in target?target[key]:old[key]});
  })();`;
  server = await createServer({ configFile: false, root: path.join(root, 'src/renderer'),
    cacheDir: path.join(output, 'vite'), logLevel: 'error',
    resolve: { alias: { '@phosphor-icons/web': path.join(root, 'node_modules/@phosphor-icons/web/src') } },
    server: { host: '127.0.0.1', port: 0, fs: { allow: [root] } },
    plugins: [{ name: 'model-boundary-fixture', transformIndexHtml(html) {
      return html.replace('</head>', '<script src="/model-fixture.js"></script></head>');
    }, configureServer(vite) { vite.middlewares.use((req,res,next)=>{
      if(req.url!=='/model-fixture.js')return next();
      res.setHeader('Content-Type','text/javascript');res.end(fixture);
    }); } }]
  });
  await server.listen();
  win = new BrowserWindow({ show:false, width:1440, height:960,
    webPreferences:{sandbox:true,offscreen:true,backgroundThrottling:false} });
  const errors=[];
  win.webContents.on('console-message',e=>{if(e.level==='error'&&!BENIGN_RENDERER_ERRORS.includes(e.message))errors.push(e.message)});
  const js=source=>win.webContents.executeJavaScript(source).catch(error=>{console.error('Renderer expression:',source);throw error});
  const until=async source=>{
    for(const end=Date.now()+5000;Date.now()<end;){if(await js(source))return;await pause(50)}
    console.error('Model boundary state:',await js(`({details:[...document.querySelectorAll('.sess-detail')].map(el=>el.textContent),summary:window.composerFixture.summary.selectedModel,admitted:window.modelAdmission?.confirmedComposerModel(),errors:window.modelProbe.errors})`));
    throw new Error('Timed out: '+source);
  };
  const capture=async name=>{
    await js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
    const image=(await win.webContents.capturePage()).toPNG();
    assert.ok(image.length>10000,'Non-empty current renderer capture: '+name);
    fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,name+'.png'),image);
  };
  const retired=['modelMenu','composerModel','composerReasoning','composerSpark','composerPowerChoices','refreshComposerModels'];
  const names={none:'Instant',low:'Low',medium:'Medium',high:'High',xhigh:'Extra high',max:'Max',ultra:'Ultra'};
  const results=[];
  try {
    await win.loadURL(server.resolvedUrls.local[0]);
    await until(`!!document.querySelector('#sessionList [data-id="composer-preview"]')`);
    await js(`document.querySelector('#sessionList [data-id="composer-preview"]').click()`);
    await until(`document.getElementById('veniceWorkspaceEntry').checkVisibility()`);
    await js(`import('/chat-models.ts').then(module=>{window.modelAdmission=module;return true})`);
    await until(`window.modelProbe.accessReads>0 && document.getElementById('veniceRunAccess').hidden && document.querySelector('#veniceRunAccess .venice-access-error').hidden`);
    assert.deepEqual(await js(`${JSON.stringify(retired)}.filter(id=>document.getElementById(id))`),[],'No retired model/effort control in production markup');
    assert.equal(await js(`document.querySelectorAll('.power-track').length`),0);
    assert.equal(await js(`document.getElementById('composer').checkVisibility()`),false,'Venice sends from its browser panel');
    assert.equal(await js('window.modelProbe.requests'),0,'Boot does not request provider model discovery');
    for(const model of models){
      for(const effort of model.efforts){
        const observation={conversationId:'preview-chat',model:model.id,reasoningEffort:effort,observedAt:Date.now()+results.length};
        const label=model.label+' · '+names[effort];
        await js(`Object.assign(window.composerFixture.summary,{selectedModel:${JSON.stringify(observation)}});window.composerFixture.emit('onSessionChanged',{sessionIds:['composer-preview']})`);
        await until(`JSON.stringify(window.modelAdmission.confirmedComposerModel())===${JSON.stringify(JSON.stringify({model:model.id,reasoningEffort:effort}))}`);
        assert.equal(await js(`window.modelAdmission.chatModelName(${JSON.stringify(model.id)},${JSON.stringify(effort)})`),label,'Recorded label stays exact without restoring a picker');
        const pair=await js('window.modelAdmission.confirmedComposerModel()');
        assert.deepEqual(pair,{model:model.id,reasoningEffort:effort},'Recorded effort stays exact, not a different valid-looking choice');
        assert.deepEqual(await js(`${JSON.stringify(retired)}.filter(id=>document.getElementById(id))`),[]);
        results.push({model:model.id,effort,label});
      }
      await capture('recorded-'+model.id);
    }
    // An unsupported saved effort must remain unconfirmed, not become Automatic or the nearest stop.
    await js(`window.composerFixture.summary.selectedModel={conversationId:'preview-chat',model:'gpt-5-6-thinking',reasoningEffort:'ultra',observedAt:Date.now()+100};window.composerFixture.emit('onSessionChanged',{sessionIds:['composer-preview']})`);
    await until(`window.modelAdmission.composerSendModel()===null`);
    assert.equal(await js(`window.modelAdmission.chatModelName('gpt-5-6-thinking','ultra')`),'5.6 Thinking · Ultra');
    assert.equal(await js('window.modelAdmission.confirmedComposerModel()'),null);
    assert.equal(await js('window.modelAdmission.composerSendModel()'),null);
    await capture('unavailable-effort');
    await js(`document.getElementById('workspaceSettings').click();document.querySelector('[data-tab="general"]').click()`);
    await until(`document.getElementById('showMessageTimes').checkVisibility()`);
    await js(`document.getElementById('showMessageTimes').click()`);
    await until('window.modelProbe.saves.length===1');
    const saved=await js('window.modelProbe.saves[0].ui');
    assert.equal(saved.showMessageTimes,true);
    assert.equal(saved.defaultChatModel,'gpt-6-sol');assert.equal(saved.defaultChatReasoning,'ultra');
    assert.equal(await js('window.modelProbe.requests'),0,'History and settings do not trigger provider discovery');
    assert.deepEqual(await js('window.modelProbe.errors'),[]);assert.deepEqual(errors,[],'No renderer errors');
    await capture('preserved-defaults');
    fs.writeFileSync(path.join(output,'result.json'),JSON.stringify({observations:results,unavailableEffort:'refused',savedDefaults:{model:saved.defaultChatModel,reasoning:saved.defaultChatReasoning},requests:0},null,2)+'\n');
  } finally {win.destroy();await server.close()}
  console.log('PASS: no retired picker/slider; '+results.length+' recorded model/effort pairs preserved, unavailable effort refused, unrelated save retains defaults; no discovery. '+output);
  app.quit();
}).catch(async error=>{console.error(error);if(win&&!win.isDestroyed())win.destroy();await server?.close();app.exit(1)});
