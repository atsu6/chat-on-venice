// Explicit, local macOS native check, not a headless CI substitute. No normal-app interaction.
import { build } from 'vite';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const output = path.join(root, '.tmp/venice-desktop-native-bundle');
await build({ configFile: false, root, logLevel: 'error', build: { outDir: output, emptyOutDir: true,
  lib: { entry: path.join(root, 'scripts/venice-desktop-native.ts'), formats: ['cjs'], fileName: () => 'native.cjs' },
  rollupOptions: { external: id => !id.startsWith('.') && !path.isAbsolute(id) } } });
const electron = createRequire(import.meta.url)('electron');
const result = spawnSync(electron, [path.join(output, 'native.cjs')], { cwd: root, env: { ...process.env, VENICE_NATIVE_TEST_NODE: process.execPath }, stdio: 'inherit', timeout: 90000 });
if (result.error) console.error(result.error.message);
process.exit(result.status ?? 1);
