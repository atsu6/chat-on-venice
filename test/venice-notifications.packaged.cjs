// Manual macOS acceptance through the unmodified packaged main and authenticated loopback bridge.
// No provider traffic, file tools, approval bypass or synthetic notification click.
const { spawn, spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs'), path = require('node:path'), readline = require('node:readline');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..'), output = path.join(root, 'outputs/venice-notifications-packaged');
const executable = path.join(root, 'release/mac-arm64/Chat On Steroids.app/Contents/MacOS/Chat On Steroids');
assert.equal(process.platform, 'darwin'); assert.equal(process.arch, 'arm64'); assert.ok(fs.existsSync(executable), 'Build the arm64 package first');
fs.mkdirSync(output, { recursive: true });
const userData = fs.mkdtempSync(path.join(output, 'runtime-')), bundle = path.join(output, 'seed.cjs');
require('esbuild').buildSync({ stdin: { contents: `
  export {defaultConfig, initConfigPath, saveConfig} from './src/main/config.ts';
  export {initSessionStore, createSession, flushSessions} from './src/main/session/store.ts';
  export {APP_VERSION, BRIDGE_PROTOCOL} from './src/main/version.ts';
`, resolveDir: root }, outfile: bundle, bundle: true, platform: 'node', format: 'cjs', packages: 'external', logLevel: 'silent' });

