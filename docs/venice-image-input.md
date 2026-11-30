# PNG input and Desktop image delivery — 2026-12-01

The existing page panel accepts **one PNG, at most 700,000 compressed bytes, 4 million pixels, 4096 pixels per side**. It shows a preview and Remove action, explicitly says the image will be sent to Venice, and disables changes during the run. Other formats are refused in this MVP. No model is switched or paid inference enabled.

`venice-images.js` is the same bounded-data helper in MAIN and the isolated panel. It runs before send/agent and before panel in the manifest. Desktop result image blocks become a native File input attachment on the next turn. Only a textual image marker enters prompts or browser-authored step history, never base64. Canonical Desktop evidence remains app-recorded under its original local session/run. A manually selected initial image belongs to the browser chat; this change does not introduce another app asset-upload IPC.

The sender requires one native file input, an empty attachment area, a visible filename/thumbnail receipt and an enabled send control. Unknown UI, upload error or timeout fails closed. Stop is checked during preparation and immediately before submit. Image sends never use the text path's Enter nudge. A JSON repair sends another instruction without attaching the same image again. An unresolved image send locks further sends in that document; check/remove native attachments and reload the page before an intentional retry. There is no fallback to raw JSON/base64 or a private endpoint.

## Reproduce the bounded local checks

Use Node 22.23.5 and this checkout's independent `npm ci`. The native prerequisite needs macOS screen and accessibility access already granted:

```sh
npm run desktop:mac
node scripts/verify-venice-desktop-native.mjs
node test/venice-desktop-images.visual.cjs
npm run test:venice
```

The visual script uses the existing local Playwright installation and Google Chrome executable, in an independent headless context. All routes are locally fulfilled or aborted. It loads the actual manifest MAIN script order, including usage.js for SSE traces. It reuses only the separately captured synthetic PNG and native UI text; normal CoS, personal tabs and accounts are not opened.

Observed: native PNG 640×416 / 46,044 bytes; two synthetic UI submissions (initial user-selected PNG, then one Desktop-result PNG), one Desktop tool request. Both Files decoded at the same dimensions/size in real Chromium. No image bytes entered prompt text. Keyboard-opened UI-element details, complete preview and 390px dark / desktop light layouts passed and were visually inspected. Artifacts are worktree-local `.tmp/venice-desktop-images-visual/{image-ready.png,observed-light.png,observed-mobile-dark.png,result.json}`. Presence and nonzero size are checked before PASS.

New CJS cases in the normal `test:venice` route cover bounds/MIME/dimensions, Desktop identity and next-turn attachment, one attachment across JSON repair, initial-image lifetime, Stop before submit, native file input/receipt, unknown selectors/upload timeout, stale-attachment lock and no Enter nudge. New UI tests cover independent consent, ja/en catalog registration, preview/removal/refusal and literal text plus safe image rendering. All earlier CJS cases remain.

## Still required for real vision acceptance

**This establishes the transport and local Desktop observation, not a Venice model's image understanding.** No real Venice send was made. Roadmap item 10 still requires verifying the live page's native file input/upload receipt, confirming a free vision-capable model, then sending only a newly approved synthetic image and scoring its answer. The model's image acceptance and recognition success rate remain unmeasured. Windows/Linux native behavior and other image formats also remain untested here. Do not count a stub's answer as recognition evidence.

The observed artifacts are archived outside the temporary worktree at `outputs/venice-overnight-checks/artifacts/image-visual/`. The model name and live upload selectors have not been verified by the local stub.
