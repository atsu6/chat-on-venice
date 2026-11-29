// Real Chromium rendering with a synthetic extension API; all requests stay local or are aborted.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, 'extension', file));
const output = path.join(root, 'outputs/chatgpt-cleanup-20261129/popup');
(async () => {
  fs.mkdirSync(output, {recursive: true});
  const browser = await chromium.launch({headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const results = [];
  try {
    for (const [language, colorScheme] of [['en', 'light'], ['ja', 'dark']]) {
      const context = await browser.newContext({viewport: {width: 348, height: 500}, colorScheme, serviceWorkers: 'block'});
      const errors = [];
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== 'https://popup.synthetic') return route.abort();
        const file = url.pathname.slice(1);
        if (!/^(?:venice-popup\.(?:html|js)|popup\.css|popup-shell\.js|i18n\.js|_locales\/(?:en|ja)\/messages\.json|icons\/icon48\.png)$/.test(file)) return route.abort();
        return route.fulfill({body: read(file), contentType: file.endsWith('.html') ? 'text/html' : file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.json') ? 'application/json' : 'image/png'});
      });
      await context.addInitScript(({language, catalogs}) => {
        window.popupCalls = [];
        window.popupReply = {connected: true, port: 8766, version: '2.1.55', bridge: 15};
        window.chrome = {i18n: {getMessage: () => '', getUILanguage: () => language},
          storage: {local: {get: async () => ({appLanguage: language})}, onChanged: {addListener() {}}},
          runtime: {getURL: file => 'https://popup.synthetic/' + file,
            sendMessage: async message => {
              if (message.type === 'i18n_catalog') return {ok: true, language, messages: catalogs[message.language || language]};
              window.popupCalls.push(message); return window.popupReply;}}};
      }, {language, catalogs: Object.fromEntries(['en', 'ja'].map(lang => [lang, JSON.parse(read(`_locales/${lang}/messages.json`))]))});
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      await page.goto('https://popup.synthetic/venice-popup.html');
      await page.locator('#endpoint').filter({hasText: '8766'}).waitFor();
      assert.equal(await page.locator('h1').textContent(), 'Chat On Venice (dev)');
      assert.equal(await page.locator('#refresh').isEnabled(), true);
      const text = await page.locator('main').innerText();
      assert.equal(/ChatGPT|Overwrite|session transfer/i.test(text), false);
      await page.screenshot({path: path.join(output, `${language}-found.png`)});
      const labels = {en: ['Venice app not found', 'App and extension versions do not match', 'Disconnected in the app'],
        ja: ['Venice開発版が見つかりません', 'アプリと拡張のバージョンが対応していません', 'アプリ側で切断されています']}[language];
      for (const [index, error] of ['venice_app_not_found', 'incompatible_venice_app', 'venice_app_disconnected'].entries()) {
        await page.evaluate(error => {window.popupReply = {connected: false, error};}, error);
        await page.locator('#refresh').click();
        await page.locator('#state').filter({hasText: labels[index]}).waitFor();
        assert.equal(await page.locator('#endpoint').textContent(), '');
        await page.screenshot({path: path.join(output, `${language}-${error}.png`)});
      }
      // One request per open/explicit retry: no polling or side-effect messages.
      assert.deepEqual(await page.evaluate(() => window.popupCalls), Array.from({length: 4}, () => ({type: 'cos-venice-status'})));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.addScriptTag({path: require.resolve('axe-core/axe.min.js')});
      const violations = await page.evaluate(async () => (await axe.run(document)).violations.map(v => ({id: v.id, impact: v.impact})));
      assert.deepEqual(violations, []);
      assert.deepEqual(errors, []);
      results.push({language, colorScheme, requests: 4, overflow: false, violations, errors});
      await context.close();
    }
    const files = fs.readdirSync(output).filter(file => file.endsWith('.png'));
    assert.equal(files.length, 8);
    const artifacts = files.map(file => ({file, bytes: fs.statSync(path.join(output, file)).size}));
    assert.ok(artifacts.every(file => file.bytes > 0));
    assert.notDeepEqual(fs.readFileSync(path.join(output, 'en-found.png')), fs.readFileSync(path.join(output, 'en-venice_app_not_found.png')));
    fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify({accepted: true, results, artifacts}, null, 2));
    assert.ok(fs.statSync(path.join(output, 'result.json')).size > 0);
    console.log('PASS: Venice popup ja/en, light/dark, endpoint/missing/incompatible/disconnected, explicit retry, no legacy actions, no overflow, axe; 8 PNGs and result.json. ' + output);
  } finally { await browser.close(); }
})().catch(error => {console.error(error); process.exitCode = 1;});
