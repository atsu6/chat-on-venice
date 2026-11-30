# 旧ページ観測・表示補助とrenderer専用翻訳の整理

比較元は`7f6bcd9c`。現行Venice UIの見た目と、ローカルProject・承認・ツール・履歴・通知・CoreプロセスStopは維持する。

## 削除する所有者と、残す責務

| 削除対象 | 維持する責務 |
| --- | --- |
| load_failure / conversation_deleted / usage_observation | 既存recorder / journal・provenance・保存済みreceiptのACK再送。新しい旧ページ観測は始めない |
| focus_tab / page_note / overwriteNow / tabStatus | 汎用browser-controlとwindow配置、共有設定の保存・nonce付きreceipt |
| cos_sign_in_transfer / session観測 / login watcher / presence報告 | 共通接続・auth・disconnect・pair。Cookieやsessionを取得する代替経路は作らない |
| reveal / follow / image export / title check / repair / worker archive | 共通maintenance、記録されたtab ownership・discard保護・安全な更新判定 |
| activityによる旧ページwake / keep-awake通知 / group-lock連携 | 汎用browser-controlとwake、描画leaseの取得・解放、既存の配置情報 |
| 未参照の旧ChatGPTセットアップ・Goal・自動継続のrenderer説明36キー | 全13言語の残るカタログ、t / ui・言語選択・英語fallback・現行Venice文言 |

8 RPC・26関数・26定数/変数・専用listener5個を削除した。旧発信者は既に削除済みのreader / popupだった。
status / activityに旧page jobが残っていても、ページ作成・移動・再読込・DOM RPC・session fetch・旧HTTP報告を実行しない。

診断のwire形は維持し、`environment.page` / `snapshot.tab` / `status.signInOffer`は明示的にnullとする。
ブラウザー名・バージョン、open / discarded / frozen / loading / grouped / background-windowのtab件数は引き続き報告する。
旧error-page reloadカウンターのreaderは外すが、保存済みkeepAwakeTabs / login flow / reload等を消す移行は追加しない。

共有browser設定の`overwrite` / `durations`保存と、nonceで予約・再取得するreceiptは残す。
保存直後に旧overwriteNowを呼ぶ処理は削除する。削除済みのページ操作を呼んで成功した保存までerror扱いにしない。
新しい停止フラグ・空の代替関数・旧readerのテスト内再実装で置き換えない。

`clf-recorder-ping`等の更新時sending guardや、保存済みreceiptを片付けるexact-close / document guardは残す。
応答のない旧ページを強制的に安全扱いせず、共通記録と更新・削除の保護条件を維持する。mainの旧ライブラリ契約とは別の整理である。

## rendererの削除対象は未参照の長い専用説明だけ

正確な36キーの集合は`test/fixtures/retired-chatgpt-renderer-keys.json`。全13カタログから各36件、計468エントリーを行単位で削除した。
削除前後の辞書を「元の辞書から対象キーを引いたもの」と比較し、残る値とキーを変えていないことを確認した。
13言語はde / en / es / fr / ja / ko / pt-BR / pt-PT / ru / tr / vi / zh-CN / zh-TW。

Babelによる製品src / extensionの文字列参照とraw-sourceを調べ、634個の機能関連キー中68候補を選別した（parse error 0）。
未参照に見えた候補でも、短い状態名や動的に選択され得る文言、共通権限・履歴の説明は残した。
`same workspace you use in ChatGPT`は`src/renderer/plugins.ts`にraw参照があるので削除しない。
`Waiting for ChatGPT`、共有trust / tool permission、保存済み履歴やmainのエラー用文言も据え置く。
現在参照されているSettings / onboardingの専用所有者を外す前に、翻訳だけを消して英語fallbackへ落とす作業はしない。

## 混在テストの共通条件を継続する

