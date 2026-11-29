import {readFileSync, existsSync} from 'node:fs';
import {expect, it} from 'vitest';

const source = readFileSync('extension/background.js', 'utf8');
it.each(['content.js', 'fiber.js', 'chatgpt-dom.js'])('does not ship or reinject the retired ChatGPT reader %s', file => {
  expect(existsSync(`extension/${file}`)).toBe(false);
  expect(source).not.toContain(`files: ['${file}']`);
  expect(source).not.toContain(`'usage.js', '${file}'`);
});
it('removes the recovery owners rather than keeping no-op shims', () => {
  for (const name of ['restoreChatgptTab', 'restoreOpenChatgptTabs', 'restoreSilentRecorders',
    'replaceUsageObserver', 'recoverDeferredRevivals', 'repair_fiber']) {
    expect(source).not.toMatch(new RegExp(`\\b(?:function\\s+|async\\s+)?${name}\\s*\\(`));
  }
});
it('retains the shared palette, stylesheet and live popup shell', () => {
  for (const file of ['app-palette.js', 'overlay.css', 'popup-shell.js', 'popup.css']) {
    expect(readFileSync(`extension/${file}`, 'utf8').length).toBeGreaterThan(0);
  }
});
