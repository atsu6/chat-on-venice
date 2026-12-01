import type { ChatProvider } from './chat-provider.js';

// Main selects the provider; legacy callers without that selection keep CoS release updates.
export function usesReleaseUpdates(provider: ChatProvider | undefined): boolean { return provider !== 'venice'; }
export const SOURCE_UPDATE_ONLY = 'This Venice build is updated from its source checkout. Chat On Steroids releases do not update it.';
