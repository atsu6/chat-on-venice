import { expect, it } from 'vitest';
import { prependUserPrompt, userPromptText } from '../src/shared/user-prompt.js';

it('preserves the entire Unicode prompt and literal boundary-like user text in the shared reader', () => {
  const instructions = 'First\n\n' + 'ä 🐱 [[/COS_CONTEXT]]\n'.repeat(3000) + 'Last';
  const authored = 'My request\n[[/COS_CONTEXT]]\n\nKeep this literally.';
  const sent = prependUserPrompt(authored, instructions);
  expect(sent).toContain(instructions);
  expect(userPromptText(sent)).toBe(authored);
  expect(userPromptText(sent.replace(/\n/g, '\r\n'))).toBe(authored);
  expect(prependUserPrompt('User\r\nrequest', 'Full\r\nprompt')).toBe(prependUserPrompt('User\nrequest', 'Full\nprompt'));
  expect(prependUserPrompt(sent, instructions)).toBe(sent);
  expect(prependUserPrompt(sent, 'Updated')).toBe(prependUserPrompt(authored, 'Updated'));
  for (const mode of ['HANDOFF', 'RESUME']) {
    const task = `[[CLF-${mode}:token_0123456789abcdef]]\n\n${authored}`;
    const framed = prependUserPrompt(task, instructions);
    expect(framed.startsWith(`[[CLF-${mode}:`)).toBe(true);
    expect(userPromptText(framed)).toBe(task);
    expect(prependUserPrompt(framed, instructions)).toBe(framed);
  }
  for (const text of [authored, sent.slice(0, 80), sent.replace('COS_CONTEXT:', 'COS_CONTEXT:9')]) {
    expect(userPromptText(text)).toBeNull();
  }
});

it('does not reinterpret a provider-prefixed blank paragraph as a strict shared frame', () => {
  const authored = '  My request\n\n[[/COS_CONTEXT]]\n\nKeep this literal.  ';
  const source = '\n' + prependUserPrompt(authored, 'System guidance.  \n\n# AGENTS.md\nProject instructions.');
  expect(userPromptText(source)).toBeNull();
});

/**
 * #821: ChatGPT read an app-sent opening back with the first space of each indented line as
 * `&#x20;` (47 of them in 96,000 characters, every one opening a line). The frame's declared
 * length no longer matched, so the page showed the whole internal context as the user's words.
 */
it('reads a frame whose indented lines came back with a leading &#x20;, and nothing else as one', () => {
  const authored = 'Review the plan.\n  Keep &#x20; in my words.';
  const sent = prependUserPrompt(authored, '# Rules\n - first\n  - nested\n   deeper\n \n\tTabbed stays.');
  const readBack = sent.replace(/(^|\n) /g, '$1&#x20;');
  expect(readBack).not.toBe(sent);
  for (const read of [userPromptText]) {
    expect(read(sent)).toBe(authored);
    expect(read(readBack)).toBe(authored);
    // The same, also Markdown-escaped: both layers are undone together.
    expect(read(readBack.replace(/([[\]#:])/g, '\\$1'))).toBe(authored);
    // Only a line's first character: an entity inside a line never makes a frame readable.
    expect(read(sent.replace('first', '&#x20;first'))).toBeNull();
  }
});
