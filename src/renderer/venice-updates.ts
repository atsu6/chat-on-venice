import type { AppState } from '../shared/types.js';
import { isNewer } from '../shared/types.js';
import { t } from './i18n.js';

/** Only a genuinely older companion is actionable; pairing is not Venice page presence. */
export function veniceUpdateSummary({ bridge, update }: AppState) {
  if (!bridge.extensionVersion || !isNewer(update.current, bridge.extensionVersion)) return null;
  return {
    text: t('Reload this checkout’s Venice extension: {0} → {1}. Finish active tasks, reload the extension, then reload the Venice page.', [bridge.extensionVersion, update.current]),
    tone: 'bad' as const, notice: true, extensionAction: t('Update extension')
  };
}
