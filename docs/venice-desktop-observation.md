# Read-only Desktop observation — 2026-12-01

`desktop/observe` now uses `/venice/tools` and the existing native registrar / kernel. It does not expose `computer`, browser control, clipboard or native input. Existing read/write/shell grants stay unchanged. The additional screen checkbox is OFF by default and resets per run. Its warning explicitly says that UI text/screenshots outside the selected folders may be sent to Venice; file roots do not limit desktop observation.

An optional host-only `COS_VENICE_SCREEN_WINDOW` policy can additionally pin a macOS grant to one exact native window. It neither grants screen access nor changes unconfigured runs; scoped UI search shortcuts and screen-fallback images are refused. Setup, cleanup and the successful real-model image chain are recorded in `venice-image-input.md`.

Both the app's live **See the screen** capability and the run's independent `screen` consent are required. An app-owned local session, authenticated tab/document and current run are rechecked before/after the awaited native call and output shielding. `desktopUnattributed` is never enabled. Calls use the original durable at-most-once ledger; original-owner replay after revocation returns the recorded result without recapture, while new calls are refused.

Native schemas, AX refs/frame IDs and OS permissions retain their existing owner. The complete result is limited to 1,000,000 serialized bytes by the Venice ledger; an oversized screenshot is refused, not cut into an invalid image. Reduce `max_width` / `max_elements` and make a new intentional call. Old main/preload callers retain their original default arguments.

## Actual macOS check

From the worktree root with independent `npm ci` (Node 22.23.5, Electron 44.3.0):

```sh
npm run desktop:mac
node scripts/verify-venice-desktop-native.mjs
```

The second command bundles the real gateway/kernel/native owner and launches only the existing inert child fixture from `test/fixtures/desktop-capture-window.cjs`. Native Desktop intentionally excludes its own process, so a parent-owned BrowserWindow is not a valid fixture. It runs read/find/patch and one fixed Node file-verification command against synthetic `mvp/` files in its own `.tmp/venice-desktop-native` root, observes the same child again, and checks the original six canonical calls. It also starts a real stdin process, polls without input, delivers one synthetic line, checks stdout/stderr and same-call replay, then verifies that Stop terminates owner A without terminating owner B. Both owners are finally revoked; the complete history has eleven canonical calls and all five grants are inactive. The file-verification command only reads `mvp/result.txt`; the process fixtures only exchange synthetic text. No network, normal app, personal browser profile or Venice account is used. The window child is closed through its private sentinel. OS screen/accessibility consent must already be granted; refusal is not bypassed.

Observed on this Mac: accessibility=true, screen=granted. Exact child window 3965 exposed 17 AX entries, including `Fixture action` and `Fixture text`. The real native PNG was 640×416, 46,044 bytes, visually inspected with only synthetic content. Same call replay and new-call refusal after revoke passed. Evidence in the worktree `.tmp/venice-desktop-native/{result.json,observation.png}` and `outputs/venice-overnight-checks/desktop-native.log`. The window ID is one observation, not a reusable identifier.

Initial failures were a missing per-worktree native backend (built with the existing script), then the native owner's intentional own-process exclusion (fixed by the existing separate child fixture). Neither required relaxing product safeguards. macOS was exercised; Windows/Linux native behavior has not been measured in this task.

## Tests

`test/venice-desktop.test.ts`: nine deterministic macOS-adapter contract cases on any host (real platform dispatch is checked separately above) covering old grants, native admission/record/replay, sender and surface ownership, control refusal at both gateway and kernel, schema/global permission checks, mid-call revocation/live permission loss, image content, output budget and explicit app consent. The shared grant/i18n UI tests are retained. The whole-suite result is recorded in `venice-overnight-20261201.md` after the combined candidate.

Original synthetic artifacts are preserved outside the temporary worktree in `outputs/venice-overnight-checks/artifacts/native/`; chained result `chain.json` and `mvp/result.txt`.


## Final local acceptance

`e50e81f8` extends this existing harness rather than introducing another process manager. With `COS_VENICE_SCREEN_WINDOW='{"title":"CoS owned desktop fixture 0"}'`, three consecutive final runs passed the pinned-window chain and real stdin/poll/replay/Stop isolation checks. The 640×416 / 46,044-byte native PNG and eleven canonical calls per run were retained in `outputs/venice-final-regression-20261201/native-full-{1,2,3}/`. `process-lifecycle.json` records the lifecycle checks; the original `chain.json` still describes only its original five-step chain/six total tool calls.

The full acceptance matrix, package isolation command and remaining real-model/other-OS work are in `venice-regression-20261201.md`.
