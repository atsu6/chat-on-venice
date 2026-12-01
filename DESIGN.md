# Chat On Venice — product UI and documentation

## Direction: a quiet local workbench, not another chat window

People write tasks on the Venice page. Electron owns local approvals, files, results,
history and recovery. Every entry point should make that split clear and lead to one
next action. Keep the existing ferro mark and dark-teal app icon.

## Reference lock

- Primary: the existing production workspace (`src/renderer/styles.css` and the
  `verify-venice-workspace.cjs` renders). Preserve its tonal surfaces, native system
  type, restrained borders, dark/light geometry and visible keyboard focus.
- Secondary: the existing extension-installation dialog. Reuse its actual controls;
  do not create a second installer, pairing flow or permission store.
- Craft: Refero's bundled `copywriting.md` (orientation → action; precise errors)
  and `craft-details.md` (focus-visible; labelled controls). Live Refero tools were
  unavailable; no external designs or private screenshots were uploaded.
- Avoid: decorative feature cards, fabricated connection success, marketing banners
  inside history, gradients, a second composer, or promises of autonomous desktop input.

## Hierarchy and interaction

- Primary action: Open Venice. Secondary: install this fork's extension. Quick start
  is a native dialog with three steps, not a permanent wall of instructions.
- Show the local bridge's listening state and port only. A paired bridge is not proof
  of Venice sign-in, the selected endpoint, model availability or a successful task.
- Preserve history and the local-permission overview. Never auto-send, auto-grant,
  change account settings, or enable shell/screen from onboarding.
- Keep the existing CSS variables (`--bg`, `--card`, `--ink`, `--soft`, `--line`,
  `--edge`, `--accent`, radius tokens). Status colors are for actual state only.
- Guide body: 15px, 1.65 line height; other supporting text at least 14px. Use the
  established system fonts with Japanese coverage. Primary controls have 40px targets.
- At narrow widths, wrap actions and scroll the dialog; never hide the close control.
  Native Escape, focus containment and focus return are part of acceptance.

## README and GitHub copy

- English README with a Japanese counterpart; both describe this Venice fork.
- Lead with the actual task loop and a real renderer screenshot using synthetic data.
- Separate file scope from shell authority and desktop observation. Data sent to
  Venice is explicit. macOS is validated; Windows/Linux device acceptance is deferred.
- No ChatGPT installer links, obsolete workers/Goal promises, paid-plan guarantees,
  simulated screenshots, or unexplained terms such as “upstream”. Credit Chat On Steroids.
- GitHub About copy is a local draft until publication is explicitly authorized.
