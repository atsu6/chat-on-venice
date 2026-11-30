// Shared Setup header/forms in real Chromium; retired provider picture guides are not loaded.
// Serves a UI-only fixture; no app backend, credentials, browser pairing or tunnel is started.
const { withoutScripts } = require('./ui-check-page.cjs');
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const LANGUAGES = new Set(['en', ...fs.readdirSync(path.join(__dirname, '../src/renderer/locales'))
  .filter(name => name.endsWith('.json')).map(name => name.slice(0, -5))]).size;
const assert = require('node:assert/strict');
app.setPath('userData', path.resolve(__dirname, '../outputs/setup-guide-runtime'));

app.whenReady().then(async () => {
  const { createServer } = await import('vite');
  const root = path.resolve(__dirname, '..');
  const output = path.join(root, 'outputs/setup-guide');
  fs.mkdirSync(output, { recursive: true });
  const server = await createServer({ configFile: false, root: path.join(root, 'src/renderer'),
    server: { host: '127.0.0.1', port: 0 }, plugins: [{ name: 'setup-fixture', configureServer(vite) {
      vite.middlewares.use('/setup-preview.html', async (_request, response) => {
        const source = withoutScripts(fs.readFileSync(path.join(root, 'src/renderer/index.html'), 'utf8'))
          .replace('</body>', `<script type="module">
            import { initLanguage, setLanguage, t } from '/i18n.ts';
            initLanguage(); window.setLanguage = setLanguage; window.t = t;
            document.querySelector('.app').dataset.screen = 'settings';
            for (const p of document.querySelectorAll('.panel')) p.classList.toggle('is-active', p.dataset.panel === 'setup');
            document.getElementById('tabs').hidden = false;
            document.getElementById('desktopTunnelField').hidden = false;
            window.fixtureReady = true;
          </script></body>`);
        response.setHeader('Content-Type', 'text/html');
        response.end(await vite.transformIndexHtml('/setup-preview.html', source));
      });
    } }] });
  let win;
  try {
    await server.listen();
    win = new BrowserWindow({ show: false, width: 1100, height: 900,
      webPreferences: { sandbox: true, backgroundThrottling: false } });
    await win.loadURL(server.resolvedUrls.local[0] + 'setup-preview.html');
    const ready = await win.webContents.executeJavaScript('window.fixtureReady');
    assert.equal(ready, true);
    assert.equal(await win.webContents.executeJavaScript(`document.querySelector('[data-setup-guide], .setup-image-dialog, .tool-approval-dialog, #pluginMoves') === null`), true);
    const results = [];
    for (const [width, height, zoom, language, theme] of [
      [1100, 900, 1, 'en', 'dark'], [800, 650, 1, 'en', 'dark'], [1100, 900, 1, 'de', 'dark'],
      [1100, 900, 1.5, 'zh-CN', 'light'], [640, 720, 1, 'zh-CN', 'dark'],
      [800, 650, 1, 'es', 'dark'], [800, 650, 1, 'zh-TW', 'light'],
      [1100, 900, 1, 'ja', 'dark'], [1100, 900, 1.5, 'ja', 'light'], [640, 720, 1, 'ja', 'dark'],
      [1100, 900, 1, 'tr', 'dark'], [1100, 900, 1.5, 'tr', 'light'], [640, 720, 1, 'tr', 'dark'],
      [1100, 900, 1, 'fr', 'dark'], [1100, 900, 1.5, 'fr', 'light'], [640, 720, 1, 'fr', 'dark'],
      [1100, 900, 1, 'pt-PT', 'dark'], [1100, 900, 1.5, 'pt-PT', 'light'], [640, 720, 1, 'pt-PT', 'dark'],
      [1100, 900, 1, 'ru', 'dark'], [1100, 900, 1.5, 'ru', 'light'], [640, 720, 1, 'ru', 'dark'],
      [1100, 900, 1, 'vi', 'dark'], [1100, 900, 1.5, 'vi', 'light'], [640, 720, 1, 'vi', 'dark']
    ]) {
      win.setSize(width, height);
      win.webContents.setZoomFactor(zoom);
      await win.webContents.executeJavaScript(`window.setLanguage('${language}')`);
      await win.webContents.executeJavaScript(`document.documentElement.dataset.theme = '${theme}'`);
      const header = await win.webContents.executeJavaScript(`(async () => {
        const panel = document.querySelector('[data-panel="setup"]'); panel.scrollTop = 0;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const tabs = panel.querySelector('.language-tabs'), title = panel.querySelector('.setup-heading h1');
        const bounds = tabs.getBoundingClientRect(), heading = title.getBoundingClientRect();
        const buttons = [...tabs.querySelectorAll('button')];
        return {
          overflow: panel.scrollWidth > panel.clientWidth,
          separated: heading.right <= bounds.left || heading.bottom <= bounds.top,
          // One flag per shipped language (English plus each locale catalog), about 46px each.
          compact: bounds.width <= buttons.length * 46,
          flagsOnly: buttons.length === ${LANGUAGES} && buttons.every(button => !button.textContent.trim() && button.querySelector('svg')),
          labeled: buttons.every(button => button.title && button.title === button.getAttribute('aria-label')),
          selected: buttons.filter(button => button.getAttribute('aria-pressed') === 'true').map(button => button.dataset.language),
          reachable: buttons.every(button => {
            const r = button.getBoundingClientRect();
            return r.width >= 36 && r.height >= 32 && r.left >= 0 && r.right <= innerWidth
              && r.top >= 0 && r.bottom <= innerHeight && button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
          })
        };
      })()`);
      assert.deepEqual(header, { overflow:false, separated:true, compact:true, flagsOnly:true, labeled:true, selected:[language], reachable:true }, JSON.stringify({width, zoom, language, header}));
      results.push({ kind:'header', width, zoom, language, theme, ...header });
      // Let the offscreen compositor publish the scrolled header before capturing it.
      await new Promise(resolve => setTimeout(resolve, 100));
      fs.writeFileSync(path.join(output, `${language}-${width}-${zoom}-header.png`), (await win.webContents.capturePage()).toPNG());
      const emptyFields = await win.webContents.executeJavaScript(`(() => {
        return [...document.querySelectorAll('.setup-required')].every(input => {
          const empty = getComputedStyle(input).backgroundColor;
          input.classList.remove('is-empty');
          const filled = getComputedStyle(input).backgroundColor;
          input.classList.add('is-empty');
          return empty !== filled;
        });
      })()`);
      assert.equal(emptyFields, true, 'Empty required fields must have a distinct tint');
    }
    // Use Chromium's native button activation, then reload to check the new locale.
    await win.webContents.executeJavaScript(`document.querySelector('[data-language="en"]').focus()`);
    const key = async keyCode => {
      win.webContents.sendInputEvent({type:'keyDown', keyCode});
      if (keyCode === 'Enter') win.webContents.sendInputEvent({type:'char', keyCode:'\r'});
      win.webContents.sendInputEvent({type:'keyUp', keyCode});
      await win.webContents.executeJavaScript('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
    };
    // Each step moves focus to another flag and activates it natively (Enter or Space); the page must
    // switch to exactly the focused language. Derived from the live focus, not a fixed flag order.
    const focused = () => win.webContents.executeJavaScript('document.activeElement.dataset.language');
    const lang = () => win.webContents.executeJavaScript('document.documentElement.lang');
    const visited = new Set(['en']);
    let last = 'en';
    for (const [tabs, activation] of [[1, 'Enter'], [2, 'Space'], [1, 'Space'], [1, 'Space']]) {
      for (let i = 0; i < tabs; i++) await key('Tab');
      const target = await focused();
      assert.ok(target && target !== last, 'Tab reaches another language flag: ' + target);
      await key(activation);
      assert.equal(await lang(), target, activation + ' activates the focused language');
      visited.add(target); last = target;
    }
    assert.ok(visited.size >= 4, 'Keyboard reached several languages: ' + [...visited].join(','));
    await win.loadURL(server.resolvedUrls.local[0] + 'setup-preview.html');
    assert.deepEqual(await win.webContents.executeJavaScript(`({language:document.documentElement.lang,
      selected:document.querySelector('[data-language="${last}"]').getAttribute('aria-pressed'),
      preference:document.getElementById('uiLanguage').value})`), {language:last, selected:'true', preference:last});
    const details = await win.webContents.executeJavaScript(`(() => {
      const d=document.getElementById('desktopTunnelField'); const initial=d.open;
      d.querySelector('summary').click(); return { initial, opened:d.open };
    })()`);
    assert.deepEqual(details, { initial: false, opened: true });
    fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify(results, null, 2));
    for (const row of results) assert.ok(fs.statSync(path.join(output, `${row.language}-${row.width}-${row.zoom}-header.png`)).size > 0);
    assert.ok(fs.statSync(path.join(output, 'results.json')).size > 0);
    console.log(`PASS: ${results.length} Setup header layouts; native language keyboard controls, persistence and optional disclosure.`);
  } finally {
    win?.destroy();
    await server.close();
  }
  app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
