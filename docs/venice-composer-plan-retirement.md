# 旧composerのワークフロー生成を共通プラン表示から分離する

Planボタンと /plan で新しいワークフローを生成するrenderer所有者を削除する。
Coreのupdate_planに由来するagentPlan表示、人への依頼userRequests、履歴・保存済みキュー、プロセス表示とCore Stopは別の所有者として残す。
比較元は2ece4ad6。生成済みのstages / objective / receiptと、ui.planBackend・Core instruction設定を削除する移行は行わない。

rendererのDOM、draft状態・生成リクエスト・stage編集と送り出し、専用コマンド定義・CSS・翻訳が対象。
main / preload / shared・拡張のAPIと保存形式は維持する。通常版・個人Chromeは操作せず、実Venice送信とpush / PRは行わない。
専用ケースだけを廃止し、混在していたStop・添付所有者・キュー・Skills・履歴のassertは継続する。

## 所有者を単位に削除する

- renderer chatの352関数中、生成・編集・送り出しを所有した9関数を削除。8関数はそのcallerと残存の共通動作を整理し、335関数の本文は不変。
- Planボタン、preview、/planアプリコマンド、専用CSSと未使用fixtureを削除。実際のSkillとして登録されたplanは残る。
- 引用のblocked callbackは旧prepared planだけが利用していたためcallerと一緒に削除。共通引用の本文・input event・focus / caretのassertは維持・追加した。
- restoreDraftは共通Task actionsと添付を引き続き描画する。旧paintTaskPlanを空のwrapperとして残さない。
- retryPlannedInput、stopCurrentTurn / stopShownTurn、refreshSessionControls、refreshBackgroundProcessesは本文不変。
  保存済みstages / objectiveを再試行する4ケース、Core agentPlan / human userRequests・キュー・プロセス表示の既存検査を残す。
- main / preload / shared・拡張・package / 依存・CIの差分0。旧ui.planBackendを消す移行はない。
- 専用31キーを全13カタログから削除。新規キー0、残存訳の変更0。汎用PlanやGoal進捗・保存キューの説明は残す。
  全キーとカタログごとの収支はoutputs/venice-composer-plan-checks/catalog-retirement.json。

## 廃止した23ケース

旧workflow generatorだけの19宣言・21展開ケースと、混在する添付・StopのPlan専用variant各1件。
共通assertは残し、assert / timeout緩和・新規skipはない。テストファイルの削除もない。

| ファイル | テスト名・対象variant | 件数 |
| --- | --- | ---: |
| `test/renderer-timeline.part3.test.ts` | keeps editable stages and sends the original request with the full workflow exactly once | 1 |
| `test/renderer-timeline.part3.test.ts` | hands plan presentation to queued stages while sending and restores a rejected draft (accepted=%s) | 2 |
| `test/renderer-timeline.part3.test.ts` | the Plan toggle only arms planning; Send generates from the draft | 1 |
| `test/renderer-timeline.part4.test.ts` | blocks an empty stage, deletes it explicitly, and hides the whole dock in settings | 1 |
| `test/renderer-timeline.part4.test.ts` | cancels pending planning without replacing the draft with a late result | 1 |
| `test/renderer-timeline.part4.test.ts` | gives the request back to the composer when a ready plan is cancelled or its last stage deleted | 1 |
| `test/renderer-timeline.part4.test.ts` | keeps completed stages after clearing or replacing the composer until explicitly deleted | 1 |
| `test/renderer-timeline.part4.test.ts` | queues every generated stage in an existing session without Send and preserves them after clearing the composer | 1 |
| `test/renderer-timeline.part4.test.ts` | shows the plan in an idle chat and starts it with Enter, like in a new chat | 1 |
| `test/renderer-timeline.part4.test.ts` | retains a rejected queue admission independently of composer edits and retries as finish only | 1 |
| `test/renderer-timeline.part4.test.ts` | clears the planner prompt and starts a new-chat plan with Enter from the empty composer (pro=%s) | 2 |
| `test/renderer-timeline.part4.test.ts` | does not erase a new composer draft while completed-plan queue admission is pending | 1 |
| `test/renderer-timeline.part4.test.ts` | clearing the complete planner task cancels generation and restores Create plan | 1 |
| `test/renderer-timeline.part4.test.ts` | routes an armed empty-composer plan through the planner and paints only its live progress | 1 |
| `test/renderer-timeline.part4.test.ts` | cancels pending plan generation when its own draft changes | 1 |
| `test/renderer-timeline.part4.test.ts` | retains an existing running chat planner across navigation and accepts its result only in that draft | 1 |
| `test/renderer-timeline.part4.test.ts` | keeps two planner owners independent and ignores a cancelled result after returning to its chat | 1 |
| `test/renderer-timeline.part5.test.ts` | keeps Plan armed and drafts the plan when /plan is typed with Plan already armed | 1 |
| `test/renderer-timeline.part5.test.ts` | does not put Review's conflict request in the composer while a prepared plan is waiting to be sent | 1 |
| `test/renderer-timeline.part2.test.ts` | rejects a late attachment import after the draft owner changed (%s) [plan-replaces] | 1 |
| `test/renderer-timeline.part3.test.ts` | stops the turn it was pressed for before the controls are read again (Plan armed: %s) [Plan armed: true] | 1 |

