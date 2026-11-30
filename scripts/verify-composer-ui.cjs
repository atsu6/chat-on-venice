// Production renderer and styles, with in-memory IPC only. No account or user data.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const output = path.join(root, '.tmp/composer-ui');
app.setPath('userData', path.join(output, 'profile'));
app.disableHardwareAcceleration();
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let server;
app.whenReady().then(async () => {
  const { createServer } = await import('vite');
  server = await createServer({ configFile: false, root: path.join(root, 'src/renderer'),
    cacheDir: path.join(output, 'vite'), logLevel: 'error',
    resolve: { alias: { '@phosphor-icons/web': path.join(root, 'node_modules/@phosphor-icons/web/src') } },
    server: { host: '127.0.0.1', port: 4420, strictPort: true, fs: { allow: [root] } },
    plugins: [{ name: 'ipc-fixture', transformIndexHtml(html) {
      return html.replace('</head>', '<script src="/composer-fixture.js"></script></head>');
    }, configureServer(vite) { vite.middlewares.use((req, res, next) => {
      if (req.url !== '/composer-fixture.js') return next();
      res.setHeader('Content-Type', 'text/javascript');
      res.end(fs.readFileSync(path.join(__dirname, 'fixtures/composer-ui.js')));
    }); } }]
  });
  await server.listen();
  const win = new BrowserWindow({ show: false, width: 1440, height: 960,
    webPreferences: { sandbox: true, offscreen: true, backgroundThrottling: false } });
  const errors = [];
  win.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
  await win.loadURL('http://127.0.0.1:4420'); win.webContents.setZoomFactor(1); await pause(2200);
  await win.webContents.executeJavaScript(`document.querySelector('#sessionList [data-id="composer-preview"]').click()`);
  await pause(500);
  const js = source => win.webContents.executeJavaScript(source);
  const checks = [];
  const check = async (name, source) => {
    const passed = await js(source);
    if (!passed) { await capture('failure'); console.error(await js(`({dock:document.getElementById('composerDock').getBoundingClientRect().toJSON(),children:[...document.querySelector('.composer-dock-body').children].map(e=>({id:e.id,hidden:e.hidden,height:e.getBoundingClientRect().height,text:e.textContent})),planHidden:document.getElementById('agentPlan').hidden,queued:document.querySelectorAll('#finishQueue .queued-input').length,context:getComputedStyle(document.getElementById('contextMeterInfo')).display,focus:document.activeElement.id})`)); }
    assert.equal(passed, true, name); checks.push(name);
  };
  // A fixture scenario reaches the renderer through its asynchronous session reload. Poll for
  // the expected state instead of sleeping a fixed time, which lost that race on slow runners.
  const until = async (source, timeout = 5000) => {
    for (const end = Date.now() + timeout; Date.now() < end && !(await js(source));) await pause(100);
  };
  const click = async selector => { await js(`document.querySelector(${JSON.stringify(selector)}).click()`); await pause(200); };
  const type = async text => { await js(`(() => { const input = document.getElementById('chatInput'); input.value=${JSON.stringify(text)}; input.focus(); input.dispatchEvent(new Event('input', {bubbles:true})); })()`); await pause(260); };
  const capture = async name => { await js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))'); fs.mkdirSync(output, {recursive:true}); fs.writeFileSync(path.join(output, name + '.png'), (await win.webContents.capturePage()).toPNG()); };
  // Exercise both motion preferences explicitly; hosted macOS defaults to reduce.
  win.webContents.debugger.attach('1.3');
  await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  // 152K of the fixture's 300K compaction point (#1806: the meter no longer fills toward the derived 400K).
  await check('Renderer selected the fixture session', `document.getElementById('contextMeterCompact').textContent==='51%'`);
  await js(`{const input=document.getElementById('chatInput');input.value='/';input.dispatchEvent(new Event('input',{bubbles:true}));}`);
  await until(`!!document.querySelector('#skillPicker .slash-menu-option[title="/review"]')`);
  await check('App commands retain Review without retired Plan, Goal, Loop or provider image generation', `!!document.querySelector('#skillPicker .slash-menu-option[title="/review"]')&&!document.querySelector('#skillPicker .slash-menu-option[title="/plan"]')&&!document.querySelector('#skillPicker .slash-menu-option[title="/image"]')&&!document.querySelector('#skillPicker .slash-menu-option[title="/goal"]')&&!document.querySelector('#skillPicker .slash-menu-option[title="/loop"]')`);
  await js(`{const input=document.getElementById('chatInput');input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));}`);
  await check('Retired Goal controls are absent', `['composerSettings','activeGoalRow','goalLifecycle','generateFinishGoal','compactSession','cancelCompaction','resumeLastSummary','contextMeterNotice','sessionControlStatus','modelMenu','composerModel','composerReasoning','composerSpark'].every(id=>!document.getElementById(id))`);
  await capture('composer');
  const { result: appearanceWindow } = await win.webContents.debugger.sendCommand('Runtime.evaluate', { expression: 'window' });
  // Design audit 2026-11-01: the + menu had a fixed width, and "Fotos & Dateien hinzufügen" took two lines.
  // Every language at the narrow width and the larger zoom: each item on one line, the menu inside the window.
  win.setContentSize(900, 960); win.webContents.setZoomFactor(1.25);
  for (const language of ['en', 'de', 'es', 'fr', 'ja', 'ko', 'pt-BR', 'pt-PT', 'ru', 'tr', 'vi', 'zh-CN', 'zh-TW']) {
    const appearance = await win.webContents.debugger.sendCommand('Runtime.callFunctionOn', {
      objectId: appearanceWindow.objectId, arguments: [{ value: language }], awaitPromise: true,
      functionDeclaration: `async function(language) {
        const select = document.getElementById('uiLanguage'); select.value = language;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        const { data } = await window.api.getState();
        await window.api.saveSettings({ patch: { ui: { ...data.config.ui, theme: 'dark', language } } });
      }`
    });
    assert(!appearance.exceptionDetails, 'Language fixture update succeeded');
    await pause(100);
    await click('#attachmentMenu > summary'); await pause(200);
    await check('Add menu items on one line '+language, `(()=>{const p=document.querySelector('#attachmentMenu > .composer-popover'),r=p.getBoundingClientRect();
      const lines=[...p.querySelectorAll('button')].filter(b=>b.textContent.trim()).map(b=>{const range=document.createRange();range.selectNodeContents(b);const tops=[...range.getClientRects()].filter(x=>x.width>0).map(x=>x.top).sort((x,y)=>x-y);return 1+tops.filter((top,i)=>i&&top-tops[i-1]>8).length});
      return lines.length===3&&lines.every(n=>n===1)&&r.left>=0&&r.right<=innerWidth+.5&&p.scrollWidth<=p.clientWidth+1})()`);
    if (language === 'de') await capture('add-de');
    await click('#attachmentMenu > summary'); await pause(150);
  }
  // CodeRabbit on #2006: at 200% zoom in a 900 px window little room is left beside the sidebar. The menu
  // stays inside the composer and a label too long for it wraps instead of overflowing.
  win.webContents.setZoomFactor(2); await pause(300);
  await click('#attachmentMenu > summary'); await pause(250);
  await check('Add menu fits the composer at 200% zoom', `(()=>{const p=document.querySelector('#attachmentMenu > .composer-popover').getBoundingClientRect(),c=document.querySelector('.composer').getBoundingClientRect();
    return p.left>=c.left-1&&p.right<=c.right+1&&[...document.querySelectorAll('#attachmentMenu > .composer-popover button')].every(b=>b.scrollWidth<=b.clientWidth+1)})()`);
  await capture('add-zoom-200');
  await click('#attachmentMenu > summary'); await pause(150);
  win.setContentSize(1440, 960); win.webContents.setZoomFactor(1);
  await win.webContents.debugger.sendCommand('Runtime.releaseObject', { objectId: appearanceWindow.objectId });
  win.webContents.debugger.detach();
  win.setContentSize(1440, 960); win.webContents.setZoomFactor(1);
  await js(`(async()=>{const language=document.getElementById('uiLanguage');language.value='en';language.dispatchEvent(new Event('change',{bubbles:true}));const {data}=await window.api.getState();await window.api.saveSettings({patch:{ui:{...data.config.ui,theme:'dark',language:'en'}}})})()`); await pause(150);
  await click('#contextMeterButton'); await capture('context');
  await click('#contextDisplay');
  await check('Context values toggle in the original meter', `document.getElementById('contextMeterCompact').textContent==='152K / 300K'`);
  await js(`document.getElementById('contextDisplay').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await pause(180);
  await check('Escape closes context and restores focus', `getComputedStyle(document.getElementById('contextMeterInfo')).display==='none'&&document.activeElement.id==='contextMeterButton'`);
  await click('#attachmentMenu > summary'); await capture('add');
  await click('#composerSkills');
  await check('Slash commands and skills use original picker', `!document.getElementById('skillPicker').hidden&&document.querySelectorAll('.slash-menu-option').length>=7`);
  await click('[data-skill-id="frontend-design"]');
  await check('Skill pill remains aligned', `(()=>{const p=document.querySelector('.composer-selected-skill'); const centers=[...p.children].map(e=>{const r=e.getBoundingClientRect();return r.y+r.height/2});return Math.max(...centers)-Math.min(...centers)<1})()`);
  await click('#attachmentMenu > summary'); await click('#attachImages'); await pause(260);
  await check('Attachments and skills occupy separate rows above the draft', `(()=>{const skills=document.getElementById('composerSelectedSkills').getBoundingClientRect(),files=document.getElementById('composerImages').getBoundingClientRect(),input=document.getElementById('chatInput').getBoundingClientRect();return skills.height>0&&files.height>0&&skills.bottom<=files.top&&files.bottom<=input.top})()`);
  await click('#composerImages .image-remove');
  await type('Review the layout.'); await click('.composer-selected-skill-remove');
  await check('Removing a skill preserves the draft', `document.getElementById('chatInput').value==='Review the layout.'`);
  await click('#chatSend'); await pause(350);
  await check('Send retains its recorded model and effort', `(async()=>{const result=await window.api.listInputs();return result.data.some(entry=>entry.text==='Review the layout.'&&entry.model==='gpt-6-sol'&&entry.reasoningEffort==='high')})()`);
  await js(`composerFixture.scenario('empty')`); await pause(400);
  await js(`composerFixture.scenario('queue')`); await until(`!document.getElementById('agentPlan').hidden&&document.querySelectorAll('#finishQueue .queued-input').length===1`);
  await check('Core plan and queue coexist', `!document.getElementById('agentPlan').hidden&&document.querySelectorAll('#finishQueue .queued-input').length===1`);
  await capture('dock');
  await js(`composerFixture.scenario('complete')`);
  for (let attempt = 0; attempt < 25; attempt++) {
    await pause(200);
    if (await js(`document.getElementById('agentPlan').hidden`)) break;
  }
  await check('Completion removes plan while preserving queue', `document.getElementById('agentPlan').hidden&&document.querySelectorAll('#finishQueue .queued-input').length===1`);
  await js(`composerFixture.scenario('empty')`); await until(`document.getElementById('composerDock').getBoundingClientRect().height===0`);
  await check('Empty dock leaves no strip', `document.getElementById('composerDock').getBoundingClientRect().height===0`);
  await js(`composerFixture.scenario('hold')`); await until(`document.getElementById('chatSend').dataset.action==='stop'`);
  await check('Stop is available during finish hold', `document.getElementById('chatSend').dataset.action==='stop'`);
  await click('#chatSend'); await pause(350);
  await check('Stop reaches native controller', `composerFixture.controls.activeTurnId===null`);
  await js(`composerFixture.scenario('empty')`); await pause(400);
  await click('#rightDockToggle'); await pause(300);
  await check('Composer controls fit with the right work panel open', `(()=>{const composer=document.getElementById('composer').getBoundingClientRect();const mode=document.getElementById('attachmentMenu').getBoundingClientRect(),context=document.getElementById('contextMeter').getBoundingClientRect(),send=document.getElementById('chatSend').getBoundingClientRect();return mode.right<=context.left||mode.bottom<=context.top})()`);
  win.setContentSize(900, 960); await pause(250);
  await check('Narrow chat column with the right work panel keeps one action row', `(()=>{const nodes=['attachmentMenu','contextMeter','chatSend'].map(id=>document.getElementById(id).getBoundingClientRect()),card=document.querySelector('.card.is-session').getBoundingClientRect();const centers=nodes.map(r=>r.top+r.height/2);return card.width<520&&nodes.every(r=>r.left>=card.left&&r.right<=card.right)&&nodes.every((r,i)=>nodes.every((s,j)=>i===j||r.right<=s.left+.5||s.right<=r.left+.5||r.bottom<=s.top+.5||s.bottom<=r.top+.5))&&Math.max(...centers)-Math.min(...centers)<1})()`);
  await check('Narrow work-dock column compacts labels by column width', `getComputedStyle(document.getElementById('contextMeterCompact')).display==='none'`);
  await capture('dock-900');
  await click('#rightDockToggle');
  for (const width of [1440, 900, 700, 640]) {
    win.setContentSize(width, 960); await pause(250);
    await click('#newChat'); await type('');
    const titleTop = await js(`document.getElementById('timelineEmpty').getBoundingClientRect().top`);
    await type(Array.from({length:12}, (_, i) => `Draft line ${i+1}`).join('\n'));
    await check('Welcome remains fixed while draft grows at '+width, `Math.abs(document.getElementById('timelineEmpty').getBoundingClientRect().top-${titleTop})<1`);
    await check('Toolbar fits at '+width, `(()=>{const nodes=['attachmentMenu','contextMeter','chatSend'].map(id=>document.getElementById(id).getBoundingClientRect());return nodes.every(r=>r.left>=0&&r.right<=innerWidth)&&nodes.every((r,i)=>nodes.every((s,j)=>i===j||r.right<=s.left+.5||s.right<=r.left+.5||r.bottom<=s.top+.5||s.bottom<=r.top+.5))})()`);
    await check('Composer actions stay on one row at '+width, `(()=>{const centers=['attachmentMenu','contextMeter','chatSend'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return r.top+r.height/2});return Math.max(...centers)-Math.min(...centers)<1})()`);
    if (width <= 700) await check('Narrow composer compacts labels instead of stacking at '+width, `getComputedStyle(document.getElementById('contextMeterCompact')).display==='none'`);
    await type(''); await capture('empty-'+width);
  }
  // Round icon controls in the composer and the sidebar draw their glyph centered, measured on
  // real pixels like the settings pages' marks (a box can be centered while its glyph is not).
  const { inkInsets, ROUND_ICON_BADGES } = require('./fixtures/ink.cjs');
  const badges = await js(`(window.inkBadges = [...${ROUND_ICON_BADGES}(document.getElementById('composer')), ...${ROUND_ICON_BADGES}(document.querySelector('.sidebar'))]).length`);
  assert.ok(badges >= 1, 'The composer has round icon controls to measure');
  const offCenter = [];
  for (let index = 0; index < badges; index++) {
    const ink = await inkInsets(win, js, `window.inkBadges[${index}]`);
    if (Math.abs(ink.left - ink.right) > 1.5 || Math.abs(ink.top - ink.bottom) > 1.5)
      offCenter.push({ element: await js(`window.inkBadges[${index}].id || window.inkBadges[${index}].className`), ink });
  }
  assert.deepEqual(offCenter, [], 'Round composer and sidebar icons are centered: ' + JSON.stringify(offCenter));
  checks.push(`${badges} round icon controls centered`);
  // The incumbent height observer also produces this Chromium notification when
  // a draft grows (reproduced against the frozen approved preview). Report it,
  // while keeping actual renderer exceptions fatal.
  const resizeNotifications = errors.filter(message => message === 'ResizeObserver loop completed with undelivered notifications.');
  assert.deepEqual(errors.filter(message => !resizeNotifications.includes(message)), [], 'renderer console errors');
  console.log(JSON.stringify({passed:checks.length,checks,resizeNotifications:resizeNotifications.length,captures:output},null,2));
  win.destroy(); await server.close(); app.quit();
}).catch(async error => { console.error(error); await server?.close(); app.exit(1); });
