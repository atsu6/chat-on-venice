<p align="center"><img src="artwork/app-icon-source.svg" width="80" height="80" alt="Chat On Venice ferro mark" /></p>

<h1 align="center">Chat On Venice</h1>
<p align="center"><strong>Venice in the browser. Your tools on your computer.</strong></p>
<p align="center">A macOS developer preview with native approvals, local history and read-only desktop observation.</p>
<p align="center"><a href="README.ja.md">日本語</a> · <a href="#start-from-source">Start from source</a> · <a href="docs/README.md">Documentation</a> · <a href="docs/venice-progress.md">Roadmap</a></p>

Chat On Venice connects a Venice conversation to local files and commands. Write a task in the browser's **Chat On Venice panel**, choose access in the Electron app, and follow the actual tool results.

Chat On Venice is an independent project built on [Chat On Steroids](https://github.com/totec448-spec/chat-on-steroids). It uses Venice's Web UI; the original ChatGPT sending, Goal and worker interfaces have been retired.

![Quick start in the actual Electron app](docs/images/venice-quick-start-en.png)

*The actual renderer with synthetic demonstration data. No personal files or live Venice conversation are shown.*

## One task, two places

**In Venice:** write the task, follow tool steps, inspect patch diffs and command output, and read the final answer.

**In the desktop app:** choose the allowed folders and capabilities, review local history, and revoke a task's local access—even if the page panel stops responding.

```text
Venice page panel  →  local bridge  →  approved local tools
                  ←  tool results ←
```

## What works

- **Read and search:** inspect files and find matching lines inside approved roots.
- **Write:** create and edit files through `apply_patch`, with diffs shown in the page panel.
- **Run commands:** separate stdout/stderr, bounded output, stdin, polling and per-run process Stop.
- **Read the desktop:** native UI-element text and PNG input. The Venice tool does not click or type.
- **Keep a record:** instructions, tool activity, results and stop reasons, with history restored after restart.
- **Keep control:** native approval, independent permissions and an app-side list of active local grants.

macOS's basic task loop, notification banner/click and packaged startup have been exercised. Synthetic desktop cards were also recognized through real Venice. Windows/Linux adapters are implemented, but their native device, notification and packaged acceptance is deferred. Natural-image, other-model and unattended long-running performance remain unmeasured. [Evidence and scope →](docs/venice-regression-20261201.md)

## Start from source

These instructions are for the development checkout on macOS, not the original Chat On Steroids installer. The package declares **macOS 13 Ventura or newer** as its minimum. Use Node **22.23.5** (pinned with Volta). Each checkout/worktree needs its own `node_modules`.

```sh
npm ci
npm run rg
CLF_BRIDGE_PORTS=8766 npm run dev -- -- --user-data-dir="$PWD/outputs/dev-runtime"
```

If this development app is already running, do not launch a second copy. The dedicated profile and port keep it separate from a running regular CoS app. The packaged productName/appId are intentionally retained; a packaged build is not an independently identified side-by-side installation.

1. In the app, choose **Install browser extension**, then load this checkout's `extension/` folder. Do not open that folder as a Web page.
2. Check the extension popup's port against **Local bridge listening on port …** in the app. This is endpoint identification, not proof of a completed task.
3. Choose **Open Venice**, sign in, and use the **Chat On Venice panel**, not the normal message box.
4. Start with a synthetic test folder and read-only access. Writing, commands and screen access stay off unless separately allowed.
5. After the task, use panel **Stop** or the app's **Local permissions → Revoke local access** to end its local authority.

The Web UI route does not require an OpenAI API key, a public tunnel or a Venice API key. Use a model available to your account and review its current limits/cost. For image tasks it must support image input. Desktop observation also needs the OS permissions and native helper described in the [getting-started guide (日本語)](docs/venice-getting-started.md).

## Know what you are allowing

| Permission | Scope |
| --- | --- |
| Read / find | The run's approved folder roots; paths and symlinks are checked. |
| Write | Separate opt-in for patches inside those roots. |
| Commands | Separate opt-in. Runs with your user privileges; **not confined to the selected folders** and can access the network. |
| Screen | Separate opt-in plus OS permission. Read-only observation; screen images and UI text may include information outside the selected folders. |

Approved file contents, paths, tool results and selected images can be sent to Venice. Local history does not mean the task's data stays only on this computer. Share synthetic or non-sensitive data first.

Revocation refuses new local tool calls and terminates the run's owned commands. It does not cancel generation already running on Venice or undo a patch already applied. [Local permission controls →](docs/venice-local-access.md)

## Packaging notes

The macOS package is ad-hoc sealed, **not Developer ID signed or notarized**. The original productName/appId and packaging metadata are retained; do not treat a Venice package as a separately identified installation alongside regular CoS.

The inherited Linux AppImage launcher can add `--no-sandbox` when the host disables **unprivileged user namespaces**. That fallback weakens Chromium renderer isolation; it does not turn approved folders into a process sandbox. Linux device acceptance is still pending. [Inherited security limitations →](SECURITY.md#expected-limitations)

## Development and status

```sh
npm test
npm run typecheck
npm run build
npm run verify:ui -- venice-workspace
```

The UI check uses an isolated Electron profile and synthetic backend; it does not send a Venice turn. The source version remains **2.1.55**, with selected shared fixes from Chat On Steroids 2.1.56 and 2.1.57—not a full upgrade to those releases. [Roadmap →](docs/venice-progress.md)

Attestation-based direct transport is **on hold**, not a prerequisite for the working Web UI route. [Current transport status →](docs/venice-attestation-status.md)

## Credits and use

Built on the Electron shell, tools, permissions, recording and notification work of [Chat On Steroids](https://github.com/totec448-spec/chat-on-steroids) and its [contributors](CONTRIBUTORS.md). [MIT license](LICENSE).

An independent project, not an official Venice or Chat On Steroids release. Use your own authorized files and accounts, follow your provider's rules, and stop a workflow if the provider refuses it or issues a warning. Do not use alternate routes to evade restrictions.
