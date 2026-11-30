# 旧ChatGPT command / resume / native Stop配送の廃止

比較元は`c044608e`。新しいcommandの取得・実行・再開と、ChatGPTの生成を止める専用配送を拡張から削除する。
CoreのプロセスStop、ローカルProject・承認・ツール・履歴・通知は残す。通常版アプリとその拡張は操作しない。

## 新しい配送と、保存済み記録の後始末を分ける

| 削除するもの | 残すもの |
| --- | --- |
| redeem / ack / command_step | 保存済みcommandAckOutboxのdrain、commandAckPayload、通常journalのACK barrier |
| compact / defer_revival / forget_revival | mainのProject / continuation / recorderの既存ライブラリ契約、保存済みdeferredRevivals |
| stop_redeem / stop_ack / offerStopTurns | Core exec / stdin / poll / Stop、run失効時のプロセスツリーkill、保存済みstopOpenings |
| successor配置・model / effort URL構築・revival offer・専用診断 | 汎用browser-control、共通window配置、既存custodyの描画lease・更新保護 |
| maintain / activityの旧placement / revival / Stop handoff、専用retry理由 | 共通status / activity、記録の所有者検証、権限、接続・presence・通知 |

専用8 RPC・18関数・7変数を削除した。旧content readerは既に無く、現在の製品にRPCの発信者はいない。
旧status / activity publicationが来ても、commandの補助タブ作成・取得・ページ送信は再開しない。
旧manifestのテスト環境からも8 RPCはunknown_messageとなる。Veniceだけの製品manifestでのprovider gateも変えない。

ACK再送は、以前の拡張が既に引き受けた結果をappへ届ける責務であり、新しいSendやStopを実行する権限ではない。
commandAckOutbox、settled、deferredRevivals、stopOpeningsを消す移行は追加しない。旧markerだけを理由にretry alarmを維持する条件は外す。
既存receiptのterminal failureで所有tabを閉じる場合も、従来のdocument / epoch / pinned / draft証明を使い続ける。
focus_tabは既存documentの表示補助で、新しいcommandを取得・配送しないため今回は据え置く。
main / preload / renderer、manifest、Venice本体、依存とworkflowは変更しない。

## 混在テストの共通条件を継続する

| 共通条件 | 検査方法 |
| --- | --- |
| 失敗済みcommandのexact tabだけを閉じる | 旧versionのsource付き保存済みreceiptをseedし、実drainCommandAcksと元のdocument / pinned / draft assertを実行 |
| native Stop receiptのturn identity | 保存済みturnId / client / conversationIdを失敗→再起動→ACK再送して元のassertを維持。新しいStop送信はしない |
| receipt barrier、並列journalの隔離、MV3再起動とdetail保持 | 旧versionがlocal/sessionへ保存したreceiptをfixtureに置き、実drainを呼ぶ。新producerを再実装しない |
| workerのACKとresumeのsettledの違い | 各保存済みrecordを実drainへ渡し、元のsettled assertを維持 |
| ルート変更前のprovisional ACKと履歴の順序 | 保存済みtab/documentのrecordをseedし、実navigation・events・statusでACKが履歴を追い越さない条件を継続 |
| silent pair・401再pairのauth header | 廃止redeemではなく残るactivity RPCを使い、同じtoken列・自動pair・code要求なしを検査 |
| terminal documentのtombstone | 同じdocument ownership guardを通るactivityでtab_closed拒否を検査。旧compactだけを道具にしない |
| 観測したProject URLのhttps / host / scope | 実projectFromUrl関数を抽出して元の4 assertを継続。mainのProject / continuation検査もそのまま |

source抽出終端だけをbackground-windowとCJS bridge harnessの2箇所で移した。失われた終端を無視せず、既存のassertで抽出成立を検査する。
CJS142件のassertと共通window46件は変更しない。廃止・移行以外のextension162定義、desktop-input25定義、Project12定義も本文同一。
新規skipや、共通assert / timeoutの緩和は追加しない。

## 廃止する専用ケース

8定義12件（desktop-input）、28定義35件（extension）、5定義5件（Project successor）、計41定義52件を廃止する。

### test/desktop-input-maintenance.test.ts

| ケース名 | 件数 |
| --- | ---: |
| places an offered worker in its unfocused background window with discard protection | 1 |
| renders an owned fresh worker before its composer hydrates (%s) | 2 |
| opens once and delivers after the elected new page registers | 1 |
| elects an existing %s exact tab instead of opening another | 2 |
| retains spent opening custody across suspension after %s | 3 |
| does not treat query failure or an expired command as permission to open | 1 |
| requires durable opening custody before creating a tab | 1 |
| targets only the registered conversation document, never opens a tab, and ignores navigation | 1 |

