# PNG input and Desktop image delivery — 2026-12-01

The existing page panel accepts **one PNG, at most 700,000 compressed bytes, 4 million pixels, 4096 pixels per side**. It shows a preview and Remove action, explicitly says the image will be sent to Venice, and disables changes during the run. Other formats are refused in this MVP. No model is switched or paid inference enabled.

`venice-images.js` owns the bounded-data contract in MAIN. Its generated, checked-in `venice-images-isolated.js` mirror provides the same contract before the isolated panel. The two browser URLs must be distinct: Chromium deduplicates content-script paths across registrations. Desktop result image blocks become a native File input attachment on the next turn. Only a textual image marker enters prompts or browser-authored step history, never base64. Canonical Desktop evidence remains app-recorded under its original local session/run. A manually selected initial image belongs to the browser chat; this change does not introduce another app asset-upload IPC.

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

## Live acceptance: manual PNG passed; Desktop image chain pending

On 2026-12-01, the real Venice Web UI accepted the synthetic PNG through the shipped panel and native File input. One inference send returned all expected content correctly: **R7Q2**, **three red circles**, **two blue squares**. HTTP 200, `response.completed`, canonical completion history and grant revocation were confirmed. The result is **one successful trial out of one**, not a local model stub.

Roadmap 10 remains in progress: its target is a Desktop screen reaching the model. The native-observe → automatic next-turn PNG path has passed local/synthetic checks, but was not exercised against a real model in this read-only run with Desktop OFF. Other formats, broader recognition coverage and Windows/Linux native behavior also remain untested. The earlier local visual artifacts are archived at `outputs/venice-overnight-checks/artifacts/image-visual/`; the live result is `outputs/venice-vision-live-20261201/result.json`.


## Live preflight and image-model guard — 2026-12-01 (VISION-PREFLIGHT-20261201)

The user approved one new synthetic chat, one PNG and at most two inference sends, read only with write/shell/Desktop OFF. At this preflight stage, uploads and inference sends were both zero; the later live result is below. The dedicated card is `outputs/venice-vision-live-20261201/synthetic-vision.png` (640×400, 11,575 bytes); its answer key stays local and is not part of the instruction.

The page's own model-catalog GET response identified the selected plain Private **GLM 5.3 Flash** as `z-ai-glm-5-3-flash`, active, `usesCredits: false`, `supportsMultiModal: true`, maxImages 10. This is an observation, not a permanent free-model allowlist. The catalog also contains a credit-consuming E2EE model with the same display name: display text alone does not prove pricing or internal model identity. Recheck the selected variant and current metadata before the actual send.

