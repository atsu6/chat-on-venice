/** Presentation policy has no Electron or OS side effects. */
export function desktopNoticeDecision(input: { enabled: boolean; focused: boolean; supported: boolean; duplicate: boolean }):
  'show' | 'disabled' | 'focused' | 'unsupported' | 'duplicate' {
  if (!input.enabled) return 'disabled';
  if (!input.supported) return 'unsupported';
  if (input.focused) return 'focused';
  return input.duplicate ? 'duplicate' : 'show';
}

type FocusWindow = { isDestroyed(): boolean; isFocused(): boolean };
export function anyWindowFocused(windows: readonly FocusWindow[]): boolean {
  return windows.some(window => !window.isDestroyed() && window.isFocused());
}

export function revealNoticeTarget(window: { isDestroyed(): boolean; isMinimized(): boolean; restore(): void; show(): void; focus(): void }, open: () => void): void {
  if (window.isDestroyed()) return;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
  open();
}

interface NativeNotice {
  once(event: 'click' | 'action', listener: () => void): unknown;
  on(event: 'click', listener: () => void): unknown;
  on(event: 'failed', listener: (event: unknown, error: string) => void): unknown;
  show(): void;
}
interface Dependencies {
  supported(): boolean;
  focused(): boolean;
  create(options: { title: string; body: string }): NativeNotice;
  retain(notice: NativeNotice): void;
  now(): number;
  log(reason: string, error?: unknown): void;
  cache?: Pick<Map<string, number>, 'get' | 'set' | 'delete' | 'entries'>;
}

const DUPLICATE_MS = 5 * 60 * 1000;

/** Native construction is injected; a failed cache must never hide a notification. */
export function createDesktopNoticePresenter(deps: Dependencies) {
  const cache = deps.cache ?? new Map<string, number>();
  return (input: { title: string; body: string; enabled: boolean; click(): void; scope?: string }): boolean => {
    const policy = { enabled: input.enabled, supported: deps.supported(), focused: deps.focused(), duplicate: false };
    const initial = desktopNoticeDecision(policy);
    if (initial !== 'show') {
      if (initial !== 'unsupported') deps.log(`suppressed: ${initial}`);
      return false;
    }
    const now = deps.now(), key = JSON.stringify([input.scope ?? '', input.title]);
    try {
      for (const [oldKey, at] of cache.entries()) if (now - at >= DUPLICATE_MS || now < at) cache.delete(oldKey);
      const last = cache.get(key);
      policy.duplicate = last !== undefined && now >= last && now - last < DUPLICATE_MS;
    } catch (error) { deps.log('duplicate cache unreadable; delivering', error); }
    if (desktopNoticeDecision(policy) === 'duplicate') { deps.log('suppressed: duplicate title within five minutes'); return false; }
    const forget = (): void => {
      try { if (cache.get(key) === now) cache.delete(key); }
      catch (error) { deps.log('duplicate cache unavailable after delivery failure', error); }
    };
    try {
      const notice = deps.create({ title: input.title, body: input.body });
      notice.on('click', input.click);
      notice.on('failed', (_event, error) => { forget(); deps.log('OS delivery failed', error); });
      deps.retain(notice);
      try { cache.set(key, now); }
      catch (error) { deps.log('duplicate cache unwritable; delivering', error); }
      notice.show();
      return true;
    } catch (error) { forget(); deps.log('delivery failed', error); return false; }
  };
}
