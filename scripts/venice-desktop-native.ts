/** Opt-in real native observation of this script's synthetic window only; no Venice traffic. */
import { app, systemPreferences } from 'electron';
import { strict as assert } from 'node:assert';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { defaultConfig, initConfigPath, saveConfig } from '../src/main/config.js';
import { initDurableStore } from '../src/main/durable.js';
import { initSessionStore, createSession, readEvents } from '../src/main/session/store.js';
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
  // One real local chain over synthetic files, then the same owned window. No model stubs count as recognition.
  const folder = path.join(output, 'mvp'); await fs.mkdir(folder, { recursive: true });
  await fs.writeFile(path.join(folder, 'source.txt'), 'TARGET=42\n');
  await fs.rm(path.join(folder, 'result.txt'), { force: true });
  const chain = await veniceToolGateway.grant(session.id, [output], sender, true, true, true, true);
  const calls: string[] = [];
  const core = async (tool: string, args: Record<string, unknown>): Promise<{ content?: Array<{text?: string}>; structuredContent?: Record<string, unknown> }> => {
    const response = await veniceToolGateway.call({ runId: chain.runId, callId: randomUUID(), surface: 'core', tool, args }, sender);
    assert.equal(response.state, 'completed'); assert(!response.error, response.error);
    const result = response.result as { isError?: boolean; content?: Array<{text?: string}>; structuredContent?: Record<string, unknown> };
    assert.notEqual(result.isError, true, JSON.stringify(result)); calls.push(tool); return result;
  };
  const reading = await core('read', {paths: ['/synthetic/mvp/source.txt']}); assert(JSON.stringify(reading).includes('TARGET=42'));
  const finding = await core('find', {query: 'TARGET=', path: '/synthetic/mvp'}); assert.equal(finding.structuredContent?.count, 1);
  await core('apply_patch', {patch: '*** Begin Patch\n*** Add File: /synthetic/mvp/result.txt\n+RESULT=42\n*** End Patch'});
  const node = process.env.VENICE_NATIVE_TEST_NODE; assert(node, 'Launch via verify-venice-desktop-native.mjs to select the pinned Node.');
  const program = `const fs=require('node:fs'); if(fs.readFileSync('mvp/result.txt','utf8')!=='RESULT=42\\n')process.exit(2); process.stdout.write('validated\\n')`;
  const checking = await core('exec_command', {cmd: `${JSON.stringify(node)} -e ${JSON.stringify(program)}`, yield_time_ms: 1000}); assert.equal(checking.structuredContent?.exitCode, 0); assert.equal(checking.structuredContent?.stdout, 'validated\n');
  const observing = await veniceToolGateway.call({ ...request, runId: chain.runId, callId: randomUUID() }, sender);
  assert.equal(observing.state, 'completed'); assert.equal((observing.result as {isError?: boolean}).isError, undefined); calls.push('observe');
  await veniceToolGateway.runEvent({ runId: chain.runId, event: { type: 'completed', message: 'Synthetic local chain validated.' } }, sender);
  veniceToolGateway.revoke(chain.runId);
  assert.equal((await veniceToolGateway.call({ ...request, runId: chain.runId, callId: randomUUID() }, sender)).error, 'RUN_REVOKED');
  assert.equal(await fs.readFile(path.join(folder, 'result.txt'), 'utf8'), 'RESULT=42\n');
  const history = (await readEvents(session.id, { limit: 100 })).filter(row => row.kind === 'tool_call');
  assert.equal(history.length, 6); assert(history.every(row => row.kind === 'tool_call' && row.call.attribution === 'host_admitted'));
  await fs.writeFile(path.join(output, 'chain.json'), JSON.stringify({ calls, result: 'RESULT=42', canonicalHistory: history.length, revoked: true, realVeniceSends: 0 }, null, 2));
  // Exercise real pipes and run-owned Stop, not only synthetic UI process snapshots.
  const interactiveFile = path.join(folder, 'process-fixture.cjs');
  await fs.writeFile(interactiveFile, `
    if (process.argv[2] === 'hold') {
      process.stdout.write('pid=' + process.pid + '\\n');
      setInterval(() => {}, 1000);
    } else {
      process.stdin.setEncoding('utf8');
      process.stdin.once('data', text => {
        process.stdout.write('received:' + text, () => process.stderr.write('diagnostic\\n', () => process.exit(0)));
      });
      process.stdout.write('ready\\n');
    }
  `);
  const invoke = async (runId: string, tool: string, args: Record<string, unknown>, callId = randomUUID()) => {
    const request = { runId, callId, surface: 'core' as const, tool, args };
    const response = await veniceToolGateway.call(request, sender);
    assert.equal(response.state, 'completed'); assert(!response.error, response.error);
    const result = response.result as { isError?: boolean; structuredContent?: import('../src/shared/venice-integration.js').VeniceExecOutput };
    assert.notEqual(result.isError, true, JSON.stringify(result)); assert(result.structuredContent);
    return { request, response, output: result.structuredContent };
  };
  const shellGrant = () => veniceToolGateway.grant(session.id, [output], sender, false, true);
  const start = (runId: string, mode: string, stdin = false) => invoke(runId, 'exec_command', {
    cmd: `${JSON.stringify(node)} ${JSON.stringify(interactiveFile)} ${mode}`, login: false,
    stdin_open: stdin, yield_time_ms: 1000
  });
  const inputRun = await shellGrant();
  assert.equal(inputRun.write, undefined); assert.equal(inputRun.screen, undefined);
  const started = await start(inputRun.runId, 'input', true);
  assert.equal(started.output.running, true); assert.equal(started.output.stdout, 'ready\n');
  const processId = started.output.processId; assert.equal(typeof processId, 'number');
  const poll = await invoke(inputRun.runId, 'write_stdin', { session_id: processId, chars: '', yield_time_ms: 250 });
  assert.equal(poll.output.running, true); assert.equal(poll.output.stdout, 'ready\n'); assert.equal(poll.output.stderr, '');
  const input = await invoke(inputRun.runId, 'write_stdin', { session_id: processId, chars: 'synthetic-stdin\n', yield_time_ms: 1000 });
  assert.equal(input.output.running, false); assert.equal(input.output.exitCode, 0);
  assert.equal(input.output.stdout, 'ready\nreceived:synthetic-stdin\n'); assert.equal(input.output.stderr, 'diagnostic\n');
  assert.deepEqual(await veniceToolGateway.call(input.request, sender), input.response, 'Replay must not deliver stdin twice.');
  await veniceToolGateway.runEvent({ runId: inputRun.runId, event: { type: 'completed', message: 'Synthetic stdin and empty poll validated.' } }, sender);
  veniceToolGateway.revoke(inputRun.runId);
  const ownerA = await shellGrant(), ownerB = await shellGrant();
  const a = await start(ownerA.runId, 'hold'), b = await start(ownerB.runId, 'hold');
  const ownedPid = (stdout: string) => { const match = /^pid=(\d+)\n$/.exec(stdout); assert(match, stdout); return Number(match[1]); };
  const pidA = ownedPid(a.output.stdout), pidB = ownedPid(b.output.stdout); assert.notEqual(pidA, pidB);
  const alive = (pid: number): boolean => {
    try { process.kill(pid, 0); return true; }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ESRCH') return false; throw error; }
  };
  const exited = async (pid: number) => {
    const deadline = Date.now() + 5000;
    while (alive(pid) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 25));
    assert.equal(alive(pid), false, 'The owned process must actually exit after Stop.');
  };
  assert(alive(pidA) && alive(pidB)); veniceToolGateway.revoke(ownerA.runId); await veniceToolGateway.waitForRevocation();
  await exited(pidA); assert(alive(pidB), 'Stopping A must not stop B.');
  assert.equal((await veniceToolGateway.call({ runId: ownerA.runId, callId: randomUUID(), surface: 'core', tool: 'write_stdin', args: { session_id: a.output.processId } }, sender)).error, 'RUN_REVOKED');
  veniceToolGateway.revoke(ownerB.runId); await veniceToolGateway.waitForRevocation(); await exited(pidB);
  const finalHistory = (await readEvents(session.id, { limit: 100 })).filter(row => row.kind === 'tool_call');
  assert.equal(finalHistory.length, 11); assert(finalHistory.every(row => row.kind === 'tool_call' && row.call.attribution === 'host_admitted'));
  await fs.writeFile(path.join(output, 'process-lifecycle.json'), JSON.stringify({ stdin: true, emptyPoll: true,
    sameCallReplay: true, stdoutStderrSeparate: true, stopAExited: true, ownerBSurvived: true, stopBExited: true,
    revokedCallRefused: true, canonicalToolCalls: finalHistory.length, realVeniceSends: 0 }, null, 2));
  await veniceToolGateway.stop();
  console.log(JSON.stringify({ passed: true, nativeAX: true, nativeScreenshot: true, output, bytes: png.length, realVeniceSends: 0 }));
  await closeFixture(); app.quit();
}).catch(async error => { console.error(error); await closeFixture(); await veniceToolGateway.stop(); app.exit(1); });
