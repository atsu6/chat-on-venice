# Compact / Resume renderer retirement — 2026-12-01

Commit `3bf42f8b` removes compact/cancel/resume controls, late summary offers/timer and `/compact` app command. Recorded compaction requests, briefs, handoffs and resume narrative stay readable. Core plan, human requests, context estimate, queue and Core process Stop keep their owners; an actual Skill named compact still executes.

| Retired test file | Case | Count |
| --- | --- | --- |
| renderer-timeline.part1 | retires %s control status when leaving its session, including late IPC and locale refresh | 3 |
| renderer-timeline.part3 | controls the selected session without submitting another user message | 1 |

Four new retirement cases replace these four. Mixed A→B→A, late detail, recovery and handoff-history checks keep their assertions; only removed-control/status assertions are removed. Config / saved InputEntry / receipts and main APIs are not migrated or switched off. The synthetic composer harness drops only compact/resume actions and keeps shared interactions.

Related eight files: 498 passed / 0 failed. Typecheck/build and real isolated Electron composer passed. Evidence: `outputs/venice-overnight-checks/compact-{targeted,typecheck,build,native}.log`. The final combined whole-suite ledger is linked from `venice-overnight-20261201.md`.