### test/extension.test.ts

| ケース名 | 件数 |
| --- | ---: |
| hands a redeeming page this install\'s Core identity with its command | 1 |
| places the successor of a chat %s beside it | 2 |
| relays a page bootstrap step to the app by name and id only (#882) | 1 |
| coalesces model diagnostics without delaying a resume permit or command ACK | 1 |
| discards queued model diagnostics after %s | 2 |
| rechecks a model diagnostic document after asynchronous bridge discovery | 1 |
| authorizes Stop through the real runtime dispatcher and rejects a retired document | 1 |
| forwards compaction ticket, safe source loss, a deferred automatic attempt, and both irreversible dispatch checkpoints | 1 |
| carries destinationLost, and still refuses anything not on the checkpoint list | 1 |
| carries the pre-click message with the dispatch and the proof that a click never reached ChatGPT | 1 |
| checks the current Chrome route for compaction after %s | 3 |
| opens a successor that names no home conversation instead of silently giving up | 1 |
| opens the replacement chat in the window of the chat it continues | 1 |
| reports successor tab creation failure instead of waiting for the command deadline | 1 |
| leaves a successor tab Chrome did create to its page when protecting it fails | 1 |
| reports a missing successor home window instead of waiting for the command deadline | 1 |
| reports a successor home tab that disappears after placement is handed out | 1 |
| leaves a compaction reply that places nothing to the app’s own opener | 1 |
| forwards a replacement chat permit while the tab is still %s | 2 |
| forwards the destination checkpoints a replacement chat sends, which name no conversation | 1 |
| refuses a replacement permit on a %s route | 3 |
| redeems only the command id the page was opened for | 1 |
| never redeems a command this browser already delivered | 1 |
| does not duplicate an exact tab while its replacement document is still loading | 1 |
| does not turn a failed browser scan into absence or an opening permit | 1 |
| keeps an inaccessible complete exact tab as the only revival target | 1 |
| persists revival custody and never recreates its user-closed tab after browser restart | 1 |
| replaces an obsolete deferred wake for the same worker conversation | 1 |

### test/project-successor.test.ts

| ケース名 | 件数 |
| --- | ---: |
| creates one Project successor at the durable source entry beside the source tab | 1 |
| does not inherit a Project from the visible tab when the command names none | 1 |
| trusts the app over the tab, because only the app remembers across a restart | 1 |
| keeps background workers at the root; only resumes have Project entry authority | 1 |
| leaves a chat outside any Project exactly where it was created before | 1 |

## 新規検査と再実行

新規は8 RPC拒否、status / activityの旧publication非実行2件、旧markerによる専用wakeの停止1件の計11件。
最初の10件は製品変更前に全て失敗し、変更後に成功した。専用52件廃止と合わせて差し引き−41件になる。

Node 22.23.5とworktreeごとの独立npm ciを使う。依存ディレクトリを共有しない。

```sh
npm test -- test/extension.test.ts test/desktop-input-maintenance.test.ts test/project-successor.test.ts test/background-window.test.ts test/extension-auto-reload.test.ts test/venice-provider-lifecycle.test.ts test/venice-exec.test.ts test/venice-write-stdin.test.ts test/venice-notifications.test.ts
npm run typecheck
npm run build
npm run verify
npm run extension:firefox:stage
```

対象回帰の成功済み8ファイル203件に、修正後のextension単独320件を合わせて523件を確認した。CJS142件も成功。
Core exec / stdinの合成プロセスでは、authenticated gateway経由のStopが実プロセスをkillし、別runを残す検査も成功した。
型チェック・build、標準verifyが成功した。全体は10,903 passed / 0 failed / 218 skipped、532 passed / 20 skippedファイル。
親の成功ログと全552ファイルを照合し、10,944 − 52 ＋ 11 = 10,903、skip不変、説明不能な増減0を確認した。
変化はdesktop-input 70 → 58、extension 344 → 320、Project successor 25 → 20のみ。他のテストファイルは実行件数不変。
Chrome ZIPの必須13資産とFirefox stageの実backgroundが候補ソースと一致することも確認した。実装commitはfindings / progressに記録する。
証拠はGit除外のoutputs/venice-command-checks/。UIは変更しない。開発拡張の実機反映と実Venice送信は今回は行わない。
