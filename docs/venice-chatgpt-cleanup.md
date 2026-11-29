# ChatGPT専用部分の整理

## まず、拡張の起動と接続をVeniceだけにする

通常版CoSとVenice開発版を同時に使う際、開発用拡張がChatGPTの観測や復旧を始めないようにする。
文字作業MVPの通し基準と通信失敗経路が確認できたため、2026-11-29に最初の実行境界を整理した。
実装の根拠は`97acff72`。ChatGPTコード全体の物理削除はまだ完了していない。

### 起動・復旧の入口を休止する

`extension/background.js`の`chatgptBridgeEnabled()`が、既存のmanifestのcontent_scriptsを参照する。
Veniceだけを静的登録した現在のビルドではfalse。新たな設定・永続フラグ・ブランド名判定は作らない。
ChatGPTを明示登録するmanifestの場合は既存動作を保持する。

| 入口 | Venice専用ビルドの動作 |
| --- | --- |
| worker起動 / onInstalled / onStartup | 旧CoSへの探索・自動pair、presence送信、journal / ACKの再送、ChatGPT復旧を開始しない |
| `clf-bridge-drain` alarm | 既存の自拡張alarmだけをclearし、再登録しない。古いalarmイベントも処理しない |
| ChatGPTタブの更新・削除・group変更 | ChatGPT観測、ログイン確認、復旧、keep-awake、旧registry更新を行わない |
| login watcher | `/api/auth/session`の実行、ログインタブの移動、session-transfer popupを始めない |
| 旧runtime message | register_document / events / Goal / revival / pair / 旧popup等は`unsupported_provider`。handler実行前に拒否 |
| 旧bridgeのdiscovery | 呼び出しが残っていても通常版への`/hello`探索を開始しない |
| Venice用load | 同じbrowserIdだけを復元・必要なら生成する。旧token / port / journal / ACK / revivalを採用・再送・移行しない |

旧storageを消して無かったことにはしない。古いtokenやjournal等の値はディスクに残し、
現在のVenice所有者へ移さない。明示的なデータ移行・削除は別作業として扱う。

### ポップアップは接続先の確認に絞る

manifestのdefault_popupを`venice-popup.html`へ変更した。
既存のferroマーク、popup.cssのパレット・文字・ボタンを使い、ChatGPTの録画・上書き・session transferを表示しない。
旧popupのソースとテストは、保持しているChatGPT対応コードと一緒に残す。

- 自拡張のこのpopupだけが`cos-venice-status`を要求できる。page / 他拡張 / 旧popupからは拒否する。
- `venice-app-transport.js`のstatusは専用`/venice/hello`による識別だけ。通常版は選ばず、pair / tool / grantを送らない。
- 表示の「見つかりました」は接続先の識別であり、runの許可や実行成功ではない。
- 起動時の1回と「再確認」ボタンだけで確認する。定期pollはしない。
- 見つからない／protocol不一致／app側Disconnectを分ける。tokenをページへ返さない。
- 新規8キーをjaとenのcatalogへ追加した。他言語は既存の英語fallbackを使う。

## 共通基盤と既存のVenice経路を残す

- Electronの承認UI、read / write / shellの独立同意、canonical root / symlink検証。
- `/venice/tools`と既存kernel、read / find / apply_patch / exec_command / write_stdin、run所有のStop・失効・callId台帳。
- Venice作業タブのDOMツール、document照合、navigation / tab-close時の失効。
- session store、既存履歴の読取り・表示、通知の判断とクリック経路。
- 汎用のbrowser-control実装、共通ファイル・Git・プロセス管理のソースは削除しない。
  旧ChatGPT bridgeに属する自動制御ループは休止するが、Veniceの作業タブDOM経路とは別である。

今回は`src/`の変更、既存履歴の形式変更、通常版アプリの操作、既存テストの削除・skip・assert変更はない。
既存の部分worker harnessにだけ、実際のprovider判定と明示的なChatGPT対応manifestを与えた。
その従来dispatcherのassertは保持し、現在のVenice専用ビルドは別の全workerテストで検査する。