(async () => {
  const seed = require(bundle), config = seed.defaultConfig();
  config.roots = []; Object.assign(config.ui, { autoConnect: false, autoRefreshPlugins: false, sounds: false, language: 'en', theme: 'light', lastSeenVersion: seed.APP_VERSION });
  assert.notEqual(config.ui.phonePush?.enabled, true);
  seed.initConfigPath(userData); await seed.saveConfig(config); seed.initSessionStore(userData);
  const owner = await seed.createSession({ title: 'Packaged notification owner A' }); await seed.flushSessions();
  const env = { ...process.env, CLF_DEBUG: '1', CLF_BRIDGE_PORTS: '0', COS_DEV_BRAND: '1' }; delete env.ELECTRON_RUN_AS_NODE;
  // Debugging is loopback-only and belongs to this synthetic profile, never the normal app.
  const child = spawn(executable, [`--user-data-dir=${userData}`, '--lang=en-US', '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '', stopped = false, exited = false, requested = false, accepted = false, request;
  const manifest = { pid: child.pid, userData, ownerSessionId: owner.id, title: owner.title, bridgePort: null };
  const nativeWindow = () => {
    const result = spawnSync('agent-desktop', ['list-windows', '--app', 'Chat On Steroids'], { encoding: 'utf8' });
    assert.equal(result.status, 0); const observed = JSON.parse(result.stdout); assert.equal(observed.ok, true);
    const windows = observed.data.filter(window => window.pid === child.pid); assert.equal(windows.length, 1);
    return windows[0];
  };
  const writeManifest = () => fs.writeFileSync(path.join(output, 'runtime-check.json'), JSON.stringify(manifest, null, 2));
  writeManifest();
  const record = data => { log += data; fs.appendFileSync(path.join(userData, 'process.log'), data); };
  child.stdout.on('data', record); child.stderr.on('data', record);
  const exit = new Promise(resolve => child.once('exit', (code, signal) => { exited = true; resolve({ code, signal }); }));
  async function stop() {
    if (stopped) return; stopped = true;
    if (request) await fetch(`http://127.0.0.1:${manifest.bridgePort}/venice/grant/revoke`, request.revoke).catch(() => {});
    if (!exited) child.kill('SIGTERM');
    let timer;
    await Promise.race([exit, new Promise(resolve => { timer = setTimeout(() => { if (!exited) child.kill('SIGKILL'); resolve(); }, 5000); })]);
    clearTimeout(timer);
  }
  const lifetime = setTimeout(() => { void stop().finally(() => process.exit(1)); }, 10 * 60_000);
  process.once('SIGINT', () => { void stop().finally(() => process.exit(1)); });
  process.once('SIGTERM', () => { void stop().finally(() => process.exit(1)); });
  try {
    const deadline = Date.now() + 15_000;
    while (!log.includes('[info] renderer state ready') || !/bridge listening on 127\.0\.0\.1:(\d+)/.test(log)) {
      assert.equal(exited, false, 'Packaged app exited before readiness'); assert.ok(Date.now() < deadline, 'Packaged app did not become ready in 15 seconds');
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    manifest.bridgePort = Number(log.match(/bridge listening on 127\.0\.0\.1:(\d+)/)[1]); writeManifest();
    const base = `http://127.0.0.1:${manifest.bridgePort}`, headers = { 'content-type': 'application/json', 'x-extension-protocol': String(seed.BRIDGE_PROTOCOL), 'x-extension-browser': 'a'.repeat(32) };
    const hello = await (await fetch(`${base}/hello`)).json(); assert.equal(hello.paired, false); assert.equal(hello.version, seed.APP_VERSION);
    const pair = await fetch(`${base}/pair`, { method: 'POST', headers, body: JSON.stringify({ reuse: true }) });
    assert.equal(pair.status, 200, 'Isolated package pairing failed'); const { token } = await pair.json(); assert.equal(typeof token, 'string');
    headers.authorization = `Bearer ${token}`; // Only this fresh test profile; never print or persist its token.
    const portFile = path.join(userData, 'DevToolsActivePort'); assert.ok(fs.existsSync(portFile));
    const cdpPort = Number(fs.readFileSync(portFile, 'utf8').split('\n')[0]); assert.ok(cdpPort > 0 && cdpPort <= 65535);
    const browser = await require('playwright').chromium.connectOverCDP(`http://127.0.0.1:${cdpPort}`);
    const pages = browser.contexts().flatMap(context => context.pages()).filter(page => page.url().startsWith('file:'));
    assert.equal(pages.length, 1); const page = pages[0];
    fs.writeFileSync(path.join(userData, 'initial-ui.txt'), await page.locator('body').innerText());
    if (await page.locator('#backToChat').isVisible()) await page.locator('#backToChat').click();
    await page.locator(`#sessionList [data-id="${owner.id}"]`).click();
    await page.locator(`#sessionList [data-id="${owner.id}"] [aria-current="true"]`).waitFor();
    await page.locator('#workspaceSettings').click();
    await page.waitForFunction(() => document.querySelector('.app').dataset.screen === 'settings');
    await page.screenshot({ path: path.join(userData, 'before.png') });
    console.log(JSON.stringify({ ready: true, ...manifest }));
    console.log('The isolated package is on Settings. Focus another app, then type request to publish one pending-approval notification; type stop to finish.');
    const input = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
    for await (const line of input) {
      if (line.trim() === 'stop') break;
      if (line.trim() !== 'request' || requested) continue;
      requested = true;
      // Check OS focus immediately before publication, not the CDP document's focus flag.
      const before = nativeWindow(); assert.equal(before.is_focused, false, 'Leave the test package unfocused before publishing');
      fs.writeFileSync(path.join(userData, 'before-window.json'), JSON.stringify(before, null, 2));
      const sender = { tabId: 77, documentId: 'synthetic-packaged-notification' };
      request = { revoke: { method: 'POST', headers, body: JSON.stringify({ sender }) } };
      const approval = fetch(`${base}/venice/grant/request`, { method: 'POST', headers, body: JSON.stringify({ sender, requestId: randomUUID(),
        tools: ['core/read'], instructionSummary: 'Synthetic packaged notification check. No tools will run.', tabUrl: 'https://venice.ai/chat/synthetic-notification-check' }) })
        .then(async response => {
          const data = await response.json();
          fs.writeFileSync(path.join(userData, 'approval-response.json'), JSON.stringify({ status: response.status, data }, null, 2));
          assert.equal(response.status, 200); assert.equal(typeof data.error, 'string', 'This check must never approve folder access');
          console.log('Pending request closed without granting folder access.');
        });
      void approval.catch(() => {});
      console.log('One approval request sent through the packaged bridge. Observe the real OS notification and click it; no PASS is inferred from HTTP delivery.');
      // No click, IPC invocation or focus command is sent by this script during this wait.
      await Promise.race([
        page.waitForFunction(id => document.querySelector('.app').dataset.screen === 'chat' &&
          document.querySelector('#veniceGrantDialog').open && document.querySelector('#veniceGrantSession').textContent.includes(id), owner.id, { timeout: 90_000 }),
        approval.then(() => { throw new Error('The approval request ended before a native interaction was verified'); })
      ]);
      const shown = nativeWindow(), activation = { focused: shown.is_focused, visible: shown.visible, minimized: shown.minimized, windowId: shown.id };
      assert.equal(activation.focused, true); assert.equal(activation.visible, true); assert.equal(activation.minimized, false);
      assert.equal(await page.locator('#veniceGrantWrite').isChecked(), false); assert.equal(await page.locator('#veniceGrantShell').isChecked(), false);
      assert.equal(await page.locator('#veniceGrantAllow').isDisabled(), true);
      await page.screenshot({ path: path.join(userData, 'after.png') });
      await page.locator('#veniceGrantDeny').click(); await approval;
      const evidence = { packagedMainValidated: true, activation, targetSessionId: owner.id, source: 'Operator OS click after an authenticated pending approval', folderAccessGranted: false };
      for (const name of ['before.png', 'after.png', 'approval-response.json']) assert.ok(fs.statSync(path.join(userData, name)).size > 0);
      fs.writeFileSync(path.join(userData, 'result.json'), JSON.stringify(evidence, null, 2));
      accepted = true;
      console.log('PASS packaged native interaction, focus and pending approval selection; folder access remains denied.');
      break;
    }
    input.close();
    assert.equal(accepted, true, 'No native interaction was verified');
  } catch (error) {
    fs.writeFileSync(path.join(userData, 'result.json'), JSON.stringify({ packagedMainValidated: false, failure: String(error) }, null, 2));
    throw error;
  } finally { clearTimeout(lifetime); await stop(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
