# 旧Goal / Loopのrenderer所有者を共通の状態から分離する

比較元5c67ca23。非表示のGoal / Loop editor・生成 / cancel・進捗とactive row、app commandを一つの所有単位で削除する。
main / preload / shared・拡張のAPI、Goalの保存値とadmitted InputEntry / receiptは変更しない。共通Core instruction、本文draftのlocalStorage・ローカルProject・承認・資格情報・ツール・履歴・通知・Core process Stopは維持する。
通常版・個人Chrome・実Venice送信・push / PRは操作しない。

rendererのchat / index / skills / provider-workspace・専用CSSと翻訳、直接callerの検証fixtureが対象。
Goalのmode menuをNormalだけの空の殻として残さず、独立したqueueAtFinishは既存sendOptionsへ移して同じid / handler / 条件を維持する。
普通のcomposerはGoal制御値の新規生成・上書きを行わない。新しい入力にはGoal専用objective / automation / loopAfterTurnを付加せず、既存mainの保存状態とprovider拒否を使う。
保存済み入力のretryは元の値を維持し、新たなOFF化・データ消去移行を行わない。

前段で分類した専用25caseは最終diffと照合し、混在16caseの共通assertを残す。旧mode parameterだけを整理する場合も数を明記する。
新規skip・assert / timeoutの緩和で代用しない。実Skillのgoal / loop、共通recovery timer、モデル選択・保存済みキューとCore update_plan / human requests、Core process Stopを継続検査する。

## 残す所有者と変更する入力

- `retryPlannedInput`は本文不変。受理済み`objective / stages / automation / loopAfterTurn`とreceiptをそのまま使う。
- `stopBackgroundProcess / refreshBackgroundProcesses`、human requestsとCore planのAPIは本文不変。旧turn Stopも今回の範囲では変更しない。
- `adoptAcceptedOpening`は廃止した`newChatTasks.delete(from)`の除去だけ。本文draft / 添付の移動と正確なACK選択は維持する。
- `refreshSessionControls`からGoalの投影だけを除き、Core plan / requests・復旧・compact状態の読込を残す。未接続のlocal chatではcompact関連actionも従来どおり隠す。
- 新しい普通の入力にGoalフラグを付けない。既存値を`off`や空文字へ変換しない。provider拒否のmain契約も変更しない。
- `queueAtFinish`のhandler・許可条件は変えず、既存`sendOptions`へ移した。空入力は送らずfocusへ戻る。

## 廃止ケースの全数台帳

専用21宣言 / 25caseを廃止し、混在したdraft navigationから旧goal / loopのparameter laneだけを2case外した。
混在11宣言は共通の契約を継続し、shared recoveryの4variantも残す。テストファイルの削除と新規skipは0。