## 検証と再実行

正本は`/Users/atsu/chat-on-venice`。Node 22.23.5で実行する。

```sh
npm test -- test/venice-provider-lifecycle.test.ts test/venice-chatgpt-isolation.test.ts test/venice-app-transport.test.ts test/extension-i18n.test.ts
npm test -- test/extension.test.ts test/extension-popup.test.ts test/firefox-extension-package.test.ts test/venice-provider-lifecycle.test.ts test/venice-app-transport.test.ts
node test/venice-popup.visual.cjs
npm run verify
npm run build
```

- 全workerの新規17テスト: 起動・更新・再起動・古いalarm・タブ変化でHTTP / 注入 / 復旧0、
  旧8メッセージの拒否、独立したstatus、通常版の除外、異なる送信元の拒否、
  i18n / Venice tool dispatchとtab-close失効の維持、ja/en登録を検査する。
- 対象5ファイル448 passed / 0 failed / 0 skipped。通常入口のCJSは142 passed / 0 failed / 0 skipped。
- headless Chromeで英語ライト／日本語ダーク、正常・未検出・protocol不一致・app側切断と再確認を通した。
  requestは各言語4件のstatusだけ、overflowなし、axe違反・page errorとも0。
  PNG8件とresult.jsonの存在・非0サイズ、正常と未検出のPNGが異なることを確認してからPASSを出す。
  実PNGも開き、ferro、製品名、文言の折返し、操作ボタンの表示を確認した。
- 出力はGit除外の`outputs/chatgpt-cleanup-20261129/`。`popup-fixed.log`と`popup/`が最終画面の証拠。
  最初のCJS失敗は部分harnessのprovider判定不足、最初の画面失敗は合成i18n応答不足。
  画面の旧製品名キー参照も修正した。最初のログを消して成功へ差し替えていない。

### 最終候補の全体結果

`97acff72`の`npm run verify`は終了コード0。
通常群13,094 passed / 194 skipped（539 passed / 19 skippedファイル）と
直列群6 passed / 24 skipped（1 passed / 1 skippedファイル）の合計は
**13,100 passed / 0 failed / 218 skipped、540 passed / 0 failed / 20 skippedファイル**。
前回13,083成功に新規17件を追加した。skip総数は変わらない。
CJSは別集計で142 passed / 0 failed / 0 skipped。既存のprivacy / notices / native source metadata /
ripgrep / typecheck / Electron解決も成功し、`npm run build`は終了コード0。
既存jsdomの未定義DOMや未実装APIのstderrは残っているが、失敗は0。

通常版PID25120 / 8765（2.1.56）と開発版PID25622 / 8766（2.1.55）は両paired=true、
開発版のactive grant=0を確認した。どちらのアプリもこの作業では起動・停止・再起動していない。
実Veniceへの送信、push・PR操作はしていない。ログは`verify.log` / `build.log` / `health.json`。

## Chromeへ反映するとき

ソース変更だけでは、Chromeに読まれている拡張は更新されない。
開発用の「Chat On Venice (dev)」だけを再読み込みし、その後Veniceの検証ページを再読み込みする。
通常版CoSの拡張・アプリは停止しない。再読み込み自体でモデル送信は行わず、runを作る場合は既存の承認から始める。
この作業では個人用Chromeの拡張管理画面や既存タブは操作していない。

## 次のまとまり

次はElectron側のChatGPT送信・Goal / worker / compact復旧の起動入口と、対応するrendererの操作導線を一緒に整理する。
共有のbridge listener自体を消すとVenice gatewayも消えるので、provider専用の呼び出し元から切り分ける。
その後、参照元がなくなったcontent / fiber / ChatGPT DOM / 旧popup等を、必要な共通部を残して物理削除する。
Desktop AX / visionへの拡張より先に行う。実Veniceの追加送信は今回行わない。
