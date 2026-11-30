import type { AppState } from '../shared/types.js';
import { $, run, toast } from './dom.js';
import { t, ui } from './i18n.js';

/** Stored credentials are shared management, not a provider/model selection or a send. */
export function applyStoredApiKeys(state: AppState): void {
  const available = state.secureStorage?.available ?? true;
  for (const [id, hasKey, empty, help] of [
    ['goalKey', state.hasGoalKey, () => 'sk-or-v1-…', () => t('Stored with secure OS credential storage. It never leaves this app, and the browser is only ever handed the reply.')],
    ['goalCustomKey', state.hasCustomProviderKey, () => t('leave empty for a keyless local server'), () => t('Optional. Stored with secure OS credential storage and sent only by the app to your configured API endpoint. The browser receives only the reply.')]
  ] as const) {
    const input = $<HTMLInputElement>(id);
    ui(input, 'placeholder', () => hasKey ? t('•••••••• stored') : empty());
    input.disabled = !available;
    const status = $(`${id}State`);
    ui(status, 'textContent', () => !available
      ? state.secureStorage?.detail ?? t('Secure credential storage is unavailable.')
      : hasKey ? t('A key is stored with secure OS credential storage. Type a new one to replace it.') : help());
    status.classList.toggle('is-warn', !available);
    $<HTMLButtonElement>(`${id}Remove`).disabled = !hasKey || !available;
  }
}

export function initStoredApiKeys(): void {
  for (const [id, save, stored, removed] of [
    ['goalKey', (value: string) => window.api.setGoalKey(value), () => t('OpenRouter key stored'), () => t('OpenRouter key removed')],
    ['goalCustomKey', (value: string) => window.api.setCustomProviderKey(value), () => t('Custom provider key stored'), () => t('Custom provider key removed')]
  ] as const) {
    const input = $<HTMLInputElement>(id);
    input.addEventListener('blur', async () => {
      const submitted = input.value, key = submitted.trim();
      // Blank is not deletion. Only the explicit Remove action submits an empty key.
      if (!key) return;
      const next = await run(save(key));
      if (!next) return;
      if (input.value === submitted) input.value = '';
      applyStoredApiKeys(next);
      toast(stored());
    });
    $(`${id}Remove`).addEventListener('click', async () => {
      const next = await run(save(''));
      if (!next) return;
      applyStoredApiKeys(next);
      toast(removed());
    });
  }
}
