// The Venice popup discovers only its own endpoint; run approval stays in the page panel.
(() => {
  const ui = globalThis.CLF_I18N;
  const state = document.getElementById('state');
  const endpoint = document.getElementById('endpoint');
  const refresh = document.getElementById('refresh');
  let pending = false, last = null;
  function paint() {
    document.getElementById('pill').className = `pill ${pending || !last?.connected ? 'off' : ''}`;
    const error = last?.error ?? '';
    const key = pending ? 'venice_popup_checking' : last?.connected ? 'venice_popup_found'
      : error === 'incompatible_venice_app' ? 'venice_popup_incompatible'
        : error === 'venice_app_disconnected' ? 'venice_popup_disconnected' : 'venice_popup_missing';
    state.textContent = ui.t(key);
    endpoint.textContent = !pending && last?.connected
      ? ui.t('venice_popup_endpoint', undefined, [last.port, last.version ?? '—']) : '';
    refresh.disabled = pending;
  }
  async function check() {
    if (pending) return;
    pending = true; paint();
    try { last = await chrome.runtime.sendMessage({type: 'cos-venice-status'}); }
    catch { last = null; }
    finally { pending = false; paint(); }
  }
  const localize = () => { ui.localizeDocument(); paint(); };
  ui.ready.then(() => {
    localize();
    refresh.addEventListener('click', check);
    globalThis.addEventListener('clf-i18n-changed', localize);
    void check();
  });
})();
