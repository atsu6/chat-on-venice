import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import type { VeniceRunAccess } from '../src/shared/venice-integration.js';
import type { AppApi } from '../src/preload/index.js';
let dom: JSDOM, controller: ReturnType<typeof import('../src/renderer/venice-run-access.js').createVeniceRunAccess>;
let api: Pick<AppApi, 'veniceActiveRuns' | 'veniceRevokeRun' | 'onVeniceRunsChanged'>;
let changed: () => void, rows: VeniceRunAccess[], host: HTMLElement, language: typeof import('../src/renderer/i18n.js').setLanguage;
const ok = <T>(data: T) => ({ ok: true as const, data });
const first: VeniceRunAccess = { runId: '11111111-1111-4111-8111-111111111111', sessionId: 'session-a', sessionTitle: 'Synthetic task A', instructionSummary: '<img src=x> inspect this fixture only', roots: ['/synthetic/日本語/long-folder'], tools: ['core/read', 'core/find', 'core/exec_command', 'core/write_stdin'], screenWindowTitle: null };
const second: VeniceRunAccess = { ...first, runId: '22222222-2222-4222-8222-222222222222', sessionId: 'session-b', sessionTitle: 'Synthetic task B', tools: ['core/read','desktop/observe'], screenWindowTitle: '<b>Fixture window</b>' };
const settle = async () => { await new Promise(resolve => setTimeout(resolve, 0)); };
const wait = (check: () => void) => vi.waitFor(check);
beforeEach(async () => {
  vi.resetModules(); dom = new JSDOM('<section id="access" hidden></section><button id="openVenice">Open Venice</button>', { url: 'https://synthetic.invalid/' });
  vi.stubGlobal('window', dom.window); vi.stubGlobal('document', dom.window.document);
  host = dom.window.document.getElementById('access')!; rows = structuredClone([first, second]);
  api = { veniceActiveRuns: vi.fn(async () => ok(structuredClone(rows))), veniceRevokeRun: vi.fn(async id => { rows = rows.filter(row => row.runId !== id); changed(); return ok({ revoked: true }); }), onVeniceRunsChanged: vi.fn(fn => { changed = fn; return vi.fn(); }) };
  const mod = await import('../src/renderer/venice-run-access.js'); language = (await import('../src/renderer/i18n.js')).setLanguage; language('en'); controller = mod.createVeniceRunAccess(host, api);
});
afterEach(() => { controller.dispose(); dom.window.close(); vi.unstubAllGlobals(); });