## 混在ケースの継続先

- 添付importのplan-replacesだけを廃止。新規draft / A→B→A / opening adoption / 同session送信成功・失敗 / retryの6variantは同じassertを残す。
- held-turn StopのPlan armingだけを除き、表示していたturn identity・新しいturnを止めない・送信しないassertを継続する。
- Save taskの空欄・編集中・保存済み判定、裸の/goal、他のslash command、実plan Skillの選択は残す。
- layoutの保存キューとCore agentPlan / userRequests、process Stop / live regionの順序・scroll上限は残す。preview削除後の直前要素はrecoveryStatus。
- quoteの旧Plan禁止部分だけを除き、引用本文・input 1回・focus / caret・非表示toastを確認する。
- 初回対象実行は574 passed / 0 failed、CJS142件成功。ただし既存の混在検査がNodeFilter / CSSの未定義をstderrへ出していた。
  該当stackは共通のquote選択とpin後focus。jsdomが実装するw.NodeFilter / w.CSSを既存のglobal注入へ追加し、pin後のfocus assertも追加した。
  製品側の例外を隠す処理・stubのno-op化・assert緩和では代用していない。

## 再実行

作業checkoutごとに独立したnpm ciを実行し、Node22.23.5を使用する。Electronはそのcheckoutの依存を使い、userDataは各harnessの隔離先。
以下はリポジトリ直下で実行する。通常版・個人Chromeや実Veniceを操作しない。

```sh
npm test -- test/venice-composer-plan-retirement.test.ts test/renderer-timeline.part2.test.ts test/renderer-timeline.part3.test.ts test/renderer-timeline.part4.test.ts test/renderer-timeline.part5.test.ts test/renderer-layout.test.ts test/renderer-skills.test.ts test/renderer-quote-selection.test.ts
npm run verify
npm run build
npm run verify:ui -- composer-ui
npm run verify:ui -- venice-workspace
npm run verify:ui -- settings-layout
npm run verify:ui -- accessibility
npm run verify:ui -- settings-search
```

実画面は合成IPC・隔離Electronによるもの。常用アプリへの反映、実Venice送信、Windows / Linux実機やパッケージ生成とは区別する。

## 完了時点の検証

標準verify全体1回は10,769 passed / 0 failed / 222 skipped、537 passed / 0 failed / 20 skippedファイル（557ファイル）。
通常群10,763 / 198とnative直列群6 / 24の合計。前HEADの10,787 − 専用23 ＋ 新規5 = 10,769。
全556→557ファイルの台帳照合で説明不能な増減0、ファイル削除0、既存skip不変。
通常npm test入口のCJSは別集計で142 passed / 0 failed / 0 skipped。typecheck / build・privacy / notices / native source metadata / ripgrepも成功。
実Electronのcomposer-ui / venice-workspace / settings-layout / accessibility / settings-searchは5本成功。
独立したHealth整列修正と測定値はvenice-health-alignment.mdに分ける。
PNG / JSON94件の存在と非0サイズを確認し、dark / lightのHealth、狭いcomposer、現行Veniceの管理画面を目視した。
証拠はGit除外のoutputs/venice-composer-plan-checks/に保存。常用アプリの再起動・実送信は行っていない。
