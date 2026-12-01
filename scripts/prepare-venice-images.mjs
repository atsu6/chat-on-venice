// Chromium deduplicates content-script paths even across MAIN / ISOLATED registrations.
// Keep one source of the bounded image contract, with a distinct browser URL per world.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const extensionRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../extension');
export const isolatedImageSource = source => '/* Generated from venice-images.js by scripts/prepare-venice-images.mjs. Do not edit. */\n' + source;
export async function prepareVeniceImages(directory = extensionRoot) {
  const source = await readFile(path.join(directory, 'venice-images.js'), 'utf8');
  await writeFile(path.join(directory, 'venice-images-isolated.js'), isolatedImageSource(source), 'utf8');
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await prepareVeniceImages();