| 共通条件 | 継続する検査 |
| --- | --- |
| 描画leaseが応答しない／解放できない場合のmaintenance | 旧repairではなく実browser設定receiptが届くことを検査。既存25秒wait / 40秒testの上限は不変 |
| close送信と同じtransaction内のmaintenance | 実`/closed`の到着と次回alarmを保持。旧chatの再open・repairは実行しない |
| Chrome alarm floor・pairing lifecycle | 各delay・arming件数・paired時のstatus回数を維持。旧repair publicationでcadenceを変えない |
| Background chats windowのMV3復元 | 旧followを起動せず、実background / managedConversations policyを渡してcacheの採用・拒否を検査 |
| manual-close provenance | 旧load_failure RPCの代わりに保存済みtabReusesをseedし、同じdocument / pendingUrl / manualのassertを維持 |
| ブラウザー診断とデータ最小化 | browserのsanitization・全6tab件数・Firefox名を維持。page=nullとDOM probe未呼出しを検査 |
| overwrite設定の正常ACK | 実storageの保存値とreceipt全体を検査し、旧ページ操作をしないことも固定 |

他のextension113定義・desktop-input24定義とFirefox診断1定義は本文同一。Venice work-tab block、残る共通handler10個の本文も同一。
共通assert / timeoutの緩和や新規skipは追加しない。Core exec / stdin / Stop、Venice通知とworkspaceの既存検査は変更しない。

## 廃止した専用ケース

56定義133ケース（extension）、3定義3ケース（desktop-input）、計59定義136ケース。
各表の名前は比較元commitの定義を指す。新規は8 RPC拒否・旧page job非実行1・browser設定ACK1・全13カタログ、計23ケース。

### test/extension.test.ts

