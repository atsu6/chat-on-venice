# 旧Goal RPCと拡張カタログの整理

## 独立した3 RPCだけを削除する

比較元は`7cca183f`。backgroundの`goal_open` / `goal_objective` / `goal_ack`と、
対応するdispatcher名、専用`goalMode()`・model待機budgetを削除する。
旧manifestを与えた合成テストでもunknown_messageになり、旧HTTP routeへ転送しない。

最初の一括案は共通settings / journalへ及ぶため自動審査で拒否された。
実行せず、上記3 RPCへ限定した。`goal_draft` / `settings_get` / `settings_set`、
load / drain / journal配信・優先順位は変更しない。保存値も削除しない。
残る202関数と38 HANDLERS、Venice work-tab bridgeは比較元と同じ本文を保つ。
manifest / i18n helper / src / palette / CSS / 依存・workflowは変更しない。

## 未使用翻訳と誤ったメタデータを整理する

全13カタログを残し、4,001件の`content_*`と未使用のmigration警告2件を削除する。
既存の拡張説明はChatGPT向け、action tooltipは通常版CoS名のままだった。
ja/enの説明をVeniceと承認付きローカルツールへ直し、action titleは`Chat On Venice (dev)`にする。
他11言語の旧description / action title計22件は削除し、既存default_locale=enへfallbackする。
`extension_name`と他の残存値は維持する。削除は合計4,025項目、残存は126項目。

共通i18nのgrammar検査用サンプル19項目だけを`test/fixtures/extension-i18n-messages.json`へ分離する。
旧catalog全体やreader実装をfixtureへ移さない。テスト専用の中立キー3種へ置換し、
英独露の既存43 assert・言語選択・fallback・storage競合の条件と期待値を維持する。
実製品のカタログ登録は別の既存／新規テストで検査し、fixtureは配布しない。

## テストの廃止と継続先

| ファイル | 比較元 → 今回 | 処置 |
| --- | ---: | --- |
| extension | 359 → 360 | 旧Goal mode転送・model待機の専用2件を廃止。3 RPCの非転送回帰を追加 |
| goal-errors | 9 → 8 | 旧ページ用Goal説明・unchecked stop翻訳の専用2件を廃止。固定／wrappedキーの正確な対応1件を追加 |
| venice-goal-catalog-retirement（新規） | 0 → 3 | 全カタログの旧キー不在、ja/enメタデータとfallback、削除／保持境界を固定 |
| extension-app-language | 件数不変 | 43 assertを同じ期待値のままgrammarサンプルへ切り離す |
| venice-popup-retirement | 件数不変 | 削除済みreaderキーの保持条件を、現行action titleの解決条件に置換 |

extensionの混在identity検査ではACK部分だけを外し、activity / draftのclient所有者は残す。
main側のopening deadlineの有限値と実呼出しbudgetのassertは残し、削除したworkerとの数値比較だけを終了する。
goal-errorsの他7ケース、mainの説明・dynamic detail・renderer全言語登録の検査はそのまま。

成功ログを全ファイルで照合し、11,119 − 4 ＋ 7 = 11,122、skipは218のままと確認した。
標準verifyは11,122 passed / 0 failed / 218 skipped、533 passed / 20 skippedファイル。
説明不能な増減は0。CJS142件、対象9ファイル420件、typecheck / buildも成功した。
初回失敗と切り分け、配布物・描画の証拠はfindingsに記録する。

## 確認と次の境界

Node 22.23.5、独立worktreeでnpm ciして実行する。node_modulesは共有しない。

```sh
npm test -- test/goal-errors.test.ts test/extension.test.ts test/extension-app-language.test.ts test/extension-i18n.test.ts test/extension-popup.test.ts test/firefox-extension-package.test.ts test/extension-action-popup.test.ts test/venice-popup-retirement.test.ts test/venice-goal-catalog-retirement.test.ts
npm run verify
npm run build
node test/venice-popup.visual.cjs
npm run extension:firefox:stage
```

macOS arm64パッケージ・Chromium ZIP・Firefox stageのcatalogとbackgroundを実ソースと突き合わせる。
macOSのnative起動smokeとja/enのpopup実描画は合成検査であり、個人用Chromeの再読み込みとは別。
この単位では3 RPCとjournalを残した。後続の`venice-composer-rpc-retirement.md`で旧composerと共通設定の所有境界を確認した。
拡張の3 RPCとGoal専用journal優先待機だけを削除し、mainの設定保存・通常journal・履歴・承認・ツール・通知を残す。
実Venice送信、通常版の停止、push・PRは行わない。
