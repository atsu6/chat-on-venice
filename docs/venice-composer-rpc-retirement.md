# 旧composer RPCと共通設定・記録の境界

比較元は`6f56a53d`。前回は所有境界を未確認として保持した3 RPCを、共通設定・記録から分けて削除した。

## 削除する入口と、残す所有者

| 対象 | 削除するもの | 残すもの・根拠 |
| --- | --- | --- |
| settings_get / settings_set | 拡張backgroundの旧composer用RPCとdispatcher名 | Electronのsettings:save IPC、preload.saveSettings、mainのGET / POST /settingsと保存値 |
| goal_draft | 拡張backgroundの旧ChatGPT自動継続RPCとdispatcher名 | mainの旧ライブラリ契約とVeniceのprovider拒否、Core・承認・履歴・通知 |
| Goalのjournal待機 | deliverConversationJournal、journalPreferencesとその優先選択、nextJournalBatchの専用preferred引数 | 通常の2枠配信・同一chat直列化・fairness・失敗保持・ACK barrier・persist cadence |
| journalCountForConversation | 削除しない | Goal以外にも管理タブ閉鎖・idle判定が参照する |

比較元の製品ソースでは、3 RPCの名前が出るのはbackgroundの定義とdispatcher名だけで、利用者はなかった。
削除前の`43b7eb31:extension/content.js`にはsettings_get（7370行）、settings_set（8613行）、
goal_draft（11320 / 11479行）の送信がある。このreaderは`bbf1d018`で削除済み。
CJSのvenice-bridgeにあるsettings_set文字列は、偽装messageを拒否する検査であり利用者ではない。

settings_getは旧New ChatのGoal表示用、settings_setはautoCompact / loopAfterTurn / goal / loopだけを送る。
共通設定は`src/preload/index.ts:308`のsettings:saveから`src/main/ipc.ts:1149`の所有者へ届く。
拡張の言語はi18n_catalog / storage、配色はappAppearance storage、Venice接続は専用transportを使う。
これらの入口、条件、保存値は変更しない。mainの/settings APIも削除しない。

比較元でjournalPreferencesを追加・削除する唯一の所有者はdeliverConversationJournalで、唯一の呼出し元はgoal_draft。
その優先分岐を外しても、通常のselectJournalBatchのfairness分岐は同じ条件で残る。
load / drain / deliverJournalBatch / persistJournal、command ACKの保存と拒否条件は変更しない。
旧storageの消去や書換えではなく、削除済みUIにだけ属する入口を除く。

## テストを残す境界

旧settings転送・旧settingsの会話照合だけの2ケースを廃止する。
混在するjournalの2枠並行・同一chat非重複・ACK custody・503時の保持・後続retry・activity client所有者は残す。
旧Goal待機をトリガーにしていた箇所は、通常の配信完了またはstatusによるretryで観測し、同じ記録条件を検査する。
旧GoalのHTTP呼出しとその専用エラーだけを終了し、共通条件のassertは残す。

新規3ケースは旧manifestの合成workerでもRPCがunknown_messageとなり、/settingsと/goal/draftへ送らず、
保存済みappLanguageを保つことを検査する。実行結果と件数収支はfindingsに記録する。

### 廃止ケースと混在ケースの継続先

廃止するのはextension.testの次の2ケースだけ。

- forwards auto-compaction writes with the source tab conversation so the app can reject worker authority
- refuses a settings write that names a different conversation than the source tab owns

| 混在ケース | 継続する検査 | 終了する旧Goal部分 |
| --- | --- | --- |
| slow chatと別chatの配信 | 2枠・同一chat非重複・B1/B2の順序・未配信Aの保持 | Goal draftの送信／成功 |
| command receipt custody | ACK barrier・503の保持・別chatの配信・後続retry | Goal専用transcript_not_delivered |
| final assistant rowのretry | 通常statusから/events成功後にだけjournalが空になる | Goalより前に配信する順序条件 |
| activity client identity | source tabのclient=73 | Goal draftのclient転送 |
| 配信不能なfinal row | status retryを実際に観測し、row保持・Goal送信0を確認 | Goal専用503戻り値 |

通常retryはfire-and-forgetなので、経過時間ではなく配信後の同じjournal状態をwaitForで確認する。
既存timeout値は変更しない。共通main側の設定・承認・記録の検査も変更しない。

## 再実行

Node 22.23.5、worktreeごとに独立したnpm ciを使う。

```sh
npm test -- test/extension.test.ts test/venice-goal-catalog-retirement.test.ts test/venice-electron-provider.test.ts test/venice-electron-ipc.test.ts test/venice-provider-workspace.test.ts test/extension-app-language.test.ts test/extension-appearance.test.ts test/extension-in-page-look.test.ts test/venice-chatgpt-isolation.test.ts
npm run build
npm run verify
npm run extension:firefox:stage
```

新規3ケースは製品変更前に全て失敗し、変更後に成功した。対象9ファイル443件とCJS142件が成功。
標準verifyは11,123 passed / 0 failed / 218 skipped、533 passed / 20 skippedファイル。
11,122 − 2 ＋ 3 = 11,123で、全ファイルを照合して説明不能な増減は0、skipは不変だった。
buildとChrome ZIP / Firefox stageの実収録も成功した。証拠はGit除外のoutputs/venice-composer-rpc-checks、検証経緯はfindingsを参照する。
