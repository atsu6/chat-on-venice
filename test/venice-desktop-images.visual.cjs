// Native screenshot prerequisite, then actual Chromium file input and shipped panel/agent/bridge.
// All routes are fulfilled locally or aborted; no Venice account, model or network is used.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {worker} = require('./venice-bridge-harness.cjs');
const root = path.resolve(__dirname, '..'), output = path.join(root, '.tmp/venice-desktop-images-visual');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
(async () => {
  const native = JSON.parse(read('.tmp/venice-desktop-native/result.json'));
  const png = fs.readFileSync(path.join(root, '.tmp/venice-desktop-native/observation.png'));
  assert(native.text.includes('Fixture action')); assert(png.length > 0);
  const data = png.toString('base64'), cleanups = [], urls = [], captured = [];
  fs.mkdirSync(output, {recursive: true});
  const browser = await chromium.launch({headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  try {
    const context = await browser.newContext({viewport: {width: 1280, height: 1000}, serviceWorkers: 'block'});
    let turns = 0, observe = 0;
    const h = worker({after: fn => cleanups.push(fn)}, {localTransport: async (url, init) => {
      const body = JSON.parse(init.body);
      if (url === '/venice/grant/request') return {ok: true, data: {runId: 'synthetic-native-image-run'}};
      if (url.startsWith('/venice/grant/')) return {ok: true, data: {revoked: true}};
      assert.equal(url, '/venice/tools'); assert.equal(body.request.surface, 'desktop'); assert.equal(body.request.tool, 'observe'); observe++;
      return {ok: true, data: {callId: body.request.callId, state: 'completed', result: {content: [{type: 'text', text: native.text}, {type: 'image', mimeType: 'image/png', data}]}}};
    }});
    await context.route('**/*', async route => {
      const url = route.request().url(); urls.push(url);
      if (url === 'https://venice.ai/synthetic-images') return route.fulfill({contentType: 'text/html; charset=utf-8', body: `<!doctype html><html lang="ja"><title>Synthetic image transport</title><body><h1>合成画像・通信なし</h1><form><span data-testid="minds-chat-agent-model-label">Synthetic vision model</span><textarea aria-label="チャットメッセージ入力"></textarea><input type="file" accept="image/png"><div id="attachments"></div><button type="button" aria-label="メッセージを送信">送信</button></form><script>
      window.selected=[];document.querySelector('input').onchange=async e=>{window.selected=[...e.target.files];document.getElementById('attachments').replaceChildren(...selected.map(file=>{const span=document.createElement('span');span.textContent=file.name;return span}))};
      document.querySelector('button').onclick=async()=>{const images=[];for(const file of selected){const bitmap=await createImageBitmap(file);images.push({name:file.name,type:file.type,bytes:file.size,width:bitmap.width,height:bitmap.height});bitmap.close()};const text=document.querySelector('textarea').value;selected=[];document.querySelector('input').value='';document.getElementById('attachments').replaceChildren();document.querySelector('textarea').value='';await fetch('/api/inference/chat/agents/venice',{method:'POST',body:JSON.stringify({text,images})})};</script></body></html>`});
      if (url === 'https://venice.ai/synthetic-rpc') return route.fulfill({contentType: 'application/json', body: JSON.stringify(await h.send(route.request().postDataJSON()))});
      if (url === 'https://venice.ai/api/inference/chat/agents/venice') {
        const body = route.request().postDataJSON(); captured.push(body); turns++;
        assert(!body.text.includes(data), 'Image bytes never enter the prompt text.');
        const action = turns === 1 ? {action:'tool',name:'desktop/observe',args:{what:'window',window:native.request.args.window,screenshot:true,max_width:640}} : {action:'done',summary:'合成画面のUIとPNG添付を確認しました。モデルの実認識は未測定です。'};
        return route.fulfill({contentType:'text/event-stream',body:`event: response.output_text.delta\ndata: ${JSON.stringify({output_index:1,delta:JSON.stringify(action)})}\n\nevent: response.completed\ndata: {}\n\n`});
      }
      return route.abort();
    });
    const page = await context.newPage(), errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.goto('https://venice.ai/synthetic-images');
    for (const file of JSON.parse(read('extension/manifest.json')).content_scripts.find(row=>row.world==='MAIN').js) await page.addScriptTag({content: read('extension/'+file)});
    const cdp = await context.newCDPSession(page), {frameTree} = await cdp.send('Page.getFrameTree');
    const {executionContextId} = await cdp.send('Page.createIsolatedWorld',{frameId:frameTree.frame.id,worldName:'synthetic-image-panel'});
    const catalog = JSON.parse(read('extension/_locales/ja/messages.json'));
    const injected = await cdp.send('Runtime.evaluate',{contextId:executionContextId,expression:
      `const catalog=${JSON.stringify(catalog)};const chrome={i18n:{getMessage:key=>catalog[key]?.message??''},runtime:{sendMessage:async message=>(await fetch('https://venice.ai/synthetic-rpc',{method:'POST',body:JSON.stringify(message)})).json()}};\n`+read('extension/venice-bridge.js')+'\n'+read('extension/venice-images-isolated.js')+'\n'+read('extension/venice-panel.js')});
    assert(!injected.exceptionDetails);
    const panel = page.locator('#cos-venice-panel'); await panel.locator('#state').filter({hasText:'待機中'}).waitFor();
    await panel.locator('#image').setInputFiles({name:'synthetic-window.png',mimeType:'image/png',buffer:png});
    await panel.locator('#imagePreview img').waitFor();
    await panel.locator('#instruction').fill('合成画面だけを観測して画像を確認する');
    await page.screenshot({path:path.join(output,'image-ready.png')});
    await panel.locator('#run').click();
    try { await panel.locator('#state').filter({hasText:'完了'}).waitFor({timeout:15000}); }
    catch(error) { console.error(JSON.stringify({turns,observe,urls,errors,state:await panel.locator('#state').textContent(),message:await panel.locator('#message').textContent(),form:await page.locator('form').first().evaluate(node=>node.outerHTML)})); await page.screenshot({path:path.join(output,'failure.png')}); throw error; }
    assert.equal(turns,2);assert.equal(observe,1); assert.deepEqual(captured.map(turn=>turn.images.length),[1,1]);
    assert(captured.every(turn=>turn.images[0].bytes===png.length&&turn.images[0].width===640&&turn.images[0].height===416));
    assert(captured[1].text.includes('Fixture action'));assert.equal(await panel.locator('.observation img').count(),1);
    assert.equal(await panel.locator('#imagePreview img').count(),0); assert.equal(await panel.locator('.observation pre').evaluate(node=>getComputedStyle(node).whiteSpace),'pre');
    await panel.locator('.observation summary').focus(); await page.keyboard.press('Enter'); assert.equal(await panel.locator('.observation details').evaluate(node=>node.open),true);
    await page.screenshot({path:path.join(output,'observed-light.png')});
    await panel.locator('.observation summary').click();
    await page.setViewportSize({width:390,height:844});await page.emulateMedia({colorScheme:'dark'});
    const bounds = await panel.boundingBox(); assert(bounds.x>=0&&bounds.x+bounds.width<=390&&bounds.y>=0&&bounds.y+bounds.height<=844);
    await page.screenshot({path:path.join(output,'observed-mobile-dark.png')});
    assert.deepEqual(errors,[]);
    const result={passed:true,turns,observe,captured,externalRequests:0,urls,artifacts:['image-ready.png','observed-light.png','observed-mobile-dark.png']};
    for(const file of result.artifacts)assert(fs.statSync(path.join(output,file)).size>0);
    fs.writeFileSync(path.join(output,'result.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({passed:result.passed,turns,observe,externalRequests:0,artifacts:result.artifacts},null,2));
  } finally {await browser.close();for(const close of cleanups)close();}
})().catch(error=>{console.error(error);process.exit(1)});
