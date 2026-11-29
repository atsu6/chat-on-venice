import type { AppState } from '../shared/types.js';
import { chatgptUiAvailable } from '../shared/chat-provider.js';
import { t, ui } from './i18n.js';
import { run } from './dom.js';

export function applyProviderWorkspace(state: AppState): void {
  if (chatgptUiAvailable(state)) return;
  document.documentElement.dataset.chatProvider = 'venice';
  const selectors = [
    '#composer', '#timelineEmpty', '#newChat', '#compactSession', '#cancelCompaction', '#resumeLastSummary', '#sidebarScheduled', '#sidebarConnection', '#headerSub',
    '[data-tab="setup"]', '[data-panel="setup"]',
    '[data-tab="agents-goal"]', '[data-tab="agents-models"]', '[data-tab="agents-workers"]', '[data-tab="agents-browser"]',
    '[data-panel="agents-goal"]', '[data-panel="agents-models"]', '[data-panel="agents-workers"]', '[data-panel="agents-browser"]',
    '[data-agents-page="goal"]', '[data-agents-page="models"]', '[data-agents-page="workers"]', '[data-agents-page="browser"]',
    '#groups [data-group="agents"]', '[data-chatgpt-instructions]', '#inputQueue', '#recoveryStatus', '#taskPlanPreview', '#finishQueue', '#scheduleLine', '#activeGoalRow', '#tourOffer'
  ];
  for (const node of document.querySelectorAll<HTMLElement>(selectors.join(','))) {
    node.dataset.chatgptOnly = ''; node.inert = true; node.hidden = true;
  }
  for (const id of ['autoConnect', 'chatBrowser', 'sendCheckUrl']) {
    const row = document.getElementById(id)?.closest<HTMLElement>('.setting, .field');
    if (row) { row.dataset.chatgptOnly = ''; row.hidden = true; row.inert = true; }
  }
  const toolsHelp = document.querySelector<HTMLElement>('.settings-page-head[data-agents-page="tools"] p');
  if (toolsHelp && !toolsHelp.dataset.veniceLabel) { toolsHelp.dataset.veniceLabel = ''; ui(toolsHelp, 'textContent', () => t("Which chats may use this computer's tools.")); }
  const label = document.getElementById('tabsAgentsLabel');
  if (label && !label.dataset.veniceLabel) { label.dataset.veniceLabel = ''; ui(label, 'textContent', () => t('Tools')); }
  const entry = document.getElementById('veniceWorkspaceEntry');
  if (!entry) return;
  entry.hidden = false;
  if (entry.dataset.ready) return;
  entry.dataset.ready = 'true';
  ui(document.getElementById('veniceWorkspaceHelp')!, 'textContent', () => t('Run tasks from the Venice page panel. Approvals, files and history stay here.'));
  const open = document.getElementById('openVenice')!;
  ui(open, 'textContent', () => t('Open Venice'));
  open.addEventListener('click', () => void run(window.api.openLink('https://venice.ai/chat/agent', { external: true })));
}
