import {readFileSync, readdirSync} from 'node:fs';
import {expect, it} from 'vitest';
import retiredKeys from './fixtures/retired-chatgpt-renderer-keys.json';

const directory = 'src/renderer/locales';
const locales = readdirSync(directory).filter(file => file.endsWith('.json'));
it.each(locales)('omits retired ChatGPT-only renderer instructions in %s while keeping shared UI', file => {
  const catalog = JSON.parse(readFileSync(`${directory}/${file}`, 'utf8')) as Record<string, string>;
  for (const key of retiredKeys) expect(Object.hasOwn(catalog, key), `${file}: ${key}`).toBe(false);
  for (const key of ['Settings', 'Allow Venice to read files?', 'Also allow writing', 'Also allow running commands']) {
    if (file === 'ja.json' || file === 'en.json') expect(catalog[key], `${file}: ${key}`).toBeTruthy();
  }
});
