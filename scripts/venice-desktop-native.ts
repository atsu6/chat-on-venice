/** Opt-in real native observation of this script's synthetic window only; no Venice traffic. */
import { app, systemPreferences } from 'electron';
import { strict as assert } from 'node:assert';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { defaultConfig, initConfigPath, saveConfig } from '../src/main/config.js';
import { initDurableStore } from '../src/main/durable.js';
import { initSessionStore, createSession } from '../src/main/session/store.js';
import { initSecretsPath } from '../src/main/secrets.js';
import { listWindows } from '../src/main/computer/index.js';
import { veniceToolGateway } from '../src/main/venice-tool-gateway.js';

const output = path.resolve('.tmp/venice-desktop-native');
app.setPath('userData', path.join(output, 'profile'));
app.disableHardwareAcceleration();
let fixture: ChildProcess | undefined;
const closeFixture = async (): Promise<void> => { if (!fixture) return; await fs.writeFile(path.join(output, 'fixture', 'close'), 'close'); await new Promise(resolve => { fixture!.once('exit', resolve); setTimeout(resolve, 3000).unref(); }); };
app.whenReady().then(async () => {
  await fs.mkdir(output, { recursive: true });
  const access = { accessibility: systemPreferences.isTrustedAccessibilityClient(false), screen: systemPreferences.getMediaAccessStatus('screen') };
  console.log(JSON.stringify({ access, realVeniceSends: 0 }));
  initConfigPath(output); initSessionStore(output); initDurableStore(output); initSecretsPath(output);
  await saveConfig({ ...defaultConfig(), capabilities: { ...defaultConfig().capabilities, screen: true }, roots: [{ name: 'synthetic', path: output }] });
  const session = await createSession({ title: 'Synthetic Desktop observation owner' });
  const fixtureDir = path.join(output, 'fixture'); await fs.mkdir(fixtureDir, { recursive: true }); await fs.rm(path.join(fixtureDir, 'close'), { force: true });
  // Native Desktop deliberately excludes its own process. Use the existing separate, inert fixture.
  fixture = spawn(process.execPath, [path.resolve('test/fixtures/desktop-capture-window.cjs')], { env: { ...process.env, COS_DESKTOP_FIXTURE_DIR: fixtureDir }, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise<void>((resolve, reject) => {
    let text = ''; const timer = setTimeout(() => reject(new Error('Synthetic fixture did not become ready.')), 10000);
    fixture!.stdout!.on('data', chunk => { text += chunk; if (text.includes('COS_DESKTOP_FIXTURE:')) { clearTimeout(timer); resolve(); } });
    fixture!.once('error', reject); fixture!.once('exit', code => { clearTimeout(timer); reject(new Error(`Synthetic fixture exited: ${code}`)); });
  });
  await new Promise(resolve => setTimeout(resolve, 1000));
  const windows = await listWindows();
  const target = windows.windows.find(row => row.title === 'CoS owned desktop fixture 0');
  assert(target, 'The synthetic window must be identified exactly; never capture another window.');
  const sender = { browserId: 'a'.repeat(32), tabId: 7, documentId: 'synthetic-native-document' };
  const grant = await veniceToolGateway.grant(session.id, [output], sender, false, false, false, true);
  const request = { runId: grant.runId, callId: randomUUID(), surface: 'desktop' as const, tool: 'observe', args: { what: 'window', window: target.id, screenshot: true, max_width: 640 } };
  const response = await veniceToolGateway.call(request, sender);
  const result = response.result as { isError?: boolean; content?: Array<{ type: string; text?: string; data?: string }> } | undefined;
  const text = result?.content?.filter(part => part.type === 'text').map(part => part.text).join('\n') ?? '';
  const image = result?.content?.find(part => part.type === 'image');
  await fs.writeFile(path.join(output, 'result.json'), JSON.stringify({ access, request, state: response.state, error: response.error, isError: result?.isError, text, imageBytes: image?.data ? Buffer.byteLength(image.data, 'base64') : 0 }, null, 2));
  assert.equal(response.state, 'completed'); assert.notEqual(result?.isError, true, text);
  assert(text.includes('Fixture text') && text.includes('Fixture action'), 'Native AX must expose both synthetic controls.');
  assert(image?.data, 'Native screenshot required; BrowserWindow.capturePage is not a substitute.');
  const png = Buffer.from(image.data, 'base64'); assert(png.length > 0);
  await fs.writeFile(path.join(output, 'observation.png'), png);
  assert.deepEqual(await veniceToolGateway.call(request, sender), response, 'Same call replays without recapture.');
  veniceToolGateway.revoke(grant.runId);
  assert.equal((await veniceToolGateway.call({ ...request, callId: randomUUID() }, sender)).error, 'RUN_REVOKED');
  await veniceToolGateway.stop();
  console.log(JSON.stringify({ passed: true, nativeAX: true, nativeScreenshot: true, output, bytes: png.length, realVeniceSends: 0 }));
  await closeFixture(); app.quit();
}).catch(async error => { console.error(error); await closeFixture(); await veniceToolGateway.stop(); app.exit(1); });
