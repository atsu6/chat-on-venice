import { isNewer, type AppState, type ChatBrowser } from '../shared/types.js';
import { $ } from './dom.js';
import { onLanguageChange, t, ui } from './i18n.js';
import { extensionPicture, quoted, renderExtensionPicture } from './extension-pictures.js';

type ExternalBrowser = Exclude<ChatBrowser, 'cos'>;
const LABELS: Record<ExternalBrowser, string> = { chrome: 'Chrome', edge: 'Edge', brave: 'Brave', firefox: 'Firefox' };

/** Installation only. Browser selection is local; it never changes execution preferences. */
export function initBrowserSetup(actions: {
  open(browser: ExternalBrowser, page: 'extensions'): Promise<unknown>;
}): { render(state: AppState): { ready: boolean } } {
  let current: AppState | null = null;
  let external: ExternalBrowser = 'chrome';
  let initialized = false;

  let copiedAt = 0;
  /**
   * The install steps in the words and pictures of the chosen browser, in the app's language: its own
   * labels for Developer mode and Load unpacked, and where they are on its page. Repainted on a
   * language change through ui(), like every other text.
   */
  const paintInstallSteps = (label: string): void => {
    // Firefox installs the signed add-on from this version's release: no Developer mode, no folder.
    const gecko = external === 'firefox';
    for (const step of $('browserExtensionStage').querySelectorAll<HTMLElement>('[data-install-engine]')) {
      step.hidden = step.dataset.installEngine !== (gecko ? 'gecko' : 'chromium');
    }
    $('browserExtensionStage').querySelector<HTMLElement>('.extension-help')!.hidden = gecko;
    if (external === 'firefox') return;
    const chromium = external;
    ui($('extensionStepOpen'), 'textContent', () => t('Open the extensions page in {0}', [label]));
    ui($('extensionStepOpenHint'), 'textContent', () => Date.now() - copiedAt < 60_000
      ? t('Copied. Paste it into the address bar in {0} and press Enter.', [label])
      : t('Click the address to copy it, then paste it into the address bar in {0} and press Enter.', [label]));
    ui($('extensionStepDev'), 'textContent', () => {
      const picture = extensionPicture(chromium, 'dev');
      return t('Turn on {0}', [quoted(picture?.label ?? t('Developer mode'))]);
    });
    const where = $('extensionStepDevWhere');
    where.hidden = external !== 'edge';
    ui(where, 'textContent', () => external === 'edge' ? t('Edge shows it at the bottom of the left sidebar. In a narrow window, open the ☰ menu first.') : '');
    ui($('extensionStepLoad'), 'textContent', () => {
      const picture = extensionPicture(chromium, 'load');
      return t('Click {0} and choose the extension folder', [quoted(picture?.label ?? t('Load unpacked'))]);
    });
    const paintPictures = (): void => {
      const dev = extensionPicture(chromium, 'dev');
      const load = extensionPicture(chromium, 'load');
      renderExtensionPicture($('extensionPictureDev'), dev, t('The extensions page in {0}, with {1} outlined', [label, quoted(dev?.label ?? t('Developer mode'))]));
      renderExtensionPicture($('extensionPictureLoad'), load, t('The extensions page in {0}, with {1} outlined', [label, quoted(load?.label ?? t('Load unpacked'))]));
    };
    paintPictures();
  };
  // The pictures show the browser in the app's language, so a language change repaints them.
  onLanguageChange(() => { if (current) render(current); });

  const render = (state: AppState): { ready: boolean } => {
    current = state;
    if (!initialized) {
      const saved = state.config.ui.chatBrowser;
      if (saved && saved !== 'cos') external = saved;
      initialized = true;
    }
    // Installation evidence is versioned and external-only. It does not prove a provider login
    // or a successful task; live evidence takes precedence over the saved installation proof.
    const observation = state.bridge.externalExtension;
    const proof = observation?.proof ?? null;
    const live = observation?.present === true;
    const shownVersion = live ? observation!.version : proof?.version ?? null;
    const knownVersion = !!shownVersion && /^\d+\.\d+\.\d+$/.test(shownVersion);
    const outdated = knownVersion && isNewer(state.update.current, shownVersion!);
    const ready = state.bridge.running && state.bridge.paired && (live || proof !== null) && knownVersion && !outdated;
    for (const segment of document.querySelectorAll<HTMLButtonElement>('[data-external-browser]')) {
      const selected = segment.dataset.externalBrowser === external;
      segment.setAttribute('aria-checked', String(selected));
      segment.tabIndex = selected ? 0 : -1;
    }
    const address = `${external}://extensions`;
    $('setupExtensionAddress').textContent = address;
    const label = LABELS[external];
    paintInstallSteps(label);
    ui($('extensionStatus'), 'textContent', () => ready ? (live ? t('Extension connected and up to date') : t('Extension installed and up to date'))
      : outdated ? t('Update your extension')
      : live && !knownVersion ? t('Extension version could not be verified')
      : t('Waiting for the browser extension'));
    $('extensionStatusBox').dataset.tone = ready ? 'ok' : 'wait';
    ui($('extensionSetupDetail'), 'textContent', () => ready ? ''
      : !state.secureStorage?.available && state.secureStorage ? t('Secure credential storage is unavailable, so the extension cannot pair safely.')
      : !state.bridge.running ? t('Browser bridge could not start: {0}', [state.bridge.error ?? t('Not connected yet')])
      : outdated || (live && !knownVersion) ? t('Load the extension from this app’s folder, then reload it in your browser.')
      : '');
    $('extensionSetupDetail').hidden = !$('extensionSetupDetail').textContent;
    return { ready };
  };
  for (const segment of document.querySelectorAll<HTMLButtonElement>('[data-external-browser]')) {
    segment.addEventListener('click', () => {
      const next = segment.dataset.externalBrowser as ExternalBrowser;
      if (next !== external) copiedAt = 0;
      external = next;
      if (current) render(current);
    });
  }
  // Standard radio keyboard behavior, with focus following the selected item.
  for (const group of document.querySelectorAll<HTMLElement>('.browser-setup [role="radiogroup"]')) {
    group.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
      const options = [...group.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
      const at = options.indexOf(document.activeElement as HTMLButtonElement);
      const delta = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
      const index = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : (at + delta + options.length) % options.length;
      event.preventDefault(); options[index]!.click(); options[index]!.focus();
    });
  }
  // Browsers refuse to open their own extensions page when another program asks (measured with
  // Chrome and Edge, 2026-10-12): the address is copied and the browser brought up to paste it into.
  $('openExtensionSettings').addEventListener('click', () => void (async () => {
    const browser = external;
    if (await actions.open(browser, 'extensions') !== true || external !== browser) return;
    copiedAt = Date.now();
    if (current) render(current);
  })());
  $('openFirefoxAddon').addEventListener('click', () => { void actions.open('firefox', 'extensions'); });
  return { render };
}