The [Venice FAQ, “Can I upload images into Venice?”](https://venice.ai/faqs/all) describes automatic switching for non-vision models. The image sender now requires one nonempty native `[data-testid="minds-chat-agent-model-label"]` inside the composer form, pins that displayed name through upload and checks it immediately before submit. Unknown/ambiguous labels stop before attachment; a changed label stops inference, leaves the unresolved-attachment lock in place and never switches back or retries. Text-only sends do not acquire this new precondition. This guard does not replace the separate current free/vision-capability check.

Live read-only DOM inspection also confirmed the single `minds-chat-file-input` is inside the textarea's form (the form has no id). No file-input selector change was justified.

Checks: UI sender 31 passed, including four new model-guard cases; normal CJS route 153 passed / 0 failed / 0 skipped. Typecheck and build succeeded. The updated isolated Chromium check completed two synthetic image turns and one Desktop request, decoded both Files and passed light/dark/390px inspection with external requests 0. It reused the earlier valid synthetic native screenshot from `outputs/venice-overnight-checks/artifacts/native/`; this is not a new native AX or model-recognition measurement. Fresh visual outputs are `.tmp/venice-desktop-images-visual/`, logs are `outputs/venice-vision-live-20261201/`.

The dev app alone is running on port 8766 with the existing dedicated userData; `/hello` reports version 2.1.55, bridge 15, paired true. Normal CoS remains running on 8765. Applying the extension change initially required a **manual reload of Chat On Venice (dev) and the dedicated Venice test tab**: the browser tool refused access to `chrome://extensions/`, and no alternate route was used. No live image result was available at that preflight stage; the later acceptance below supersedes that gap.


## Correcting the real extension injection — VISION-ISOLATED-20261201

The user's reload was confirmed: the installed manifest matched this checkout. Selecting the synthetic PNG in the panel nevertheless raised `Cannot read properties of undefined (reading 'MAX_BYTES')` before any native Venice upload or inference. The live debugger script list showed `venice-images.js` in MAIN and bridge/panel in ISOLATED, but no image helper in ISOLATED. Both the native file selector and the selected plain Private free/vision model were present; this was not a model rejection.

The manifest had reused one script path in two worlds. Chromium's [script injector](https://chromium.googlesource.com/chromium/src/+/41c1974ee45429b56c6d0872d8ef010b1c7640a3/extensions/renderer/user_script_injector.cc) skips paths it already injected; the [injection owner](https://chromium.googlesource.com/chromium/src/+/HEAD/extensions/renderer/script_injection.cc) keys that bookkeeping by extension. The observed live script list matched this path deduplication. Earlier synthetic visual checks manually inserted the helper in each world and therefore did **not** establish correct manifest injection. Their File decode and bounds evidence remains valid, but live-extension readiness was unverified.

Only `venice-images.js` is editable source. Run `npm run extension:images` to regenerate `venice-images-isolated.js`; never edit that mirror. Dev/build hooks and the packaging script run this generator before use/stamping. Firefox staging regenerates inside its output directory after copying, without modifying the source tree. No new dependency, permission, model switch, private endpoint or alternate authentication route is involved.

Two new normal-route CJS cases enforce exact generated-source equality and simulate Chromium's per-path deduplication across separate worlds, requiring a working image validator in both. Existing manifest assertions now require the distinct ISOLATED filename; all seven visual consumers load that generated entry. The package test also checks its presence and bytes. No test or assertion was removed, skipped or relaxed.

Targeted Vitest: 214 passed / 0 failed across four files; typecheck/build and the updated real Chromium File/preview/next-turn test succeeded (two synthetic turns, one observation, external requests zero). Fresh visual artifacts are `outputs/venice-vision-live-20261201/visual-isolated/`. The final normal `npm test` passed: Vitest 10,750 passed / 0 failed / 222 skipped, 543 passed / 20 skipped files (563); CJS 155 passed / 0 failed / 0 skipped. The two newly added cases are CJS; existing Vitest counts and skips are unchanged. Earlier stale manifest/hook expectations and their corrections are recorded in findings.

At the end of this repair, the live allowance was unused: uploads **0**, inference sends **0 of 2**. The user subsequently reloaded **Chat On Venice (dev)**, and the dedicated tab was reloaded for the successful live check below. Normal CoS stayed separate.


## Real Web UI result — VISION-LIVE-20261201-1

The approved allowance was one new synthetic chat, one PNG and at most two inference sends, read only with write/shell/Desktop OFF. **One send was used; no second send or repair was needed.** The operator rechecked the current native model catalog: the selected plain Private GLM 5.3 Flash corresponds to active `z-ai-glm-5-3-flash`, `usesCredits: false`, `supportsMultiModal: true`, maxImages 10. The checked menu item was Private, not the same-name paid E2EE variant. Its visible name stayed unchanged through attachment and completion. This inference request contains no model ID, so the selected variant is evidenced by UI/catalog, not a fabricated wire field.

The 640×400 / 11,575-byte card was previewed in the actual isolated panel and submitted through the native composer. The captured POST was `outerface.venice.ai/api/inference/chat/agents/venice`, HTTP 200, recon record 1 with body read complete and `response.completed`. It is multipart: a `request` JSON part plus one binary `synthetic-vision.png` part, `image/png`, exactly 11,575 bytes. Neither the image's base64 nor the answer code appears in the request JSON. CDP returns this binary post body with `base64Encoded: true`: decode it before reading multipart fields, rather than parsing it as JSON.

The model returned `action: done` and: **大きな英数字は「R7Q2」。図形は赤色の円（丸）が3個、青色の正方形（四角形）が2個。** All three local scoring checks matched the image-only answer key. No local tool was called. Native browser text and the panel result/revoked state were inspected and captured as CUA inline crops.

The app's canonical history contains `started` → `completed` (seq 1–2) with that full answer. Stop then disabled the control and displayed revoked; the durable grant has `active: false`, read/find only, write/shell/screen false, and the root contains only the synthetic PNG. Completion deliberately stays completed after revocation rather than being rewritten as stopped. Runtime identifiers and the chat URL are kept only in ignored `outputs/venice-vision-live-20261201/result.json`; no credentials or raw payload were exported. Normal CoS stayed running; no push.

Reproduce only with a valid new real-send allowance: use a fresh scoped read-only run, verify the current free/vision variant, select the card in the panel, ask for its code and colored shape counts without supplying the answers, set maxSteps 1 / maxSends 2, approve only its synthetic root, compare the completed answer, then Stop and check canonical completion plus inactive grant. The unused send is not permission to broaden this run to Desktop. The next live Desktop-image chain needs its own screen scope and synthetic-screen transmission authorization.