| ファイル | ケース | 数 | 理由 |
| --- | --- | ---: | --- |
| `test/renderer-timeline.part3.test.ts` | opens the saved task editor from the Goal dock and still closes it on outside clicks | 1 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part3.test.ts` | retains the New Chat objective through Goal, Off and Goal toggles | 1 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part3.test.ts` | the mode-menu pencil edits an objective without switching automation until Save | 1 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part3.test.ts` | disables empty task actions and confirms saving without the old helper sentence | 1 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part4.test.ts` | streams a new Goal opening, queues it once, and displays authoritative delivery failure | 1 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part4.test.ts` | preserves an Off goal and never sends its late generated opening after Off and On | 1 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part4.test.ts` | cancels native Goal generation on %s and ignores stale progress | 4 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part4.test.ts` | shows Loop settling, its real waiting deadline, and generated text in the same row | 1 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part4.test.ts` | names the wait for this chat’s own sub-agents without inventing a countdown | 1 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part4.test.ts` | names the slot wait of a ready Goal message instead of calling it ready | 1 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part4.test.ts` | names the wait for the Goal step reviewer (#1832) | 1 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part4.test.ts` | says a Goal waits for its closed chat, without a spinner or a countdown | 1 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part4.test.ts` | shows Pro Loop delivery before sending and freezes changes made while the opening is being accepted | 1 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part4.test.ts` | keeps Astra %s selected when changing delivery and hides finish choices when finish is disabled | 2 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part4.test.ts` | renders existing-chat Goal draft stages from main controls without starting another request | 1 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part4.test.ts` | says the goal was reached instead of still pursuing it, and only once | 1 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part4.test.ts` | shows the immediate recovery deadline before a draft exists and clears it on fresh work | 1 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part4.test.ts` | reuses the Goal animation for a session-finish draft while ordinary automation is off | 1 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part4.test.ts` | shows the active finish animation after an earlier ordinary Goal save failed | 1 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part5.test.ts` | runs a typed /goal as the Goal command and sends the rest as its message | 1 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part5.test.ts` | leaves a bare /goal waiting for its message | 1 | 削除したGoal editor / generation / lifecycle / app commandだけを検査。backendと共通の記録・権限は別検査で維持。 |
| `test/renderer-timeline.part3.test.ts` | retains the first-message draft and task across chat navigation (%s) — goal/loop parameter lanes only | 2 | 本文draftの往復は1caseで維持。旧modeの2laneだけ廃止。 |

## 混在assertの継続先

| 既存検査 | 継続する共通assert |
| --- | --- |
| renderer-i18nの言語往復 | 旧mode selectを現存browserBridgePortへ移し、値・caret・focus・SVG・authored textを維持 |
| renderer-state.part2のrecording invariant | bridge接続とrecordingの全assertを維持。Goal selectの2assertだけ廃止 |
| renderer-state.part3のrejected / rapid New Chat | 本文復元、20個のlocal session・model・outbox・ACK待ち。Goal APIの不呼出しも検査 |
| renderer-timeline.part2のexact ACK | 新規入力と正確な受理後session選択を継続 |
| renderer-timeline.part3のcontrols / draft | compact・cancel・新規sendなし、本文draftのchat往復・clear・adoption。保存済みplan retryの4variantは変更なし |
| renderer-timeline.part4のopening / recovery / manual draft | IPC受理とACK後も別draftを保持。復旧timerの4variantとvisibleAt、手動本文の保持を継続 |
| renderer-timeline.part5のmodifier | 実Loop Skillのprefixを保ち、Cmd/Ctrl+Shift+Enterのafter-turn配送を検査。実Goal Skillの既存検査も維持 |
| renderer-layout / skills / retirement | mode menuの期待だけを残存attachment / sendOptions・model / reviewへ移し、他のassertは保持 |

新規は5caseのVenice boot / ja,enのDOM所有 / 保存設定と、既存chat普通入力で保存済みGoalを上書きしない1case。
初回新規検査ではfixtureの`strictChatAllowlist`欠落も見つかったため、既存saverが扱うfalseを明示して元のdeep equalityを維持した。
初回関連実行の5失敗は、旧app commandの期待1件と、隠れたrecovery host内にtimer DOMが残ることを見落とした新規assert4件。
可視timerを測る形へ修正し、Window例外guard・既存共通assert・timeoutは維持した。

## native検証の整理

- `verify-goal-progress.cjs`はGoal lifecycleだけの70行で、専用検証とweight entryを廃止した。
- composer、chats-at-once、input-queueの混在検証から旧Goal操作だけを除き、Core plan・queue・pause / Resume・Stop・recovery / historyを残した。
- plan-collapseの独立statusは合成の汎用siblingとして明示。recovery-layoutは削除したGoal行を合成復活させない。
- dropdown-layoutは現存のrecordingStorageLimitとbrowserBridgePortを使い、native pickerのkeyboard / Escape・change1回・幅・翻訳・theme / zoomのassertを維持する。
- Venice workspaceは旧DOMの不存在とgeneration / automation APIの不呼出しを追加検査する。

## 再実行

正本checkoutでNode 22.23.5を使い、worktreeごとに独立した`npm ci`を行う。依存共有は禁止。
Electronの初回lazy installは並列にせず、`node -e "require('electron')"`を1回完了させる。

```sh
npm run typecheck
npm run build
npm run test:venice
npm run verify
npm run verify:ui -- composer-ui
npm run verify:ui -- chats-at-once
npm run verify:ui -- recovery-layout
npm run verify:ui -- plan-collapse
npm run verify:ui -- background-process-dock
npm run verify:ui -- input-queue
npm run verify:ui -- dropdown-layout
npm run verify:ui -- venice-workspace
```

成果物・ログ・全case収支はGit除外の`outputs/venice-goal-ui-checks/`。画面は`native/`、全体は`verify.log`、
不変の関数と13catalogの差分は`preservation-audit.json`。生成物を確認せずPASSとはしない。
通常版・個人Chrome・通知設定は操作せず、実Veniceへの追加送信・push / PRは行っていない。

## 追加で見つけた不具合と修復

1. `:is(#skillPicker, #contextMeterInfo, .send-options)`のID詳細度に対して、delivery popupの表示側だけがclassだった。
   `display:block`や通常の`checkVisibility()`だけでは透明なままでも通っていた。表示側を既存ID`#sendOptions`へ揃え、
   実Electronのnative hover・opacity=1・opacity込み可視性・本文実値・実際のfinish送信まで固定した。修正前の同検査はtimeoutで赤、修正後は成功。
   frameを待ったPNGも開き、本文と実メニューを同時に確認した。focusだけのhidden-window撮影や旧frameを成功証拠にしない。
2. 文字列全数照合は共有`goal-errors`の動的テンプレート3個を取りこぼした。全体初回はそのcatalog契約1件で失敗した。
   parameterized errorの既存値を全13catalogへ元どおり復元した。結果として削除は49キー、追加と既存訳変更は0。
   共通エラーのテストを変えず、単独のgoal-errors / renderer-i18n-sourceは19 passed / 0 failed。
3. 新しいnative queue試験の行を次の編集試験へ残すと、旧行のEditを拾う競合が起きた。
   同fixtureの行を消してrendererへの反映を待ち、既存の開始条件へ戻した。既存assert / timeoutを緩めていない。

## 検証結果

実装`9e5f4b84`。旧Goal / Loop editor・生成 / cancel・進捗・app commandとwindow-localのmode draftをrendererから削除した。
普通の新規入力はGoal専用フラグを作らず、既存の設定・InputEntry / receiptは書き換えない。
Core plan・human requests、本文draft・保存済みretry / 履歴・Core process Stopとmain / preload / shared / 拡張の既存APIは維持する。
独立したqueueAtFinishは既存sendOptionsへ移し、実メニューのopacityとfinish送信まで確認した。

標準verifyは**10,750 passed / 0 failed / 222 skipped、539 passed / 0 failed / 20 skippedファイル（559ファイル）**。
親10,771 − 専用25 − 旧modeのparameter lane2 ＋ 新規6 = 10,750。全ファイル照合で説明不能な増減0、既存skip不変。
CJS142件・typecheck / buildと実Electron8検証も成功。共通の混在11宣言は14caseを維持し、shared recoveryの4variantも残した。

実画面で既存delivery popupのCSS詳細度の不具合を発見し、IDで表示側を合わせて修復した。
全体初回の失敗は共有goal-errorsの動的翻訳3キーの取りこぼし。値を復元し、共有テストを変えず解消した。
専用49キーを13catalogから削除し、残存訳変更0。通常版・個人Chromeの操作、実Venice送信・push / PRは0。
範囲・全廃止名・混在assert継続先・再実行・失敗記録は`venice-goal-ui-retirement.md`と`outputs/venice-goal-ui-checks/`。

最初の全体失敗は`verify-first.log`（通常群10,743 passed / 1 failed / 198 skipped、直列群は未実行）。
修復後は同じ標準入口から再実行し、2群の全559ファイルをbaselineと照合した。最終結果は`verify.log`と`count-accounting.json`。
PNGは現行Veniceの日本語・800px、共通composer、lightのbackground process dockと手動queue menuを開いて確認した。
最終manual queueのPNGは297,593 bytesで、計測した本文と実メニューが同時に描画される。nativeのinput queueは19検査成功。
main / preload / shared・拡張・依存・CIの変更0。chat343関数から専用12関数を除き、残る331関数中319本文は不変。
