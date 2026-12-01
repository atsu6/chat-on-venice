import { SOURCE_UPDATE_ONLY } from '../shared/application-updates.js';
import { initVeniceQuickStart } from './venice-quick-start.js';
import type { AppState } from '../shared/types.js';
import { chatgptUiAvailable } from '../shared/chat-provider.js';
import { t, ui } from './i18n.js';
import { run } from './dom.js';

export function applyProviderWorkspace(state: AppState): void {
  if (chatgptUiAvailable(state)) return;
  document.documentElement.dataset.chatProvider = 'venice';
  const selectors = [
    '#composer', '#timelineEmpty', '#newChat', '#sidebarScheduled', '#sidebarConnection', '#headerSub',
    '[data-tab="setup"]', '[data-panel="setup"]',
    '#updateReadinessCard', '#groups [data-group="agents"]', '#inputQueue', '#recoveryStatus', '#finishQueue', '#scheduleLine'
  ];
  for (const node of document.querySelectorAll<HTMLElement>(selectors.join(','))) {
    node.dataset.chatgptOnly = ''; node.inert = true; node.hidden = true;
  }
  for (const id of ['autoConnect', 'sendCheckUrl']) {
    const row = document.getElementById(id)?.closest<HTMLElement>('.setting, .field');
    if (row) { row.dataset.chatgptOnly = ''; row.hidden = true; row.inert = true; }
  }
  const updatePolicy = document.getElementById('veniceUpdatePolicy');
  if (updatePolicy) { updatePolicy.hidden = false; ui(updatePolicy, 'textContent', () => t(SOURCE_UPDATE_ONLY)); }
  const label = document.getElementById('tabsAgentsLabel');
  if (label && !label.dataset.veniceLabel) { label.dataset.veniceLabel = ''; ui(label, 'textContent', () => t('Tools')); }
  const entry = document.getElementById('veniceWorkspaceEntry');
  if (!entry) return;
  entry.hidden = false;
  const bridge = state.bridge;
  ui(document.getElementById('veniceBridgeStatus')!, 'textContent', () => bridge.running && bridge.port !== null
    ? t('Local bridge listening on port {0}', [bridge.port])
    : t('Local bridge unavailable. Check Connection & history in Settings.'));
  if (entry.dataset.ready) return;
  entry.dataset.ready = 'true';
  initVeniceQuickStart();
  ui(document.getElementById('veniceWorkspaceTitle')!, 'textContent', () => t('Your local workspace'));
  ui(document.getElementById('veniceWorkspaceHelp')!, 'textContent', () => t('Run tasks from the Venice page panel. Approvals, files and history stay here.'));
  const open = document.getElementById('openVenice')!;
  ui(open, 'textContent', () => t('Open Venice'));
  open.addEventListener('click', () => void run(window.api.openLink('https://venice.ai/chat/agent', { external: true })));
}
