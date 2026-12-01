import { t, ui } from './i18n.js';

/** Guidance only: reuse the existing open/install actions, never issue a grant or send. */
export function initVeniceQuickStart(): void {
  const dialog = document.getElementById('veniceQuickStartDialog') as HTMLDialogElement;
  const labels: Record<string, string> = {
    veniceQuickStart: 'Quick start',
    veniceQuickStartTitle: 'Start a task in Venice',
    veniceQuickStartIntro: 'Write your task in the browser. Approve local access and review results in this app.',
    veniceGuideConnectTitle: 'Connect this extension',
    veniceGuideConnectBody: "Install the Venice extension, then check its popup points to this app's port. Keep the regular CoS extension for ChatGPT.",
    veniceGuideTaskTitle: 'Open the Venice page panel',
    veniceGuideTaskBody: 'Sign in to Venice and start with a small task in the Chat On Venice panel, not the normal chat box.',
    veniceGuideAccessTitle: 'Choose access in this app',
    veniceGuideAccessBody: 'Start with a test folder and reading only. Writing, commands and screen access each need separate permission.',
    veniceGuidePrivacy: 'Approved file contents, tool results and screen images may be sent to Venice. Commands run with your user permissions and can access files outside the selected folders and the network.',
    veniceGuideClose: 'Close',
    veniceGuideInstall: 'Install browser extension',
    veniceGuideOpen: 'Open Venice'
  };
  for (const [id, key] of Object.entries(labels)) ui(document.getElementById(id)!, 'textContent', () => t(key));
  document.getElementById('veniceQuickStart')!.addEventListener('click', () => { if (!dialog.open) dialog.showModal(); });
  dialog.addEventListener('close', () => { if (!document.querySelector('dialog[open]')) document.getElementById('veniceQuickStart')!.focus(); });
  document.getElementById('veniceGuideClose')!.addEventListener('click', () => dialog.close());
  document.getElementById('veniceGuideInstall')!.addEventListener('click', () => { dialog.close(); document.getElementById('veniceInstallExtension')!.click(); });
  document.getElementById('veniceGuideOpen')!.addEventListener('click', () => { dialog.close(); document.getElementById('openVenice')!.click(); });
}
