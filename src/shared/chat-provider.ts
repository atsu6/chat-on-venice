/** Main chooses the host once at startup; older state snapshots describe the original ChatGPT host. */
export type ChatProvider = 'chatgpt' | 'venice';
export const CHATGPT_UNAVAILABLE = 'ChatGPT sending, Goal and workers are unavailable in this Venice build.';
export function chatgptUiAvailable(state: { chatProvider?: ChatProvider } | null | undefined): boolean {
  return state?.chatProvider !== 'venice';
}
