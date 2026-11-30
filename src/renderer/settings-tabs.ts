/** Shared settings pages; old provider-specific links still open the common tool controls. */
export const AGENT_PAGES: Readonly<Record<string, string>> = {
  'agents-tools': 'tools', 'agents-browser': 'browser'
};
const LEGACY_TABS: Readonly<Record<string, string>> = {
  settings: 'agents-tools', 'agents-goal': 'agents-tools', 'agents-models': 'agents-tools', 'agents-workers': 'agents-tools'
};

export function resolveSettingsTab(requested: string): { tab: string; agentPage: string | undefined } {
  const tab = Object.hasOwn(LEGACY_TABS, requested) ? LEGACY_TABS[requested]! : requested;
  return { tab, agentPage: Object.hasOwn(AGENT_PAGES, tab) ? AGENT_PAGES[tab] : undefined };
}
