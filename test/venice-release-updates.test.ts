import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { makeTempDir, removeTempDir } from './helpers.js';
import { configureChatProvider } from '../src/main/chat-provider.js';
import { SOURCE_UPDATE_ONLY, usesReleaseUpdates } from '../src/shared/application-updates.js';
import { APP_VERSION } from '../src/main/version.js';

const h = vi.hoisted(() => ({ dir: '', spawn: vi.fn(() => ({ on: vi.fn(), unref: vi.fn() })),
  connect: vi.fn(), bridge: vi.fn(), refresh: vi.fn(), consume: vi.fn(), wake: vi.fn() }));
vi.mock('electron', () => ({ app: { getPath: () => h.dir, isPackaged: true, relaunch: vi.fn() } }));
vi.mock('node:child_process', () => ({ spawn: h.spawn, execFile: vi.fn() }));
vi.mock('../src/main/logger.js', () => ({ logInfo: vi.fn(), logWarn: vi.fn() }));
vi.mock('../src/main/bridge.js', () => ({ startBridge: h.bridge }));
vi.mock('../src/main/connection.js', () => ({ connect: h.connect, getStatus: () => ({ surfaces: [] }) }));
vi.mock('../src/main/plugin-refresh.js', () => ({ requestPluginRefreshes: h.refresh, consumeRequestedPluginRefreshStartup: h.consume }));
vi.mock('../src/main/browser-wake.js', () => ({ wakeBrowserWork: h.wake }));
import { applyStagedUpdate, checkForUpdates, checkForUpdatesIfStale, installingVersion,
  manualDownloadUrl, markInstallOnQuit, resetUpdateForTests, restoreUpdateHandoff, startUpdateChecks, updateStatus } from '../src/main/update.js';
import { resumeUpdateRefresh, updateAll } from '../src/main/update-all.js';
const realPlatform = process.platform;
let network = vi.fn<typeof fetch>();
beforeEach(async () => {
  configureChatProvider('chatgpt'); resetUpdateForTests(); vi.clearAllMocks();
  h.dir = await makeTempDir('venice-release-policy-');
  network = vi.fn<typeof fetch>().mockRejectedValue(new Error('Unexpected release request'));
  vi.stubGlobal('fetch', network);
});
afterEach(async () => {
  configureChatProvider('chatgpt'); resetUpdateForTests(); vi.useRealTimers(); vi.unstubAllGlobals();
  Object.defineProperty(process, 'platform', { value: realPlatform, configurable: true });
  await removeTempDir(h.dir);
});
const idle = () => ({ current: APP_VERSION, latest: null, stage: 'idle', error: null, checkedAt: null });

