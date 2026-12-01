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

## Windows gateway wiring — WIN-OBSERVE-20261201-1

`721b44ed` fixes a missing adapter, not a measured Windows-native failure. The ordinary Windows Desktop registrar publishes `get_window_state`, not `observe`; the Venice grant admits only `desktop/observe`. Reusing that platform registrar therefore left the Venice name without a handler.

The gateway now loads `registerVeniceDesktopTools` after admission. On supported macOS/Windows hosts it registers only `registerDesktopObservationTool`, using the existing common `computer/index.ts` observation owner. The extracted observation body is character-for-character unchanged. `registerMacOSDesktopTools` still registers the same observation plus its original control/clipboard tools, and ordinary Windows MCP still publishes its original Window2 methods. Venice does not register those control/browser/clipboard tools, even when the registrar exposes their capabilities. The host-only pinned-window policy remains macOS-only and fails closed elsewhere.

Thirteen new portable cases explicitly select the Windows registrar and check the selected platform, real kernel/gateway admission, exact document, same-call replay, canonical attribution, separate PNG blocks and withholding after revocation/live screen loss. They also preserve ordinary Windows vocabulary, macOS observation registration and screen OFF. Native Windows calls are stubbed: these cases do not establish actual UIA/WGC behavior.

Fresh full tests: **10,771 passed / 0 failed / 222 skipped; 545 passed / 20 skipped files (565)**. The only per-file count change from the previous full report is the new file's 13 cases. CJS remains **155 passed / 0 failed / 0 skipped**. Typecheck/build and the existing full macOS native harness passed again; the latter recorded 11 canonical calls, one 640×416 / 46,044-byte native PNG, stdin/poll/replay and owner-isolated Stop. The PNG was visually inspected. Evidence: `outputs/venice-windows-observe-20261201/`.

At the time of this Windows check, Linux still needed an adapter, not merely native verification: `linux_observe` uses string `window_id`/AT-SPI snapshots and a separate display screenshot contract. The following Linux implementation resolves that wiring gap without registering the numeric-window backend or relabeling display pixels as a window capture.


## Linux: read window text or inspect a display — LINUX-OBSERVE-20261201-1

To read a Linux window, first enable the existing **Allow native Linux Desktop access** opt-in and **See the screen**, then approve this run's separate screen checkbox. The existing backend requires Linux `agent-desktop` 1.0.2. No stored setting is enabled by the adapter; screen, write, shell and native control remain independent.

`0684c558` connects `desktop/observe` to the extracted `registerLinuxDesktopObservationTool`. It reuses the existing Linux schema, native owner, browser/own-app exclusions, process/ref checks and error sanitization. Start with a window inventory, then pass a returned **string** ID for text:

```js
desktop/observe({what: "windows"})
desktop/observe({what: "snapshot", window_id: "<returned string id>"})
```

The snapshot has no image. An explicit screenshot is a different operation:

```js
desktop/observe({what: "screenshot", display: 0})
```

This captures the **whole display**, not that window. Its result retains `scope: "display"`, source dimensions and resized dimensions. macOS/Windows-style `window` arguments are rejected, never translated into a display screenshot. Display 1 is refused. Portal denial is not retried. The macOS host-only pinned-window policy remains unsupported/fail-closed on Linux.

For Venice calls only, oversized PNGs are resized in memory to the existing 700,000-byte / 4,000,000-pixel UI budget (each side at most 4096). The bounded attempts use 1280/960/640/320-pixel boxes, without enlargement, against the original authorized pixels; there is only one native capture. Ordinary MCP retains its original `linux_observe` name and image budget. Its `linux_act` schema/body and the ordinary platform/opt-in registration guard are unchanged.

Run authority is rechecked at the existing Linux refusal boundaries, including after version/inventory waits and image processing. Revocation while inventory is pending prevents the following snapshot; revocation, opt-in OFF or screen loss during a portal wait withholds pixels. The Venice registrar never registers Linux input, clipboard or browser tools, even with control exposed. An OFF Linux opt-in produces an explicit refusal before version/native access.

**Validation on this Mac:** 23 new portable contracts and 2 new CJS cases pass; native Linux replies are synthetic. Fresh full results: **10,794 passed / 0 failed / 222 skipped; 546 passed / 20 skipped files (566)**, plus **157 CJS passed / 0 failed / 0 skipped**. Typecheck/build pass. Existing real macOS native chaining, stdin/poll/replay/Stop and isolated Chromium image receipt/light/dark/390px checks also pass after this change. No Linux-native or real-model success is claimed for these tests. Evidence: `outputs/venice-linux-observe-20261201/`.

Windows/Linux native observation, OS notifications and packaged startup still require corresponding OS environments. Existing macOS real-model results are retained as their original trials; this task made no Venice sends.
