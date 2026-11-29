import { CHATGPT_UNAVAILABLE, type ChatProvider } from '../shared/chat-provider.js';

// Library callers retain the original host. The Electron entry point explicitly selects Venice.
let provider: ChatProvider = 'chatgpt';
export function configureChatProvider(next: ChatProvider): void { provider = next; }
export function chatProvider(): ChatProvider { return provider; }
export function chatgptAutomationEnabled(): boolean { return provider === 'chatgpt'; }
export function requireChatgptAutomation(): void {
  if (!chatgptAutomationEnabled()) throw new Error(CHATGPT_UNAVAILABLE);
}

const ipc = new Set([
  'chatgpt:open', 'chatgpt:signOut', 'browser:setupOpen', 'cosBrowser:show',
  'chatModels:request', 'goal:models', 'automation:resumeNow',
  'sessions:send', 'sessions:plan', 'sessions:goalOpening', 'sessions:generateFinishGoal',
  'sessions:automation', 'sessions:objective', 'sessions:compact', 'sessions:resumeFromHandoff',
  'sessions:pickupNow', 'sessions:releaseFinish', 'sessions:retryBrowser', 'sessions:retryHelper',
  'sessions:sendQueuedNow', 'sessions:editInput', 'sessions:inputAutomation',
  'sessions:openChat', 'sessions:followTab', 'sessions:checkWebTitle',
  'swarm:reset', 'swarm:clearAgent', 'schedules:save', 'schedules:runNow',
  'projects:chatgpt-retry', 'projects:chatgpt-choices', 'projects:chatgpt-link', 'projects:chatgpt-create', 'projects:chatgpt-unlink'
]);
const routes = new Set([
  '/status', '/events', '/activity', '/activity/detail', '/closed', '/page-note', '/usage',
  '/compact', '/conversation-deleted', '/correlations', '/models', '/chatgpt-projects',
  '/project-create', '/core-plugin', '/plugin-refresh', '/image-export', '/settings',
  '/browser/presence', '/browser/web-chat-title', '/cos-browser/sign-in', '/repairs/claim', '/reveal/failed'
]);
export function chatgptIpcChannel(channel: string): boolean { return ipc.has(channel); }
export function chatgptBridgeRoute(route: string): boolean {
  return routes.has(route) || ['/input/', '/goal/', '/commands/', '/worker-archive/'].some(prefix => route.startsWith(prefix));
}
