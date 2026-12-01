import type { AppApi } from '../preload/index.js';
import type { VeniceRunAccess } from '../shared/venice-integration.js';
import { onLanguageChange, t } from './i18n.js';

type AccessApi = Pick<AppApi, 'veniceActiveRuns' | 'veniceRevokeRun' | 'onVeniceRunsChanged'>;
/** Shows main's live grant projection, not inferred working state or restored history. */
export function createVeniceRunAccess(host: HTMLElement, api: AccessApi) {
  let enabled = false, generation = 0, rows: VeniceRunAccess[] = [], error: 'load' | 'revoke' | null = null;
  let unsubscribe: (() => void) | undefined, failedRun: VeniceRunAccess | null = null;
  const pending = new Map<string, VeniceRunAccess>();
  const nodes = new Map<string, HTMLLIElement>();
  const heading = document.createElement('h3'); heading.id = 'veniceAccessHeading'; heading.tabIndex = -1;
  const help = document.createElement('p'); help.className = 'meta';
  const list = document.createElement('ul'); list.className = 'venice-access-list';
  const notice = document.createElement('p'); notice.className = 'venice-access-error'; notice.setAttribute('role', 'alert');
  const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'btn btn-quiet venice-access-retry';
  retry.addEventListener('click', () => { if (error === 'revoke' && failedRun) void revoke(failedRun); else void refresh(); });
  const disclosure = document.createElement('details'); disclosure.className = 'venice-access-disclosure';
  const toggle = document.createElement('summary'); toggle.append(heading);
  toggle.addEventListener('click', () => { if (!disclosure.open) void refresh(); });
  disclosure.append(toggle, help, notice, retry, list);
  host.setAttribute('aria-labelledby', heading.id); host.replaceChildren(disclosure); host.hidden = true;

  function paint(): void {
    host.hidden = !enabled || (!rows.length && !error);
    heading.textContent = error === 'load' ? t('Local permissions') : t('Local permissions ({0})', [rows.length]);
    help.textContent = t('Permissions stay active after completion. Revoking stops local tools and commands, not Venice generation.');
    notice.hidden = !error; notice.textContent = error === 'load' ? t('Could not load local permissions.') : error === 'revoke' ? t('Could not confirm revocation.') : '';
    retry.hidden = !error; retry.textContent = t('Try again');
    if (error) disclosure.open = true;
    const wanted = new Set(rows.map(row => row.runId));
    for (const [id, node] of nodes) if (!wanted.has(id)) { node.remove(); nodes.delete(id); }
    rows.forEach((row, index) => {
      let node = nodes.get(row.runId);
      if (!node) {
        node = document.createElement('li'); node.dataset.runId = row.runId;
        const title = document.createElement('strong'); title.className = 'venice-access-title';
        const id = document.createElement('code'); id.className = 'venice-access-id'; id.textContent = row.runId.slice(0, 8); id.title = row.runId;
        const instruction = document.createElement('p'); instruction.className = 'venice-access-instruction'; instruction.textContent = row.instructionSummary; instruction.hidden = !row.instructionSummary;
        const scopes = document.createElement('span'); scopes.className = 'venice-access-scopes';
        const details = document.createElement('details'); const summary = document.createElement('summary');
        const roots = document.createElement('ul'); for (const root of row.roots) { const item = document.createElement('li'); item.textContent = root; roots.append(item); }
        details.append(summary, roots);
        const button = document.createElement('button'); button.type = 'button'; button.className = 'btn venice-access-revoke';
        button.addEventListener('click', () => void revoke(row));
        node.append(title, id, instruction, scopes, details, button); nodes.set(row.runId, node);
      }
      node.querySelector('strong')!.textContent = row.sessionTitle || t('Venice task');
      const scopes = [t('Read files'), ...(row.tools.includes('core/find') ? [t('Search')] : []), ...(row.tools.includes('core/apply_patch') ? [t('Write files')] : []), ...(row.tools.includes('core/exec_command') ? [t('Run commands')] : []), ...(row.tools.includes('desktop/observe') ? [t('See the screen')] : [])];
      node.querySelector('.venice-access-scopes')!.textContent = scopes.join(' · ');
      node.querySelector('summary')!.textContent = t('Allowed folders');
      if (row.screenWindowTitle && !node.querySelector('.venice-access-window')) {
        const window = document.createElement('p'); window.className = 'venice-access-window'; window.textContent = row.screenWindowTitle; node.querySelector('details')!.append(window);
      }
      const target = node.querySelector('.venice-access-window');
      if (target) target.textContent = t('Desktop limited to this window:') + ' ' + row.screenWindowTitle;
      const button = node.querySelector('button')!; button.disabled = pending.has(row.runId);
      button.textContent = pending.has(row.runId) ? t('Revoking…') : t('Revoke local access');
      button.setAttribute('aria-label', t('Revoke local access for {0}', [row.sessionTitle || t('Venice task')]) + ' · ' + row.runId.slice(0, 8));
      if (list.children[index] !== node) list.insertBefore(node, list.children[index] ?? null);
    });
  }
  async function refresh(): Promise<void> {
    if (!enabled) return;
    const request = ++generation;
    try {
      const reply = await api.veniceActiveRuns();
      if (!enabled || request !== generation) return;
      if (!reply.ok) { error = 'load'; paint(); return; }
      rows = [...reply.data];
      // Keep the clicked row visibly pending until its IPC acknowledgement arrives.
      for (const [id, row] of pending) if (!rows.some(item => item.runId === id)) rows.push(row);
      if (error === 'load') error = null; paint();
    } catch { if (enabled && request === generation) { error = 'load'; paint(); } }
  }
  async function revoke(row: VeniceRunAccess): Promise<void> {
    if (!enabled || pending.has(row.runId)) return;
    generation++; pending.set(row.runId, row); failedRun = null; error = null; paint();
    try {
      const reply = await api.veniceRevokeRun(row.runId);
      if (!reply.ok) throw new Error('revocation not confirmed');
      pending.delete(row.runId); failedRun = null;
      // The acknowledgement proves this row is off even if the next list read fails.
      rows = rows.filter(item => item.runId !== row.runId);
      if (enabled) { paint(); await refresh(); (list.querySelector<HTMLButtonElement>('button:not(:disabled)') ?? (host.hidden ? document.getElementById('openVenice') : heading))?.focus(); }
    } catch { pending.delete(row.runId); if (enabled) { failedRun = row; error = 'revoke'; paint(); } }
  }
  const unlanguage = onLanguageChange(paint);
  return {
    setEnabled(next: boolean): void {
      if (enabled === next) return;
      enabled = next; generation++;
      unsubscribe?.(); unsubscribe = undefined;
      if (enabled) { unsubscribe = api.onVeniceRunsChanged(() => void refresh()); void refresh(); }
      else { rows = []; error = null; paint(); }
    },
    dispose(): void { enabled = false; generation++; unsubscribe?.(); unlanguage(); host.hidden = true; }
  };
}
