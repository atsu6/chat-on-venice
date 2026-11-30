# Legacy model picker retirement — 2026-12-01

The hidden ChatGPT model/effort menu, slider, explicit reload and /model /reasoning app commands are retired. The existing module keeps recorded labels and headless saved/default model admission for durable retries. Exact requests are never silently replaced by Automatic or a different supported effort. Main / preload / saved config and InputEntry contracts remain unchanged.

Real Skills named model/reasoning still execute as authored directives. Context estimates, Core plan / human requests, queue and process Stop remain. Venice boot never requests ChatGPT model discovery.

## Case ledger

Retired cases only exercise removed controls; mixed tests retain catalog generation fences, A→B→A ownership, saved retry/default admission and actual send payloads.

| File | Retired case | Count |
| --- | --- | --- |
| `test/renderer-chat-models.test.ts` | opens the model list as presentation only and returns focus through both Escape boundaries | 1 |
| `test/renderer-chat-models.test.ts` | switches the current model between minimum and maximum effort with interruptible feedback (reduced motion=%s) | 2 |
| `test/renderer-chat-models.test.ts` | derives the effort shortcut from slider, session and account changes and disables it without two available efforts | 1 |
| `test/renderer-chat-models.test.ts` | shows pending reasons and failed refresh separately from usable cached choices | 1 |
| `test/renderer-chat-models.test.ts` | opening an empty or pending picker requests models immediately without a separate refresh | 1 |
| `test/renderer-chat-models.test.ts` | offers every observed model, including GPT-5.5 and future models, separately from effort | 1 |
| `test/renderer-chat-models.test.ts` | disambiguates duplicate account model labels by their observed lane | 1 |
| `test/renderer-chat-models.test.ts` | renders the two observed Pro generations separately and sends their exact selection identities | 1 |
| `test/renderer-chat-models.test.ts` | replaces loading with the backend failure reason and an enabled retry control | 1 |
| `test/renderer-chat-models.test.ts` | uses observed composer choices and clears incompatible effort on model change | 1 |
| `test/renderer-chat-models.test.ts` | offers only observed models, prefers supported GPT-6 High, and replaces a removed account selection | 1 |
| `test/renderer-chat-models.test.ts` | keeps model provider order and restricts the slider to the selected model’s observed efforts | 1 |
| `test/renderer-chat-models.test.ts` | offers GPT-5.6 Pro and GPT-6 Pro with distinct observed model identities | 1 |
| `test/renderer-chat-models.test.ts` | keeps the trigger consistent with send admission during reload and a removed effort | 1 |
| `test/renderer-chat-models.test.ts` | glides the effort thumb, picks the nearest effort, settles on release and steps by keys | 1 |
| `test/renderer-timeline.part5.test.ts` | opens the model picker with /model (/reasoning opens the same picker) | 1 |

New retirement tests: four cases (en/ja boot, actual model/reasoning Skills). Net −13 cases; no skip or timeout change. Full-suite accounting follows on the combined Desktop/image candidate.

## Evidence

`outputs/venice-overnight-checks/model-targeted.log`: initial nine files, 488 pass and two failures in obsolete picker-related fixtures. The exact-default refusal fixture now starts without a model list to exercise its original unavailable-discovery premise; slash command assertions explicitly exclude the retired commands. `model-repair.log`: five files, 336 passed / 0 failed. Remaining seven initial files passed. Typecheck and build succeeded. The real isolated Electron composer harness passed: context click/Escape, Add menu in 13 languages and 200% zoom, retained model on durable send, queue, plan and Stop, widths 640–1440. `model-native.log`; screenshots `.tmp/composer-ui/` in the worktree. The 640px render was inspected: controls fit one row; no retired menu or empty slot.

The first combined regression caught the unused `ph-brain` CSS mapping left after the model control was removed. That mapping was deleted; the icon-font assertions are unchanged. Archived valid render captures are in `outputs/venice-overnight-checks/artifacts/composer/`; old model-menu screenshots from previous checks are not acceptance evidence.
