# 旧ChatGPTカタログ・コネクター同期の廃止

比較元は`607b7121`。削除済みcontent readerを必要とするカタログ観測とコネクター設定同期を、拡張側の実行所有者ごと削除した。
外部MCPプラグインの登録・承認・実行台帳、Core kernel、ローカルProject・履歴・通知のmain実装は変更しない。

## 削除と保存の境界

| 削除するもの | 残すもの |
| --- | --- |
| model_catalog / project_catalog | mainのmodels / Project APIと保存値、Veniceのモデル選択とローカルProject |
| plugin_refresh / core_plugin | mainのplugin claim / complete / enrollment・tools台帳、外部MCP plugin manager |
| model picker / plugin settingsの補助タブ生成・観測・再開 | 汎用browser-control、共通createChatTab、通常inputの所有者・再試行・描画lease |
| model専用のin-flight除外とhandoff / load-complete wake | 通常inputのdocument / epoch / pinned / pendingURL / idle proof条件 |
| 専用のprocess-local flight / target変数 | 保存済みmodelCatalogOwner / modelCatalogTarget / pluginRefreshOwner / ownCoreApp |

比較元の製品で4 RPCの発信者は既に無い。`43b7eb31:extension/content.js`の
1023行（Core）、1488行（Project）、14620〜14762行（plugin）、14856〜14868行（model）が旧発信者だった。
backgroundのmaintainが旧status publicationからモデル・pluginの補助タブを起動していたため、その所有者も一緒に削除する。
APIのcallbackだけを外して未完了の補助タブを残す形にはしない。旧storageキーを消す移行処理も追加しない。

モデル専用のtarget guardとowner handoff / load wakeだけを共有inputから外す。
共通のtab再利用条件は維持し、旧catalog markerが残るタブでもdraft / ownershipを尊重する。
project_create / project_unavailableの作成経路はこの単位の対象外。通常版CoSの配布物も変更しない。

## 共通検査を残す

旧plugin補助タブ専用のplugin-refresh-browser-creationを廃止する。mainのplugin-refresh本体・証拠・offer・reminder検査は残す。
extensionの旧Core登録2ケースとProject一覧1ケースを廃止し、現行RPC非転送4ケースを追加する。
既存Core identityの保存値をredeemへ渡す検査は残す。旧readerの再実装をfixtureへ残さない。

| desktop-inputの混在ケース | 継続先 |
| --- | --- |
| hidden home / catalogの描画保護 | 元のassertを維持。legacy marker付きタブも通常inputとして検査 |
| catalogから最初のinputへのhandoff | input prepare / offer・再生成禁止を維持。旧model inspectionの呼出しだけ外す |
| catalog marker上のdraft保護 | 元のassertを維持 |
| departureとinput claimのdeadlock | release / claim / closed / electionのassertを維持。旧model返答だけ終了し、model HTTP非送信を固定 |

新規maintenance検査は旧model / plugin publicationsを含むstatusでも補助タブと旧HTTPが発生せず、保存済みownerを保つことを確認する。
共通assert / timeoutの緩和や新規skipで代用しない。

## 廃止するmodel専用ケース

以下はdesktop-input-maintenance内で旧観測所有者だけを呼ぶ定義。実行時47ケースに対応する。

| ケース名 | 件数 |
| --- | ---: |
| missing models retain the elected Work document without a New Chat or helper fallback | 1 |
| catalog %s cannot authorize a fallback tab | 4 |
| waits for an existing hydrating or busy ChatGPT tab rather than opening another catalog helper | 1 |
| never borrows a command-owned opening for model discovery (allowOpen=%s) | 2 |
| explicit refresh uses one helper without touching a %s user tab | 6 |
| refresh never grants another tab for %s | 6 |
| never forwards page prose as a discovery reason | 1 |
| completes busy-tab refresh through its single helper after hydration | 1 |
| retains the elected observation beyond 35 seconds until the app request deadline | 1 |
| elects the usable chat when an older Settings tab reports its composer hidden | 1 |
| recovers model observation custody across MV3 restart only for the exact original owner (%s) | 5 |
| never opens a helper for passive model observation, including repeated maintenance | 1 |
| retains model discovery custody when a user closes its elected tab | 1 |
| reuses an idle conversation without opening or navigating a helper | 1 |
| keeps catalog discovery minimized and unfocused even when foreground chats are preferred | 1 |
| retains the completed exact dedicated catalog for first-message reuse | 1 |
| retains a sole completed catalog after its draft clears | 1 |
| preserves a draft on a catalog marker and waits for unreachable old helpers instead of accumulating tabs | 1 |
| adopts the oldest ready catalog and retires only its exact empty duplicate after restart | 1 |
| preserves a catalog duplicate with %s uncertainty | 6 |
| retires a newly hydrated duplicate on existing maintenance after catalog completion | 1 |
| accepts only a requested document observation and keeps the helper open | 1 |
| reserves initial catalog opening before Chrome acts and never retries an ambiguous failure | 1 |
| opens one owned blank catalog tab without blocking maintenance on DOM inspection | 1 |

専用model 47件、plugin補助タブ専用10件、旧Core / Project RPC専用3件の計60件を廃止する。
新規4 RPC拒否＋maintenance非起動1件を追加した。成功ログを全ファイルで照合し、11,123 − 60 ＋ 5 = 11,068、skipは218のままと確認した。
標準verifyは11,068 passed / 0 failed / 218 skipped、532 passed / 20 skippedファイル。
変化はdesktop-input 222 → 176、extension 361 → 362、専用pluginファイル10件の廃止だけ。説明不能な増減は0。
buildとChrome ZIP / Firefox stageも成功。検証経緯とライブ接続の未確認はfindingsに記録する。

## 再実行

Node 22.23.5とworktreeごとの独立npm ciで実行する。

```sh
npm test -- test/extension.test.ts test/desktop-input-maintenance.test.ts test/plugin-refresh.test.ts test/plugin-refresh-evidence.test.ts test/plugin-refresh-offer.test.ts test/plugin-refresh-reminder.test.ts test/venice-electron-provider.test.ts test/venice-electron-ipc.test.ts test/venice-provider-workspace.test.ts test/venice-chatgpt-isolation.test.ts
npm run build
npm run verify
npm run extension:firefox:stage
```

新規5ケースは製品変更前に全て失敗し、変更後の対象10ファイル695件は成功した。CJS142件も成功。
共通main側のplugin-refresh本体・evidence / offer / reminderテストは変更していない。
初回型チェックは追加fixtureのallowOpen型不足で停止し、既存protocolに合わせたoptional field追加で修正した。
製品の入力・拒否条件やテストのassert / timeoutは変更していない。全体の最終結果はfindingsを参照する。
