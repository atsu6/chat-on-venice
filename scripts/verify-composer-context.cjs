/** Current composer markup/CSS in offscreen Chromium; no installed app interaction. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
if (!process.versions.electron) {
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  const result = require('node:child_process').spawnSync(require('electron'), [__filename], { env, encoding: 'utf8', windowsHide: true });
  process.stdout.write(result.stdout || ''); process.stderr.write(result.stderr || '');
  process.exit(result.status ?? 1);
}
const { app, BrowserWindow } = require('electron');
const output = path.join(__dirname, '../outputs/composer-context');
app.setPath('userData', path.join(output, 'profile'));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1200, height: 800, webPreferences: { offscreen: true } });
  const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
  const composer = html.match(/<form class="composer"[\s\S]*?<\/form>/)[0];
  const css = fs.readFileSync(path.join(__dirname, '../src/renderer/styles.css'), 'utf8');
  fs.mkdirSync(output, { recursive: true });
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(`<style>${css}</style><div id="fixture" style="margin:250px 20px 0">${composer}</div>`));
  const results = await win.webContents.executeJavaScript(`(async () => {
    const fixture = document.getElementById('fixture');
    const rect = selector => document.querySelector(selector).getBoundingClientRect();
    const output = [];
    document.getElementById('contextMeter').classList.add('pinned');
    // 560px is below the narrowest real composer: the 640px minimum window leaves it about 600px wide.
    for (const width of [1000, 640, 560]) for (const images of [false, true]) {
      fixture.style.width = width + 'px';
      const attachments = document.getElementById('composerImages');
      attachments.hidden = !images;
      attachments.textContent = 'Example image'; attachments.style.height = '60px';
      await new Promise(resolve => requestAnimationFrame(resolve));
      const circle = rect('#contextMeterButton'), tooltip = rect('#contextMeterInfo'), input = rect('#chatInput'), send = rect('#chatSend'), composer = rect('#composer'), style = getComputedStyle(document.getElementById('composer'));
      // The picker is retired. The context ring now sits directly before Send, with no empty model track.
      const modelControls = ['modelMenu', 'composerModelLabel', 'composerReasoning', 'composerPowerChoices'].filter(id => document.getElementById(id));
      output.push({width, images, gap: send.left - circle.right, centerDifference: Math.abs((circle.top + circle.bottom - send.top - send.bottom) / 2),
        modelControls, sendRightInset: composer.right - send.right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth),
        tooltipEdgeDifference: Math.abs(tooltip.right - circle.right),
        tooltipInViewport: tooltip.left >= 0 && tooltip.right <= document.documentElement.clientWidth && tooltip.top >= 0 && tooltip.bottom <= document.documentElement.clientHeight,
        toolbarBelowInput: circle.top >= input.bottom, sendAligned: Math.abs((send.top + send.bottom - circle.top - circle.bottom) / 2) < 1, overflow: fixture.scrollWidth > fixture.clientWidth});
    }
    return output;
  })()`);
  for (const row of results) {
    // Keep the same tight spacing, optical alignment and visible dialog contract beside the retained Send control.
    assert.ok(row.gap >= 4 && row.gap <= 12, JSON.stringify(row));
    assert.ok(row.centerDifference < 1, 'Circle and Send share their vertical center');
    assert.deepEqual(row.modelControls, [], 'Retired model controls are not reintroduced');
    assert.ok(Math.abs(row.sendRightInset) < 1, 'Send ends at the composer padding, without an empty grid track');
    assert.ok(row.tooltipEdgeDifference < 1, 'Context dialog is right-aligned to the context circle');
    assert.equal(row.tooltipInViewport, true, 'Tooltip remains within the visible viewport');
    assert.equal(row.toolbarBelowInput, true);
    assert.equal(row.sendAligned, true);
    assert.equal(row.overflow, false);
  }
  fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify(results, null, 2) + '\n');
  const image = (await win.webContents.capturePage()).toPNG();
  assert.ok(image.length > 10000, 'Current composer capture is non-empty');
  fs.writeFileSync(path.join(output, 'composer-560-attachments.png'), image);
  console.log('Composer geometry passed at 1000/640/560px with/without attachments: ring beside Send, no retired model track, right-aligned visible context dialog.');
  win.destroy(); app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