it('does nothing for the old provider and loads only when Venice is enabled', async () => {
  controller.setEnabled(false); await settle(); expect(api.veniceActiveRuns).not.toHaveBeenCalled(); expect(host.hidden).toBe(true);
  controller.setEnabled(true); await wait(() => expect(host.querySelectorAll('[data-run-id]')).toHaveLength(2)); expect(host.hidden).toBe(false);
  const disclosure = host.querySelector<HTMLDetailsElement>('.venice-access-disclosure')!; expect(disclosure.open).toBe(false); (disclosure.firstElementChild as HTMLElement).click(); expect(disclosure.open).toBe(true);
});
it('renders permission scopes and literal instructions/roots without interpreting markup', async () => {
  controller.setEnabled(true); await wait(() => expect(host.querySelectorAll('[data-run-id]')).toHaveLength(2));
  const a = host.querySelector(`[data-run-id="${first.runId}"]`)!;
  expect(a.textContent).toContain('Run commands'); expect(a.textContent).not.toContain('Write files');
  expect(a.textContent).toContain(first.instructionSummary); expect(a.textContent).toContain(first.roots[0]); expect(host.querySelector('img')).toBeNull();
  expect(a.querySelector('button')!.getAttribute('aria-label')).toContain(first.sessionTitle);
  expect(host.textContent).toContain('Desktop limited to this window: <b>Fixture window</b>'); expect(host.querySelector('b')).toBeNull();
});
it('revokes only the clicked task and keeps another task visible', async () => {
  controller.setEnabled(true); await wait(() => expect(host.querySelectorAll('[data-run-id]')).toHaveLength(2));
  (host.querySelector(`[data-run-id="${first.runId}"] button`) as HTMLButtonElement).click();
  await wait(() => expect(host.querySelectorAll('[data-run-id]')).toHaveLength(1));
  expect(api.veniceRevokeRun).toHaveBeenCalledExactlyOnceWith(first.runId); expect(host.textContent).toContain(second.sessionTitle);
});
it('keeps the clicked row disabled until the revoke IPC acknowledges, even if the live list is already empty', async () => {
  rows = [structuredClone(first)]; let finish!: (value: ReturnType<typeof ok<{revoked:boolean}>>) => void;
  vi.mocked(api.veniceRevokeRun).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  controller.setEnabled(true); await wait(() => expect(host.querySelector('button.venice-access-revoke')).not.toBeNull());
  const button = host.querySelector<HTMLButtonElement>('.venice-access-revoke')!; button.click(); rows = []; changed(); await settle();
  expect(button.disabled).toBe(true); expect(button.textContent).toBe('Revoking…'); expect(host.hidden).toBe(false);
  finish(ok({revoked:true})); await wait(() => expect(host.hidden).toBe(true)); expect(dom.window.document.activeElement?.id).toBe('openVenice');
});
it('reports failed revocation and lets Retry repeat only that exact request', async () => {
  vi.mocked(api.veniceRevokeRun).mockResolvedValueOnce({ok:false,error:'synthetic failure'});
  controller.setEnabled(true); await wait(() => expect(host.querySelectorAll('[data-run-id]')).toHaveLength(2));
  (host.querySelector(`[data-run-id="${first.runId}"] button`) as HTMLButtonElement).click();
  await wait(() => expect(host.querySelector('[role="alert"]')!.textContent).toBe('Could not confirm revocation.'));
  const retry = [...host.querySelectorAll('button')].find(button => button.textContent === 'Try again')!; retry.click();
  await wait(() => expect(host.querySelectorAll('[data-run-id]')).toHaveLength(1));
  expect(api.veniceRevokeRun).toHaveBeenNthCalledWith(1,first.runId); expect(api.veniceRevokeRun).toHaveBeenNthCalledWith(2,first.runId);
});
it('keeps last known rows visible when refresh fails, and can reload them', async () => {
  controller.setEnabled(true); await wait(() => expect(host.querySelectorAll('[data-run-id]')).toHaveLength(2));
  vi.mocked(api.veniceActiveRuns).mockRejectedValueOnce(new Error('synthetic disconnected')); changed();
  await wait(() => expect(host.querySelector('[role="alert"]')!.textContent).toBe('Could not load local permissions.'));
  expect(host.querySelectorAll('[data-run-id]')).toHaveLength(2);
  [...host.querySelectorAll('button')].find(button => button.textContent === 'Try again')!.click();
  await wait(() => expect((host.querySelector('[role="alert"]') as HTMLElement).hidden).toBe(true));
});
it('ignores a stale list reply instead of restoring an older permission row', async () => {
  let old!: (value: ReturnType<typeof ok<VeniceRunAccess[]>>) => void;
  vi.mocked(api.veniceActiveRuns).mockImplementationOnce(() => new Promise(resolve => { old = resolve; }));
  controller.setEnabled(true); rows = [structuredClone(second)]; changed();
  await wait(() => expect(host.textContent).toContain(second.sessionTitle)); old(ok([first])); await settle();
  expect(host.querySelectorAll('[data-run-id]')).toHaveLength(1); expect(host.textContent).not.toContain(first.sessionTitle);
});
it('does not repaint after being disabled and removes its live subscription', async () => {
  let finish!: (value: ReturnType<typeof ok<VeniceRunAccess[]>>) => void;
  vi.mocked(api.veniceActiveRuns).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  controller.setEnabled(true); const cleanup = vi.mocked(api.onVeniceRunsChanged).mock.results[0]!.value;
  controller.setEnabled(false); finish(ok([first])); await settle(); expect(host.hidden).toBe(true); expect(cleanup).toHaveBeenCalledTimes(1);
});
it('updates ja/en labels without losing keyboard focus and requires both catalog entries directly', async () => {
  controller.setEnabled(true); await wait(() => expect(host.querySelectorAll('[data-run-id]')).toHaveLength(2));
  host.querySelector<HTMLDetailsElement>('.venice-access-disclosure')!.open = true;
  const button = host.querySelector<HTMLButtonElement>('.venice-access-revoke')!; button.focus(); language('ja');
  expect(button.textContent).toBe('ローカルアクセスを取り消す'); expect(dom.window.document.activeElement).toBe(button);
  language('en'); expect(button.textContent).toBe('Revoke local access'); expect(dom.window.document.activeElement).toBe(button);
  for (const lang of ['ja','en']) { const catalog = JSON.parse(readFileSync(`src/renderer/locales/${lang}.json`,'utf8')); for (const key of ['Local permissions','Local permissions ({0})','Revoke local access','Revoking…','Could not confirm revocation.']) expect(catalog[key]).toBeTruthy(); }
});

it('does not show confirmed-revoked access as active when its following refresh fails', async () => {
  controller.setEnabled(true); await wait(() => expect(host.querySelectorAll('[data-run-id]')).toHaveLength(2));
  vi.mocked(api.veniceActiveRuns).mockRejectedValue(new Error('synthetic refresh failed'));
  (host.querySelector(`[data-run-id="${first.runId}"] button`) as HTMLButtonElement).click();
  await wait(() => expect(host.querySelectorAll('[data-run-id]')).toHaveLength(1));
  expect(host.querySelector(`[data-run-id="${first.runId}"]`)).toBeNull(); expect(host.textContent).toContain(second.sessionTitle);
  expect(host.querySelector('[role="alert"]')!.textContent).toBe('Could not load local permissions.');
});
it('does not display zero permissions when the initial permission snapshot is unknown', async () => {
  vi.mocked(api.veniceActiveRuns).mockRejectedValueOnce(new Error('synthetic initial read failed'));
  controller.setEnabled(true);
  await wait(() => expect(host.querySelector('[role="alert"]')!.textContent).toBe('Could not load local permissions.'));
  expect(host.hidden).toBe(false); expect(host.querySelector('h3')!.textContent).toBe('Local permissions');
  expect(api.veniceActiveRuns).toHaveBeenCalledTimes(1);
});
