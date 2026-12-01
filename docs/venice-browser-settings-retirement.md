# 旧Browser動作設定と共通の接続・履歴管理

設定の「接続と履歴」から、拡張の切断・bridge port・記録ストレージの容量と空き容量の確認を使う。
旧`agents-browser`のroute IDは維持し、メニューと検索から同じ共有コントロールへ到達する。
比較元は`79fd3f69`。通常版やmain / preload / shared・拡張のAPIは変更しない。

## 削除した所有者と、残すもの

| 削除対象 | 維持する責務 |
| --- | --- |
| backgroundChats / backgroundPlacement / browserOnly / autoRefreshPluginsのUI・保存時再計算・change listener | 保存済み値・未設定とautoRefreshPluginsAsked、mainの既存設定契約 |
| 旧ChatGPTのoverwrite / durationsとrendererのbrowser-preferences | 共通browserPreferences API・extension preference receipt・backendの検査 |
| checkWebChatTitles・autoCompact / autoCompactTokens / handoffLengthのUI | 保存済みsessions / compaction、record=true / retainDays=0の記録不変条件、容量変更 |
| rendererのrefresh offer / reminderとResetの初期化・DOM・専用CSS | backendのplugin状態・修復APIと共有Plugins / 資格情報、更新・通知・Desktop承認 |
| refresh Reset専用の実Electronチェックと、その重み1行 | 現行Venice UI・共有の設定検索と記録管理の実Electronチェック |

旧refresh acknowledgementのlocalStorageは読み書き・削除しない。保存済みschemaや設定をOFFにする移行も行わない。
共有保存ではUIが無くなったthresholdを再計算せず、sessions.advisoryTokens / limitTokensとcompaction.auto / autoTokens / handoffLengthを保持する。
容量の変更はstorageLimitGiBだけを変更する。既存のhandoffPrompt編集は別の所有者なので残す。
ローカルProject・承認・ツール・履歴・通知・CoreのプロセスStop、ファイルと履歴の形式は変更しない。

既存のパレット・カード・文字サイズと、他の設定ページの構成を使う。役目を失った旧説明と重複見出しだけを外す。
新しいページ名と説明はja/enの2キーを直登録し、他言語は既存の英語fallbackを使う。
削除したUIの専用32キーだけ13カタログから外す。共通エラーの`Could not save settings.`と、参照中・動的文言は残す。

## 専用11ケースを廃止し、共通の検査を継続する

| ファイル | 廃止したテスト名 |
| --- | --- |
| test/browser-preferences-renderer.test.ts | reads the extension preferences when its switches come into view, so they are usable without Refresh |
| test/browser-preferences-renderer.test.ts | tries again on a later visit after the extension could not answer, never in a loop |
| test/plugin-refresh-offer.test.ts | offers automatic plugin refresh once, and turns it on with one click |
| test/plugin-refresh-offer.test.ts | remembers "Not now", and stays up when the answer could not be saved |
| test/plugin-refresh-reminder.test.ts | silently baselines connector schemas, persists a changed-schema reminder and rearms only for another schema |
| test/plugin-refresh-reminder.test.ts | does not invent refresh debt when a connector is first published or temporarily absent |
| test/plugin-refresh-reminder.test.ts | dismisses only the reminder and leaves simultaneous extension or update notices visible |
| test/plugin-refresh-reminder.test.ts | does not ask for a manual refresh once ChatGPT confirmed the new schema, and asks again for a later one |
| test/renderer-state.part1.test.ts | saves the background placement from its settings control and restores it on state push |
| test/renderer-state.part3.test.ts | offers the handoff length, starting at the thorough default, and saves a shorter choice |
| test/renderer-state.part3.test.ts | shows unreadable refresh state and allows one explicit reset, including failure and retry |

混在検査のdirty-field・遅延save / reject / retryは、残るworker数・表示時刻のコントロールで継続する。
空の数値入力でも保存値を保持するassert、portとDesktop権限の失敗復旧は残す。
renderer-layoutは全残存コントロールの保存listenerを検査し、削除済みのextension preference例外だけを外す。
旧compact thresholdのケースは、残るworker制限と記録不変条件の検査として継続する。設定検索のfocus / in-view検査は記録容量を対象にする。

新規`venice-browser-settings-retirement.test.ts`は7ケース。
ja/enの専用DOM不在と共有ページの可視導線、旧値とoptionalキーの未設定保持、port保存・paired時の明示Disconnect、
旧preference / refresh APIの無呼出しとacknowledgement保持、削除rendererと残存backendの境界を検査する。
共通/Veniceのassert・timeoutを緩めず、新たなskipは追加しない。

## 再実行

Node 22.23.5、worktreeごとに独立したnpm ciを使う。各worktreeを実行ディレクトリにする。

```sh
npm test -- test/venice-browser-settings-retirement.test.ts test/renderer-state.part1.test.ts test/renderer-state.part2.test.ts test/renderer-state.part3.test.ts test/renderer-layout.test.ts test/renderer-i18n.test.ts test/renderer-i18n-source.test.ts test/venice-provider-workspace.test.ts test/image-storage-ui.test.ts test/icon-font.test.ts
caffeinate -i npm run verify
npm run build
npm run verify:ui -- venice-workspace
npm run verify:ui -- settings-search
```

実Electronでは隔離userDataと合成backendを使い、日本語・英語・1280px / 800pxで共有ページと記録容量dialogを確認する。
空き容量dialogは開いて閉じるだけで、clearImageStorageが呼ばれないことを検査する。
実拡張の切断や、実際の録画の削除は行わない。ポートと記録設定の保存は合成APIで検査する。
PNG / 結果の実在と非0サイズを確認してから成功を報告する。ログ・廃止台帳・件数照合はGit除外の`outputs/venice-browser-settings-checks/`へ保持する。

## 公開後CIのrecovery検査も現行境界へ揃える

CI run `46635286169`では、`scripts/verify-recovery-episode.cjs`の回復履歴検査に混在していた
旧`pluginRefreshOffer`の幅・ボタン配置が失敗した。このカードは上記の承認済み整理でDOMごと廃止済み。
復活させず、同じ通常UI入口で、offer / reminder / recovery DOMの不在、保存済みschema acknowledgementの保持、
旧answer / reset APIの無呼出しを検査する。これは廃止カードだけの幾何assertの置換である。
回復の最新理由・時刻／回数・展開順・focus・警告色・640 / 760px・明暗・回復後に消える共通assertはすべて維持する。

再実行は`npm run verify:ui -- recovery-episode`。合成履歴の旧ChatGPT文言は保存記録の表示用であり、
ChatGPTの再起動・送信・自動修復を開始する試験ではない。実画像は`.tmp/recovery-episode/`に生成される。
