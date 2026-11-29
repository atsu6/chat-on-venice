import {readFileSync, readdirSync} from 'node:fs';
import {expect, it} from 'vitest';

const catalog = (language: string) => JSON.parse(readFileSync(`extension/_locales/${language}/messages.json`, 'utf8'));
const languages = readdirSync('extension/_locales');
it('removes retired reader messages from every production catalog while keeping all locales', () => {
  expect(languages).toHaveLength(13);
  for (const language of languages) {
    const messages = catalog(language);
    expect(Object.keys(messages).filter(key => key.startsWith('content_') || key === 'venice_chatgpt_migration_warning'), language).toEqual([]);
    expect(messages.extension_name.message, language).toBe('Chat On Venice (dev)');
    expect((messages.extension_action_title ?? catalog('en').extension_action_title).message, language).toBe('Chat On Venice (dev)');
  }
});
it('describes Venice directly in Japanese and English, with the default English description for other languages', () => {
  const expected = {
    en: 'Connect Venice to Chat On Venice to use local files and tools with your approval.',
    ja: 'VeniceをChat On Veniceに接続し、承認した権限でローカルのファイルやツールを使います。'
  };
  const manifest = JSON.parse(readFileSync('extension/manifest.json', 'utf8'));
  expect(manifest.default_locale).toBe('en');
  expect(manifest.description).toBe('__MSG_extension_description__');
  for (const language of languages) {
    const messages = catalog(language);
    if (language === 'ja' || language === 'en') {
      expect(messages.extension_description.message).toBe(expected[language]);
      expect(Object.hasOwn(messages, 'extension_action_title')).toBe(true);
    }
    else {
      expect(Object.hasOwn(messages, 'extension_description'), language).toBe(false);
      expect(Object.hasOwn(messages, 'extension_action_title'), language).toBe(false);
      expect((messages.extension_description ?? catalog(manifest.default_locale).extension_description).message).toBe(expected.en);
    }
  }
});
it('removes retired composer RPCs and Goal budgets while retaining shared dispatch', () => {
  const source = readFileSync('extension/background.js', 'utf8');
  for (const name of ['goal_open', 'goal_objective', 'goal_ack', 'goal_draft', 'settings_get', 'settings_set']) expect(source).not.toMatch(new RegExp(`async\\s+${name}\\s*\\(`));
  expect(source).not.toContain('MODEL_REQUEST_TIMEOUT_MS');
  expect(source).not.toMatch(/function\s+goalMode\s*\(/);
  expect(source).not.toContain('journalPreferences');
  expect(source).not.toContain('deliverConversationJournal');
  for (const name of ['events', 'activity', 'status', 'i18n_catalog']) expect(source).toContain(`async ${name}(`);
});
