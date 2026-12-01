// Manual macOS acceptance against the actual package, not a replacement backend.
// Own profile and ephemeral bridge only. No Venice traffic, granted tools or native picker.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { _electron } = require('playwright');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'outputs/venice-packaged-frontdoor');
const executable = path.join(root, 'release/mac-arm64/Chat On Steroids.app/Contents/MacOS/Chat On Steroids');
assert.equal(process.platform, 'darwin');
assert.equal(process.arch, 'arm64');
assert(fs.existsSync(executable), 'Build the macOS arm64 package first');
fs.mkdirSync(output, { recursive: true });
const userData = fs.mkdtempSync(path.join(output, 'runtime-'));
const bundle = path.join(userData, 'seed.cjs');
require('esbuild').buildSync({
  stdin: { contents: `
    export {defaultConfig, initConfigPath, saveConfig} from './src/main/config.ts';
    export {initSessionStore, createSession, flushSessions} from './src/main/session/store.ts';
    export {APP_VERSION, BRIDGE_PROTOCOL} from './src/main/version.ts';
  `, resolveDir: root },
  outfile: bundle, bundle: true, platform: 'node', format: 'cjs', packages: 'external', logLevel: 'silent'
});

(async () => {
  const seed = require(bundle), config = seed.defaultConfig();
  config.roots = [];
  Object.assign(config.ui, {
    autoConnect: false, autoRefreshPlugins: false, sounds: false, turnNotifications: false,
    language: 'en', theme: 'light', lastSeenVersion: seed.APP_VERSION
  });
  assert.notEqual(config.ui.phonePush?.enabled, true);
  seed.initConfigPath(userData);
  await seed.saveConfig(config);
  seed.initSessionStore(userData);
  const owner = await seed.createSession({ title: 'Packaged guide acceptance' });
  await seed.flushSessions();
  const env = { ...process.env, CLF_BRIDGE_PORTS: '0', COS_DEV_BRAND: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  const evidence = { version: seed.APP_VERSION, userData, runtimes: [], errors: [], artifacts: [] };
  let app, page, base, headers, logOffset = 0;

  async function launch() {
    const appLog = path.join(userData, 'app.log');
    logOffset = fs.existsSync(appLog) ? fs.statSync(appLog).size : 0;
    app = await _electron.launch({
      executablePath: executable, args: [`--user-data-dir=${userData}`, '--lang=en-US'],
      cwd: root, env, chromiumSandbox: true, timeout: 30000
    });
    const child = app.process();
    const log = data => fs.appendFileSync(path.join(userData, 'process.log'), data);
    child.stdout?.on('data', log);
    child.stderr?.on('data', log);
    const runtime = await app.evaluate(({ app }) => ({
      packaged: app.isPackaged, userData: app.getPath('userData'),
      appPath: app.getAppPath(), resourcesPath: process.resourcesPath,
      ready: app.isReady(), args: process.argv
    }));
    assert.equal(runtime.packaged, true);
    assert.equal(runtime.ready, true);
    assert.equal(runtime.userData, userData);
    assert.equal(runtime.appPath, path.resolve(executable, '../../Resources/app.asar'));
    assert(!runtime.args.includes('--no-sandbox'));
    evidence.runtimes.push({ ...runtime, args: undefined, pid: child.pid });
    page = await app.firstWindow();
    page.setDefaultTimeout(15000);
    page.on('pageerror', error => evidence.errors.push(error.message));
    await page.waitForURL(url => url.pathname.endsWith('/app.asar/out/renderer/index.html'));
    await page.waitForFunction(() => document.documentElement.dataset.chatProvider === 'venice' &&
      document.getElementById('veniceWorkspaceTitle').textContent.length > 0);
    const state = await page.evaluate(() => window.api.getState());
    assert.equal(state.ok, true);
    assert.equal(state.data.chatProvider, 'venice');
    assert.deepEqual(state.data.update, { current: seed.APP_VERSION, latest: null, stage: 'idle', error: null, checkedAt: null });
    assert(state.data.bridge.running && state.data.bridge.port > 0);
    assert(![8765, 8766].includes(state.data.bridge.port));
    base = `http://127.0.0.1:${state.data.bridge.port}`;
    // Pair only this fresh local profile. Never print or persist its bearer token.
    headers = {
      'content-type': 'application/json', 'x-extension-protocol': String(seed.BRIDGE_PROTOCOL),
      'x-extension-browser': 'a'.repeat(32)
    };
    const response = await fetch(base + '/pair', {
      method: 'POST', headers, body: JSON.stringify({ reuse: true }), signal: AbortSignal.timeout(15000)
    });
    assert.equal(response.status, 200);
    const { token } = await response.json();
    assert.equal(typeof token, 'string');
    headers.authorization = `Bearer ${token}`;
    evidence.runtimes.at(-1).bridgePort = state.data.bridge.port;
  }

  async function activeRuns() {
    const reply = await page.evaluate(() => window.api.veniceActiveRuns());
    assert.equal(reply.ok, true);
    return reply.data;
  }

  async function capture(name) {
    await page.evaluate(async () => {
      await document.fonts.ready;
      for (const animation of document.getAnimations()) {
        if (animation.effect?.getComputedTiming().iterations !== Infinity) animation.finish();
      }
    });
    const file = path.join(userData, name + '.png');
    // Page screenshots crop Electron's base zoom on this Mac. Capture the real native window.
    const observed = JSON.parse(execFileSync('agent-desktop', ['list-windows', '--app', 'Chat On Steroids'], { encoding: 'utf8' }));
    assert.equal(observed.ok, true);
    const windows = observed.data.filter(window => window.pid === app.process().pid && window.accessible);
    assert.equal(windows.length, 1, 'Exactly one window must belong to this package PID');
    const captured = JSON.parse(execFileSync('agent-desktop', ['screenshot', '--window-id', windows[0].id, file], { encoding: 'utf8' }));
    assert.equal(captured.ok, true);
    assert.equal(captured.data.path, file);
    assert(fs.statSync(file).size > 0, file);
    evidence.artifacts.push({ path: file, bytes: fs.statSync(file).size });
    if (name.startsWith('guide-')) {
      const geometry = await page.evaluate(() => {
        const dialog = document.getElementById('veniceQuickStartDialog');
        const rect = dialog.getBoundingClientRect();
        return { viewport: { width: innerWidth, height: innerHeight },
          rect: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
          overflow: dialog.scrollWidth > dialog.clientWidth };
      });
      fs.writeFileSync(path.join(userData, name + '-geometry.json'), JSON.stringify(geometry, null, 2));
      const { rect, viewport } = geometry;
      assert(rect.left >= 0 && rect.right <= viewport.width && rect.top >= 0 && rect.bottom <= viewport.height,
        'Guide must fit the actual packaged viewport: ' + JSON.stringify(geometry));
      assert.equal(geometry.overflow, false);
    }
  }

  async function quit() {
    if (!app || app.process().exitCode !== null) return;
    const child = app.process();
    // Playwright's public close calls native app.quit() and detaches its inspector.
    // Leaving the inspector attached holds Node at "Waiting for the debugger to disconnect".
    await app.close();
    app = undefined;
    assert.equal(child.exitCode, 0);
    const log = fs.readFileSync(path.join(userData, 'app.log')).subarray(logOffset).toString();
    assert(log.includes('shutdown sequence complete'));
    evidence.runtimes.at(-1).ordinaryShutdown = true;
  }

  const deadline = setTimeout(() => {
    console.error('FAIL: package acceptance exceeded five minutes');
    void quit().finally(() => process.exit(1));
  }, 5 * 60000);
  deadline.unref();
  try {
    await launch();
    if (await page.locator('#backToChat').isVisible()) await page.locator('#backToChat').click();
    await page.locator(`#sessionList [data-id="${owner.id}"]`).click();
    await page.waitForFunction(() => document.querySelector('[data-panel="chat"]').classList.contains('is-active'));
    assert.equal(await page.title(), 'Chat On Venice (dev)');
    const window = await app.browserWindow(page);
    assert.equal(await window.evaluate(win => win.getTitle()), 'Chat On Venice (dev)');
    assert.deepEqual(await activeRuns(), []);
    await page.locator('#veniceQuickStart').click();
    assert.equal(await page.locator('#veniceQuickStartDialog').evaluate(node => node.open), true);
    assert.equal(await page.locator('#veniceQuickStartDialog ol > li').count(), 3);
    await capture('guide-en-light');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'veniceQuickStart');
    await page.locator('#veniceQuickStart').click();
    await page.locator('#veniceGuideInstall').click();
    assert.equal(await page.locator('#extensionInstallDialog').evaluate(node => node.open), true);
    assert.equal(await page.locator('#extensionInstallDialog #bridgeFolder').count(), 1);
    await capture('extension-install');
    await page.locator('#extensionInstallClose').click();
    assert.deepEqual(await activeRuns(), []);

    // Real HTTP request -> native main-frame IPC -> real denial. No tool is admitted.
    const pending = fetch(base + '/venice/grant/request', {
      method: 'POST', headers, signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        sender: { tabId: 77, documentId: 'synthetic-package-guide' }, requestId: randomUUID(),
        tools: ['core/read', 'core/find'], instructionSummary: 'Synthetic acceptance: deny without selecting a folder.',
        tabUrl: 'https://venice.ai/chat/synthetic-package-guide' // Metadata only, never fetched.
      })
    });
    pending.catch(() => {});
    await page.locator('#veniceGrantDialog[open]').waitFor();
    assert.equal(await page.locator('#veniceGrantAllow').isDisabled(), true);
    assert.equal(await page.locator('#veniceGrantRoots li').count(), 0);
    for (const id of ['veniceGrantWrite', 'veniceGrantShell', 'veniceGrantScreen']) {
      assert.equal(await page.locator('#' + id).isChecked(), false);
    }
    await capture('approval-defaults');
    await page.locator('#veniceGrantDeny').click();
    const response = await pending;
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { error: 'ファイルの読み取りを許可しませんでした。' });
    assert.deepEqual(await activeRuns(), []);
    evidence.denial = { noRoots: true, allowDisabled: true, optionalScopesOff: true, liveGrants: 0 };
    const sourceOnly = 'This Venice build is updated from its source checkout. Chat On Steroids releases do not update it.';
    for (const method of ['downloadUpdate', 'installUpdate', 'updateAll']) {
      const refused = await page.evaluate(method => window.api[method](), method);
      assert.deepEqual(refused, { ok: false, error: sourceOnly });
    }
    assert.deepEqual(await page.evaluate(() => window.api.refreshUpdate()), { ok: true, data: true });
    const unchanged = await page.evaluate(() => window.api.getState());
    assert.equal(unchanged.data.update.checkedAt, null);
    evidence.sourceUpdates = { downloadRefused: true, installRefused: true, updateAllRefused: true, noReleaseCheck: true };


    await page.locator('#workspaceSettings').click();
    await page.locator('[data-tab="activity"]').click();
    assert.equal(await page.locator('#veniceUpdatePolicy').isVisible(), true);
    assert.equal(await page.locator('#veniceUpdatePolicy').textContent(), sourceOnly);
    for (const id of ['updateNotice', 'updateGet', 'updateInstall', 'installUpdate', 'updateReadinessCard']) {
      assert.equal(await page.locator('#' + id).isVisible(), false);
    }
    const policyFontSize = await page.locator('#veniceUpdatePolicy').evaluate(node => parseFloat(getComputedStyle(node).fontSize));
    assert(policyFontSize >= 14, 'Update instructions must remain readable: ' + policyFontSize);
    await capture('source-update-policy-en');
    await page.locator('[data-tab="appearance"]').click();
    await page.locator('#uiLanguage').selectOption('ja');
    await page.locator('#appearanceTheme').selectOption('dark');
    await page.locator('[data-tab="activity"]').click();
    assert.equal(await page.locator('#veniceUpdatePolicy').textContent(), 'このVenice版はソースから手動で更新します。通常版Chat On Steroidsの更新は適用しません。');
    const policy = await page.locator('#veniceUpdatePolicy').evaluate(node => {
      const rect = node.getBoundingClientRect();
      return { fontSize: parseFloat(getComputedStyle(node).fontSize), inside: rect.left >= 0 && rect.right <= innerWidth, overflow: node.scrollWidth > node.clientWidth };
    });
    assert(policy.fontSize >= 14); assert.equal(policy.inside, true); assert.equal(policy.overflow, false);
    evidence.sourceUpdates.fontSize = policy.fontSize;
    await capture('source-update-policy-ja');
    await page.locator('#backToChat').click();
    await page.locator('#veniceQuickStart').click();
    await page.waitForFunction(() => document.getElementById('veniceQuickStartTitle').textContent === 'Veniceで作業を始める');
    await capture('guide-ja-dark');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'veniceQuickStart');
    await quit();

    await launch();
    assert.deepEqual(await activeRuns(), []);
    const retained = await page.evaluate(id => window.api.getSession(id), owner.id);
    assert.equal(retained.ok, true);
    assert.equal(retained.data.summary.title, owner.title);
    if (await page.locator('#backToChat').isVisible()) await page.locator('#backToChat').click();
    await page.locator('#veniceQuickStart').click();
    await page.waitForFunction(() => document.getElementById('veniceQuickStartTitle').textContent === 'Veniceで作業を始める');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
    await capture('guide-restart-ja-dark');
    evidence.restart = { sessionRetained: true, language: 'ja', theme: 'dark', liveGrants: 0 };
    await quit();
    assert.deepEqual(evidence.errors, []);
    assert.equal(evidence.artifacts.length, 7);
    for (const artifact of evidence.artifacts) assert(fs.statSync(artifact.path).size > 0);
    const result = path.join(userData, 'result.json');
    fs.writeFileSync(result, JSON.stringify(evidence, null, 2));
    assert(fs.statSync(result).size > 0);
    console.log('PASS: packaged guide, native denial, source-only update policy and persisted ja/dark preferences. ' + result);
  } catch (error) {
    fs.writeFileSync(path.join(userData, 'failure.json'), JSON.stringify({ error: String(error) }, null, 2));
    throw error;
  } finally {
    clearTimeout(deadline);
    await quit();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
