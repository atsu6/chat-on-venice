# Remaining old-provider owners — 2026-12-01

This is an entry-point audit after Compact / model UI retirement, not a claim that every ChatGPT-named library or saved field has been deleted.

| Owner / source | Present role | Decision |
| --- | --- | --- |
| main/index.ts → chat-provider.ts | Explicitly selects Venice before ready; startup/restoration gates wrap Goal, worker archive, discovery, continuation and auto-connect | Keep the provider fence. Current Venice must not execute these old paths |
| main/ipc.ts / bridge.ts | Fixed IPC and authenticated HTTP reject the old provider channels/routes through `chatgptIpcChannel` / `chatgptBridgeRoute` | Keep refusals and existing library contracts; no broad dispatcher bypass |
| main/session/input.ts / goal.ts | `requireChatgptAutomation()` rejects live old-provider execution | Retain saved InputEntry/receipt/retry semantics, do not remove common local Project or stop logic |
| extension/manifest.json | Venice-only MAIN/ISOLATED registration | No ChatGPT content/fiber/DOM reinjection. New shared image helper does not widen matches |
| extension/background.js | `chatgptBridgeEnabled()` gates installed/startup/alarm/retry and message paths; Venice grant lifecycle is separate | Existing dormant compatibility/ACK state is not a startup authority. Keep stored data, no ChatGPT recovery watcher reintroduced |
| renderer/chat-models.ts | Recorded labels, passive catalog state and headless exact-default/retry admission; no picker/listener/slider | Keep shared label/retry compatibility; Venice boot does not request model discovery |
| renderer/chat.ts | Ordinary draft/retry, history, local Project, Core plan / human requests and Core process Stop | Their protected owner functions are byte-identical to baseline d8867752; only retired UI and new approval presenter changed |
| renderer/locales and shared types | Saved compatibility vocabulary and common translations | Existing translations/types are unchanged; do not delete a catalog string merely because its old control was removed |

`outputs/venice-overnight-checks/preservation-audit.json` lists the ten unchanged shared renderer owners, eleven unchanged contract/config/notification/recording/build files, exact added ja/en keys, and seven changed renderer functions. Package identity and userData configuration are untouched. The standard provider/IPC/lifecycle tests remain in full regression.

Old browser send/Goal/worker/compact libraries still exist behind these fences. Physical deletion needs another ownership-level task; it is not required to enable read-only Desktop, and is not represented as done by this audit. Windows/Linux behavior is not inferred from macOS evidence.