it('keeps release updates for legacy callers and disables only the Venice provider', () => {
  expect(usesReleaseUpdates(undefined)).toBe(true); expect(usesReleaseUpdates('chatgpt')).toBe(true);
  expect(usesReleaseUpdates('venice')).toBe(false);
  expect(manualDownloadUrl(null)).toBe('https://github.com/totec448-spec/chat-on-steroids/releases/latest');
});
it.each(['darwin', 'win32', 'linux'] as const)('does not fetch, stage or prune the release cache on Venice %s', async platform => {
  Object.defineProperty(process, 'platform', { value: platform, configurable: true });
  await fs.mkdir(path.join(h.dir, 'updates', '1.0.0'), { recursive: true });
  const old = path.join(h.dir, 'updates', '1.0.0', 'keep.txt'); await fs.writeFile(old, 'synthetic cache');
  configureChatProvider('venice');
  await checkForUpdates(); await checkForUpdatesIfStale(); await applyStagedUpdate();
  expect(network).not.toHaveBeenCalled(); expect(h.spawn).not.toHaveBeenCalled();
  expect(await fs.readFile(old, 'utf8')).toBe('synthetic cache'); expect(updateStatus()).toEqual(idle());
  expect(markInstallOnQuit()).toBe(false); expect(installingVersion()).toBeNull();
});
it('starts no timers and does not consume a previous installation handoff', async () => {
  const folder = path.join(h.dir, 'updates'); await fs.mkdir(folder);
  const file = path.join(folder, 'handoff.json'), bytes = '{"version":"99.0.0"}'; await fs.writeFile(file, bytes);
  configureChatProvider('venice'); vi.useFakeTimers();
  startUpdateChecks(); await restoreUpdateHandoff(); await vi.advanceTimersByTimeAsync(7 * 60 * 60_000);
  expect(vi.getTimerCount()).toBe(0); expect(network).not.toHaveBeenCalled();
  expect(await fs.readFile(file, 'utf8')).toBe(bytes); expect(updateStatus()).toEqual(idle());
});
it('refuses manual release URLs rather than redirecting to a fork release that was not checked', () => {
  configureChatProvider('venice');
  expect(() => manualDownloadUrl('99.0.0')).toThrow(SOURCE_UPDATE_ONLY);
});
it('refuses Update all before connection, consent, persistence, browser wake or quit', async () => {
  configureChatProvider('venice'); const quit = vi.fn(), open = vi.fn(), confirm = vi.fn();
  await expect(updateAll(quit, open, confirm)).rejects.toThrow(SOURCE_UPDATE_ONLY);
  for (const action of [network, h.connect, h.bridge, h.refresh, h.consume, h.wake, quit, open, confirm]) expect(action).not.toHaveBeenCalled();
});
it('does not consume or resume old update-owned ChatGPT connector work on Venice startup', async () => {
  configureChatProvider('venice'); await resumeUpdateRefresh();
  for (const action of [h.consume, h.bridge, h.connect, h.wake]) expect(action).not.toHaveBeenCalled();
});
it('retains the real release-check behavior for the original provider', async () => {
  network.mockResolvedValue(new Response(JSON.stringify({ tag_name: 'v' + APP_VERSION })));
  await checkForUpdates();
  expect(network).toHaveBeenCalledTimes(1);
  expect(String(network.mock.calls[0]![0])).toBe('https://api.github.com/repos/totec448-spec/chat-on-steroids/releases/latest');
  expect(updateStatus()).toMatchObject({ stage: 'idle', latest: null }); expect(updateStatus().checkedAt).toBeTypeOf('number');
});
it('will not hand an already verified CoS installer to the OS after selecting Venice', async () => {
  Object.defineProperty(process, 'platform', { value: 'win32', configurable: true });
  const bytes = 'synthetic installer, never execute', asset = `Chat-On-Steroids-Setup-${process.arch}.exe`;
  const digest = createHash('sha256').update(bytes).digest('hex'); // Required by the existing updater's staged-artifact integrity contract.
  network.mockImplementation(async input => {
    const url = String(input);
    return url.endsWith('/latest') ? new Response(JSON.stringify({ tag_name: 'v99.0.0' }))
      : url.endsWith('SHA256SUMS.txt') ? new Response(`${digest}  ${asset}\n`) : new Response(bytes);
  });
  await checkForUpdates(); expect(updateStatus().stage).toBe('ready'); expect(markInstallOnQuit()).toBe(true);
  configureChatProvider('venice'); expect(updateStatus()).toEqual(idle()); expect(installingVersion()).toBeNull();
  expect(markInstallOnQuit()).toBe(false); await applyStagedUpdate(); expect(h.spawn).not.toHaveBeenCalled();
});
it('drops a pending CoS release answer when its provider is no longer eligible', async () => {
  let release!: (r: Response) => void; network.mockImplementation(() => new Promise(resolve => { release = resolve; }));
  const work = checkForUpdates();
  await vi.waitFor(() => expect(network).toHaveBeenCalledTimes(1));
  configureChatProvider('venice'); release(new Response(JSON.stringify({ tag_name: 'v99.0.0' }))); await work;
  expect(network).toHaveBeenCalledTimes(1); expect(updateStatus()).toEqual(idle()); expect(h.spawn).not.toHaveBeenCalled();
});
