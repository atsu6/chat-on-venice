// Optional headless integration/render check. Every request is locally fulfilled or aborted.
// Uses the shipped recon/SSE/UI sender/agent and MAIN→ISOLATED→worker bridge; no real Venice sends.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const {worker} = require('./venice-bridge-harness.cjs');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'outputs/venice-network-failure', new Date().toISOString().replace(/[:.]/g, '-')); // Fresh artifacts; never reuse an old PASS.
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

(async () => {
  fs.mkdirSync(output, {recursive: true});
  const browser = await chromium.launch({headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const evidence = [];
  try {
    for (const locale of ['ja', 'en']) {
      const cleanups = [], requests = [], events = [], errors = [];
      const context = await browser.newContext({viewport: locale === 'ja' ? {width: 1280, height: 900} : {width: 390, height: 844},
        colorScheme: locale === 'ja' ? 'light' : 'dark', serviceWorkers: 'block'});
      let finishHistory, finishRevoke;
      const h = worker({after: fn => cleanups.push(fn)}, {localTransport: async (url, init) => {
        const body = JSON.parse(init.body); events.push({path: url, body});
        if (url === '/venice/grant/request') return {ok: true, data: {runId: 'synthetic-network-run'}};
        if (url === '/venice/grant/revoke') {
          await new Promise(resolve => { finishRevoke = resolve; }); return {ok: true, data: {revoked: true}};
        }
        throw new Error('Unexpected local request: ' + url);
      }, historyTransport: async (_url, init) => {
        events.push({path: 'history', body: JSON.parse(init.body)});
        await new Promise(resolve => { finishHistory = resolve; }); return {ok: true, data: {recorded: true}};
      }});
      try {
        const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
        await context.route('**/*', async route => {
          const request = route.request(), url = request.url(); requests.push(url);
          if (url === 'https://venice.ai/synthetic-network') return route.fulfill({contentType: 'text/html; charset=utf-8', body:
            `<!doctype html><html lang="${locale}"><title>Synthetic network failure</title><body style="background:${locale === 'ja' ? '#eee' : '#111'};color:${locale === 'ja' ? '#171717' : '#fff'};font:16px system-ui"><h1>Synthetic only</h1><p>No external traffic</p><form><textarea aria-label="チャットメッセージ入力"></textarea><button type="button" aria-label="メッセージを送信">Send</button></form></body></html>`});
          if (url === 'https://venice.ai/synthetic-rpc') return route.fulfill({contentType: 'application/json', body: JSON.stringify(await h.send(request.postDataJSON()))});
          return route.abort();
        });
        await page.goto('https://venice.ai/synthetic-network');
        await page.evaluate(() => {
          document.querySelector('button').onclick = () => {
            void window.fetch('/api/inference/chat/agents/synthetic', {method: 'POST', body: 'synthetic'}).catch(() => {});
          };
        });
        const manifest = JSON.parse(read('extension/manifest.json'));
        const main = manifest.content_scripts.find(entry => entry.world === 'MAIN' && entry.matches.includes('https://venice.ai/*'));
        await page.addScriptTag({content: main.js.map(file => read('extension/' + file)).join('\n')});
        const cdp = await context.newCDPSession(page), {frameTree} = await cdp.send('Page.getFrameTree');
        const {executionContextId} = await cdp.send('Page.createIsolatedWorld', {frameId: frameTree.frame.id, worldName: 'network-render-check'});
        const catalog = JSON.parse(read(`extension/_locales/${locale}/messages.json`));
        const injection = await cdp.send('Runtime.evaluate', {contextId: executionContextId, expression:
          `const catalog=${JSON.stringify(catalog)}; const chrome={i18n:{getMessage:key=>catalog[key]?.message??''},runtime:{sendMessage:async message=>(await fetch('https://venice.ai/synthetic-rpc',{method:'POST',body:JSON.stringify(message)})).json()}};\n` + read('extension/venice-bridge.js') + '\n' + read('extension/venice-images-isolated.js') + '\n' + read('extension/venice-panel.js')});
        assert.equal(injection.exceptionDetails, undefined);
        const panel = page.locator('#cos-venice-panel');
        await panel.locator('#state').filter({hasText: '待機中'}).waitFor();
        await panel.getByLabel('指示', {exact: true}).fill('Synthetic network failure; no tools');
        const startedAt = Date.now(); await panel.getByRole('button', {name: '実行', exact: true}).click();
        await panel.locator('#state').filter({hasText: catalog.venice_network_error_state.message}).waitFor();
        const elapsedMs = Date.now() - startedAt;
        assert.ok(elapsedMs < 5000, `Synthetic failure took ${elapsedMs}ms`);
        assert.equal(await panel.locator('#message').textContent(), catalog.venice_network_error.message);
        assert.equal(await panel.locator('#run').isDisabled(), true); assert.equal(await panel.locator('#stop').isDisabled(), false);
        assert.equal(typeof finishHistory, 'function'); assert.equal(finishRevoke, undefined);
        const before = path.join(output, `${locale}-before.png`), after = path.join(output, `${locale}-after.png`);
        await page.screenshot({path: before}); finishHistory();
        await page.waitForFunction(() => document.getElementById('cos-venice-panel').shadowRoot.getElementById('message').textContent.length > 0);
        // Wait for the worker to receive revoke, without assuming that history ACK was sufficient.
        for (let i = 0; i < 100 && !finishRevoke; i++) await new Promise(resolve => setTimeout(resolve, 10));
        assert.equal(typeof finishRevoke, 'function'); finishRevoke();
        await panel.locator('#state').filter({hasText: 'エラー'}).waitFor();
        assert.equal(await panel.locator('#message').textContent(), catalog.venice_network_error_revoked.message);
        assert.equal(await panel.locator('#stop').isDisabled(), true); assert.equal(await panel.locator('#run').isDisabled(), false);
        const bounds = await panel.boundingBox(), viewport = page.viewportSize();
        assert.ok(bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= viewport.width && bounds.y + bounds.height <= viewport.height);
        assert.deepEqual(events.map(event => event.path), ['/venice/grant/request', 'history', '/venice/grant/revoke']);
        assert.equal(events[1].body.event.type, 'failed'); assert.equal(events[1].body.runId, events[2].body.runId);
        assert.equal(requests.filter(url => url.includes('/api/inference/chat/')).length, 1);
        assert.ok(requests.every(url => url.startsWith('https://venice.ai/')));
        assert.deepEqual(errors, []); await page.screenshot({path: after});
        for (const file of [before, after]) assert.ok(fs.statSync(file).size > 0);
        assert.equal(fs.readFileSync(before).equals(fs.readFileSync(after)), false);
        evidence.push({locale, elapsedMs, before, after, beforeBytes: fs.statSync(before).size, afterBytes: fs.statSync(after).size,
          modelAttempts: 1, externalSends: 0, terminal: 'failed', revoked: true});
      } finally { await context.close(); for (const close of cleanups) close(); }
    }
    const result = path.join(output, 'result.json'); fs.writeFileSync(result, JSON.stringify({accepted: true, evidence}, null, 2) + '\n');
    assert.ok(fs.statSync(result).size > 0); assert.equal(JSON.parse(fs.readFileSync(result, 'utf8')).evidence.length, 2);
    console.log('PASS: prompt network failure, failure history before revoke, ja/en, desktop/mobile, MAIN/ISOLATED, one locally aborted attempt; zero external sends.');
    console.log(JSON.stringify({result, evidence}, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
