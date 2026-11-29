import { describe, expect, it } from 'vitest';
import { continuationMarkerOf, unescapeMarkdown } from '../src/shared/session.js';

// Retained history uses the shared parser after the page adapter is retired.
const token = '_0123456789abc-def';
const clean = `[[CLF-RESUME:${token}]]`;

describe('continuation markers from native readback', () => {
  it.each([
    clean,
    clean.replace(':', '\\:'),
    clean.replace('_', '\\_'),
    clean.replace(/([\[\]:_-])/g, '\\$1'),
    `\n${clean.replace(':', '\\:')}`
  ])('keeps the same token and exact removable marker for %s', marker => {
    const text = `${marker}\n\nKeep C:\\_work and the rest of the brief unchanged.`;
    const parsed = continuationMarkerOf(text);
    expect(parsed).toMatchObject({ kind: 'RESUME', token, marker: `${marker}\n` });
    expect(text.slice(parsed!.marker.length)).toBe('\nKeep C:\\_work and the rest of the brief unchanged.');
  });

  it('reads the marker of a message ChatGPT stored as Markdown because it mentions an app', () => {
    // Measured 2026-10-01: with the Core mention, every line break of the handoff request came
    // back as a hard break, `]]\` + newline, and the brief was never captured.
    const text = `${clean}\\\n\\\nChat On Steroids is preparing a handoff\\-brief. [$chat-on-steroids-core](app://asdk_app_X1)`;
    const parsed = continuationMarkerOf(text);
    expect(parsed).toMatchObject({ kind: 'RESUME', token, marker: `${clean}\\\n` });
    expect(continuationMarkerOf(`${clean}\\`)).toMatchObject({ token });
    expect(continuationMarkerOf(`${clean}\\x`)).toBeNull();
  });

  it.each([
    clean.replace('0', '\\0'),
    clean.replace('a', '\\a'),
    clean.replace('_', '\\\\_'),
    `prefix ${clean}`,
    `[[CLF-RESUME:${'a'.repeat(15)}]]`,
    `[[CLF-RESUME:${'a'.repeat(65)}]]`,
    `${clean}extra`,
    clean.replace('_', 'é')
  ])('refuses malformed or non-leading marker %s in retained history', text => {
    expect(continuationMarkerOf(text)).toBeNull();
  });
});

describe('retained history readback unescaping', () => {
  // #426: ChatGPT stores composer hard breaks as `\<newline>`; the shared reader must drop them.
  it.each([
    ['[[COS_CONTEXT:34]]\\\nYou are worker-1.\\\nRun it.', '[[COS_CONTEXT:34]]\nYou are worker-1.\nRun it.'],
    ['a\\\r\nb', 'a\nb'],
    ['Keep C:\\_work and \\* unchanged', 'Keep C:_work and * unchanged'],
    ['no escapes here', 'no escapes here'],
    // #821: an indented line's first space reads back as `&#x20;`; one inside a line stays.
    ['&#x20;Indented\n&#x20; deeper\nkeep &#x20; here', ' Indented\n  deeper\nkeep &#x20; here']
  ])('reads %j as %j in retained history', (raw, typed) => {
    expect(unescapeMarkdown(raw)).toBe(typed);
  });
});