| 比較元のケース名 | 件数 |
| --- | ---: |
| checks only a uniquely matching live Web title document ($state) | 9 |
| opens the popup only once ChatGPT confirms the watched login, sending a logout back to the login form once | 1 |
| offers the transfer button only while ChatGPT confirms a signed-in account in the active tab | 1 |
| offers and transfers the watched login even when another window has focus | 1 |
| reports whether it may access ChatGPT (%s) | 3 |
| reports the browser presence with ChatGPT’s answer, asking once per page load | 1 |
| closes only the watched login tab once its session is transferred | 1 |
| reads only the active normal profile and sends only session cookies through authenticated HTTP | 1 |
| rejects content-script requests and denied permission before reading cookies | 1 |
| fails closed for a departed ChatGPT tab without transferring any cookie | 1 |
| rechecks suspended-tab recovery at the browser action (%s) | 7 |
| rechecks suspension after the app grants the reload (%s) | 4 |
| passes conversation_deleted to the app only from a current ChatGPT document, with one exact chat id | 1 |
| browser-only recovery waits for the missing chat and then reloads its exact existing tab | 1 |
| reloads the exact tab holding the chat the app named, and reports it once | 1 |
| claims $reason recovery after the tab scan: $mode | 24 |
| keeps a chat tab that is $page when a no-tab repair finds it (#864) | 3 |
| tells the app why the page held a repair, and neither claims nor reloads it | 1 |
| hands the page the app's own sent texts for its check, and tells the app it cleared one | 1 |
| vetoes the exact browser repair at its last page check: %s | 4 |
| names exactly why a claimed repair took no action: %s (#1086) | 3 |
| preserves the compaction draft at the browser claim boundary: %s | 5 |
| reloads the registry-bound copy when one chat has two tabs | 1 |
| retries a repair whose reload failed | 1 |
| opens the exact chat when the scan proves this browser is not holding it | 1 |
| selects the repair tab before reload without activating the Chrome window | 1 |
| compaction repair focus: %s (#128) | 3 |
| shows a chat the app asks it to open: %s (#882) | 2 |
| reports a chat it could not show | 1 |
| answers a page registering in group %s with keepAwake %s | 3 |
| lets a page go once its tab leaves the app group, and tells it nothing twice | 1 |
| wakes a page whose tab joins the app group after it registered | 1 |
| releases every page when the placement switches back to the window | 1 |
| opens the group for a page Chrome froze before it could hold its lock, then collapses it again | 1 |
| leaves a group it opened open while the user is reading a tab in it | 1 |
| selects a page asking for focus only outside the app group (group %s) | 2 |
| never touches a group the user collapsed or expanded when no app page is frozen | 1 |
| does not follow a selection in tab-group mode | 1 |
| follows the chat selected in the app: %s (#1249) | 3 |
| hands an image export to the tab showing its chat and posts the page's answer, once (#889) | 1 |
| forwards the question a page read and its document start only on the question-changed hold | 1 |
| selects only the exact owned Goal tab without activating Chrome or opening a duplicate | 1 |
| forces an immediate overwrite in known and newly discovered ChatGPT tabs | 1 |
| for reason %s and page status %j reloads %i time(s) | 16 |
| rejects another chat from the repair page check (streaming=%s) | 2 |
| leaves a Temporary Chat open when recovery would reload it | 1 |
| keeps the temporary destination URL when a normal tab starts navigating there | 1 |
| keeps a Temporary Chat open when its pending destination is a regular chat | 1 |
| archives the next chat from a registered ChatGPT page and reports what it said | 1 |
| defers when no ChatGPT page of this extension is open | 1 |
| restores a chat the app archived before its worker is woken (#1701) | 1 |
| never reports a restore as an archive, or the other way round | 1 |
| reports a failure the page could not explain as failed | 1 |
| forwards targeted activity wakes only to matching bound tabs and global wakes to all known tabs | 1 |
| unions unregistered queried tabs with bound tabs and paces sustained cross-tab wakes | 1 |
| merges queued wakes with differing conversation targets for the same tab into an unfiltered wake | 1 |

### test/desktop-input-maintenance.test.ts

| 比較元のケース名 | 件数 |
| --- | ---: |
| executes a due refresh without probing retired input readiness | 1 |
| withholds queued input from a document being refreshed in the same pass | 1 |
| accepts a load-failure report only for the chat its own document shows | 1 |

## 再実行と証拠

Node 22.23.5、各worktreeで独立したnpm ciを使う。通常版のuserData・設定・接続と個人用Chromeには触れない。
実行時だけの`caffeinate -i`はMacのidle sleepによる検査中断を防ぐ。システムの恒久設定は変更しない。

```sh
node --check extension/background.js
npm test -- test/extension.test.ts test/extension-environment.test.ts test/desktop-input-maintenance.test.ts test/venice-page-ui-retirement.test.ts test/renderer-i18n.test.ts test/renderer-i18n-source.test.ts test/main-texts.test.ts test/venice-provider-workspace.test.ts test/venice-notifications.test.ts test/venice-exec.test.ts test/venice-write-stdin.test.ts
caffeinate -i npm run verify
npm run build
npm run verify:ui -- venice-workspace
node scripts/write-extension-stamp.mjs
npm run extension:firefox:stage
```

Electron UI確認は既存`verify-venice-workspace.cjs`の正規入口を使う。隔離userData・合成backendで、実rendererの英語／日本語・1280 / 800px、
履歴とTools & access、Venice導線、旧専用操作が隠れていることを検査する。実在・非0サイズを確認したPNG3件とJSONを残し、日本語の狭幅画面と英語の権限画面を開いて目視する。
個人用Chrome・常用開発アプリへの反映や、実Venice送信の受け入れとは区別する。

Chrome ZIPの必須13資産とFirefox stageのbackgroundをソースとbyte比較し、旧所有者が入らず、ZIPにsrc / test / outputs / .gitが無いことを確認する。
証拠はGit除外の`outputs/venice-page-ui-checks/`。一時worktreeを除去しても、確認済みstage・ZIP・PNG / JSON・全ログと監査結果を保持する。
最終件数・実装commitと失敗の切り分けはfindingsとprogressに記録する。
