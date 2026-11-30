# ChatGPT専用部分の整理

## 第一段階: 拡張の起動と接続をVeniceだけにする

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
第一段階では旧popupのソースとテストを残した。第三段階で専用部分を物理削除した。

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

第一段階では`src/`の変更、既存履歴の形式変更、通常版アプリの操作、既存テストの削除・skip・assert変更はない。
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

## 第二段階: ElectronのChatGPT送信・Goal / worker起動を休止する

`src/main/index.ts`がready前に`configureChatProvider('venice')`を一度呼ぶ。
`src/main/chat-provider.ts`がこのプロセスの実行モードを所有し、`AppState.chatProvider`を既存IPC経由でrendererへ渡す。
ブランド名、保存済みGoal設定、rendererの独自フラグでは判定しない。
既存のライブラリ呼出し・古いAppState fixtureはChatGPT契約のまま残し、このアプリのentry pointだけがVeniceを選ぶ。

- main起動では、Goalの保存状態、swarm / worker / continuation / worker worktreeの復元、worker archive、
  予約実行のtimer・resume監視、ウィンドウ表示時のChatGPTモデル探索、CoS browserの自動起動、autoConnectを開始しない。
- bridge自体は起動するが、内部の旧command復元、送信・復旧timer、worker再起動listenerも開始しない。
  mainだけで復元を止めると`startBridge()`が独立に再開するため、両方の所有者で止める。
  旧outboxのIPCは空配列を返し、保存済みcommandファイルを読み直して書き換えない。
- send / enqueue / Goal草案・plan / worker spawnの実行所有者と、関連IPCを実行前に拒否する。
  HTTPはorigin / token / protocolの検証後、旧`/input/`・`/goal/`・`/commands/`・`/worker-archive/`等を
  `410 {error: "chatgpt_provider_disabled"}`で拒否する。認証前の情報は増やさない。
- プロジェクトのフォルダー追加は維持し、ChatGPT Projectの作成要求だけを作らない。
  その選択・リンク・再作成用IPCは拒否する。共通設定の保存でworker休止の永続化sinkを要求せず、Venice bridgeを停止しない。
- composer、新規ChatGPTチャット、Goal / model / worker / browser設定、Setup・Scheduled、compact再開・質問編集・回答分岐・ChatGPTのpersonality / writing style設定を表示しない。
  設定検索にも出さず、古い描画処理でhiddenが解除されても復活させない。
  代わりに「Veniceを開く」を表示し、既存の外部リンクAPIでVeniceのページへ進む。指示はページ内パネルから送る。
- Tools & access、共通承認・read / write / shell同意、kernelと5種のファイル・プロセスツール、
  ファイル・履歴の読取り、背景プロセスの停止、Venice通知・クリック経路は残す。
  旧履歴のコピー・保存・bookmarkも維持する。記録を開いても再送しない。

保存済みGoal / multiAgent / autoConnectの設定、旧送信キュー、swarm・continuation・履歴を削除しない。
今回の処置は実行とUIの境界であり、専用ソースや専用テストの全削除ではない。
Tools内のpersonality / writing styleは非表示にして保存値を残す。共通設定そのものをVeniceの指示設定へ転用しない。

### 第二段階の再実行

Node 22.23.5、正本ディレクトリで次を実行する。独立worktreeでは、そのworktreeで個別に`npm ci`する。

```sh
npm test -- test/venice-electron-provider.test.ts test/venice-electron-ipc.test.ts test/venice-provider-workspace.test.ts
npm run verify
npm run build
npm run verify:ui -- venice-workspace
```

新規35件は実行前の拒否、実登録IPC、認証HTTP、旧設定・キューの保持、共通設定保存、履歴とrenderer導線を検査する。
画面の正本は`scripts/verify-venice-workspace.cjs`。実Electronのproduction rendererに合成backendを与え、
1280pxの英語と800pxの日本語、旧履歴の可視表示、Tools & accessへの遷移、旧編集・分岐の非表示、外部リンクの引数を確認する。
本物のVeniceや通常アプリは操作しない。hidden windowのcaptureを一度flushしてからPNGを保存し、
可視本文・選択タイトル、PNG3件とresults.jsonの非0サイズ、page error=0を検査した後だけPASSを出す。

### 第二段階の受け入れ結果

実装は`60bb72f2`。標準verifyは13,135 passed / 0 failed / 218 skipped、543 passed / 20 skippedファイル。
実機のHomeに残ったworker公開スイッチを隠す追補`bc9284da`では、対象6ファイル196件、CJS142件、typecheck / build / 実Electron UI checkが成功した。
この追補はUIと検査強化だけで、共有ツール等の製品コードは変えない。全体と追補の証拠をfindingsで分けている。

正本の開発版だけを同じuserData・8766で再起動し、通常版PID25120・8765を維持した。
実アプリで保持したVenice履歴、共通権限、Tools & access、新しい導線、Homeの旧workerスイッチ非表示を確認した。
実runtimeのworker設定trueをOFFへ書き換えていない。実Veniceへの追加送信、push・PRは行っていない。

## 第三段階: 旧popupと専用翻訳を物理削除する

実装は`d4555f4d`。旧`extension/popup.html` / `popup.js`を削除した。
共通配色・storage読取競合・OSテーマ追従・整数ピクセル調整は`popup-shell.js`へ移し、
実際の`venice-popup.html`から読む。既存の`popup.css`とin-page paletteの共通検査を残す。
埋込みブラウザーのactionも読込済みmanifestに従う。Veniceの接続・権限・APIは変えない。

全13カタログは保持し、旧popupだけが使う`popup_`キー1,515項目を削除した。他のキー・値・書式は変更しない。
廃止機能専用テストの整理はユーザーが明示承認した。15件を廃止し、現行popup・依存・配布物・actionの16件を追加した。
共通・Veniceのassertとtimeoutは緩めず、新しいskipも追加しない。ケース名と理由は`venice-popup-retirement.md`が正本。

### 第三段階の再実行と結果

独立worktreeでは共有node_modulesを使わず、そのworktreeで`npm ci`する。Node 22.23.5で次を実行する。

```sh
npm test -- test/extension-popup.test.ts test/extension-appearance.test.ts test/extension-i18n.test.ts test/extension-in-page-look.test.ts test/extension.test.ts test/firefox-extension-package.test.ts test/verify-release-assets.test.ts test/extension-action-popup.test.ts test/venice-popup-retirement.test.ts
npm run verify
npm run build
node test/venice-popup.visual.cjs
npm run extension:firefox:stage
```

対象9ファイル454件とCJS142件が成功。標準verifyの通常群は13,130 passed / 194 skipped（544 passed / 19 skippedファイル）、
直列群は6 passed / 24 skipped（1 passed / 1 skippedファイル）。合計は
**13,136 passed / 0 failed / 218 skipped、545 passed / 0 failed / 20 skippedファイル**。
前回の13,135件から+1で、skipは変わらない。typecheck / build / notices / privacy / native source metadataも成功した。

実headless Chromeでen/lightとja/dark、4種の接続状態・明示再確認を検査した。
通信は合成status各4件だけ、overflow・axe違反・page errorは0。PNG8件とJSONの実在・非0サイズを検査後にPASSを出す。
成功PNGを開いてferro・製品名・文言・ボタンを目視した。個人用Chromeの拡張再読み込みとは別の検査である。

macOS arm64の実パッケージで、旧2ファイル不在と新popup / shell / 共通依存の実在を確認した。
既存native runtime smokeはMCP / sharp / PTY / tree-sitter / Desktopを検査し、終了コード0。
同じ生成物を実materializerへ与えた合成旧版更新でも、旧2ファイルの除去・安定パス・同一ディレクトリinodeを確認した。
Chromium ZIPとFirefox stageでも同じファイル集合を検査した。これは配布物・更新の検査であり、実Venice送信の追加試行ではない。

証拠はGit除外の`outputs/venice-popup-removal-checks/`。
変更したrelease workflowは収録チェックの対象名だけ。actionlintは変更前後とも同じ既存SC2034警告1件（未使用`attempt`）が残る。
通常版PID25120・8765と開発版PID89081・8766は両paired=true、active grant=0を確認し、起動・停止・再起動はしていない。
実Venice送信、push、PR操作は0。開発拡張への反映は前節の再読み込み手順による。

## 第四段階: content / fiber / ChatGPT DOMを物理削除する

実装は`bbf1d018`。旧`content.js` / `fiber.js` / `chatgpt-dom.js`を削除した。
backgroundの再注入・reader修復・usage差し替え・ブラウザーrevival復旧と専用backoff writerも、呼出し元ごと削除する。
Venice manifest / transport / grant / tool API、汎用browser-controlは変更しない。
共有`app-palette.js` / `overlay.css`とその検査は、ユーザーとの追加確認どおり残した。

旧reader専用13テストファイルと、旧DOM表示・修復だけのケースを廃止した。
混在する承認・共有prompt / marker・recorder / broker・plugin台帳・HTTP MCPは実所有者の検査を残す。
Coreの接尾辞assertは既存の共有命名ケースへ移した。旧ページの抽出／クリックを検証するE2Eとは区別する。
廃止範囲・全ケース収支と継続先は`venice-page-retirement.md`が正本。

### 第四段階の再実行

前節と同じNode / 独立worktree条件で実行する。

```sh
npm test -- test/shell-agent-roundtrip.test.ts test/desktop-input-maintenance.test.ts test/extension.test.ts test/agents.test.ts test/venice-provider-lifecycle.test.ts test/venice-chatgpt-isolation.test.ts
npm run verify
npm run build
node test/venice-popup.visual.cjs
npm run extension:firefox:stage
```

macOS arm64パッケージ、Chromium ZIP、Firefox stageで旧3readerと先に削除した旧popup2ファイルが入らないことを確認した。
実materializerの合成旧版更新でも5ファイルが消え、安定パス・ディレクトリinodeと共有依存が維持される。
UIは従来の配色・ferro・文言を維持し、ja/dark・en/lightの実Chrome描画を確認した。
個人用Chromeの拡張再読み込みや実Venice追加送信は行っていない。最終全体結果はfindingsへ記録する。

## 第五段階: 独立した旧Goal RPCと専用翻訳を整理する

旧goal_open / goal_objective / goal_ackを実装・dispatcherから削除する。
全13カタログを保ち、旧content翻訳と未使用警告を削除する。
拡張の説明とaction tooltipの旧ChatGPT / CoS表記もja/enで直し、他言語は既存の英語fallbackを使う。
共通i18nの言語・plural・fallback検査は19項目のテスト専用サンプルへ切り離し、43 assertを維持する。

範囲、廃止4件・新規7件の収支、再実行コマンドは`venice-goal-catalog-retirement.md`が正本。
macOS arm64のnative smoke、Chromium ZIP / Firefox stageの製品catalogとbackgroundの一致、
テスト専用fixtureのasar非収録、ja/enのpopup実描画を確認する。最終結果はfindingsを参照。
個人用Chromeには開発用拡張の再読み込みで反映する。通常版は止めず、追加実送信はしない。

## 第六段階: 旧composer RPCと共通設定・記録を分離する

旧settings_get / settings_setはChatGPT composerのスイッチ専用で、Electronのsettings:saveとは別だった。
削除済みreaderだけが使っていた3 RPCと、Goal専用journal優先待機を削除する。
mainの/settings・保存値、通常journalの2枠配信・fairness・ACK custody・失敗保持を残す。
混在5ケースは通常配信・status retry・activityで共通条件を検査し続ける。
所有者・専用2ケースの廃止と新規3ケース、再実行コマンドは`venice-composer-rpc-retirement.md`。

## 第七段階: カタログ・コネクター設定観測を所有者ごと削除する

旧4 RPCだけでなく、ChatGPTのmodel picker / plugin settingsを開く補助タブと観測・再開処理も削除する。
mainのmodel / Project API・plugin台帳・外部MCP managerはそのまま。保存済みownerとCore identityも消さない。
汎用browser-control、通常inputのdocument / epoch / idle proof・描画leaseを維持する。
混在テストの共通入力・draft保護は残し、旧カタログ観測だけを分離する。
専用60ケースの廃止・新規5ケース・継続先と再実行は`venice-catalog-plugin-retirement.md`。

## 第八段階: 旧Project作成とWeb入力配送を所有者ごと削除する

旧project_create / project_unavailable / desktop_input、Project補助タブと入力のprepare / offer / retryを削除する。
共通ローカルProject・承認・Core tools / stdin / poll / Stop・履歴・通知は残す。
保存済みinput receiptの再送、Project→会話の紐づけとjournalの順序、共通更新保護も残し、storageを消す移行で代用しない。
専用132ケースの廃止・新規8ケースと、共通検査の継続先は`venice-project-input-retirement.md`。

## 第九段階: 旧command / resume / native Stop配送を削除する

旧8 RPCと、command取得・successor配置・revival offer・native Stop・専用診断の拡張所有者を削除する。
保存済みcommand / input receiptの再送、通常journalとProject provenanceを残す。Core exec / stdin / poll / Stopは変更しない。
旧revival markerによる専用wakeだけを外し、保存値の削除で代用しない。
専用52ケースの廃止・新規11ケース、混在検査の継続先は`venice-command-retirement.md`。

## 第十段階: 旧renderer翻訳とページ観測・表示補助を整理する

旧8 RPCとlogin / presence / repair / export / title / archive / keep-awake・activity page wakeを所有者ごと削除する。
rendererは未参照の専用説明36キーだけを13カタログから削除し、参照中の専用UI文言・動的文言・共通権限と履歴の翻訳は残す。
診断のpage / tab / signInOfferはnull。ブラウザー名・tab状態、共通browser設定receipt、記録と安全guardを維持する。
専用136ケースの廃止・新規23ケース、混在検査の継続先と再実行は`venice-page-ui-retirement.md`。
Venice UIは英語／日本語と狭幅の実Electronで確認し、現行の見た目を変更しない。

## 第十一段階: Generalの旧送信設定とcomposerツアーを削除する

GeneralのfollowUp / enterSends / playfulContinue / mentionCore / mentionPluginsと、composer起点の初回ツアーを削除する。
共有設定を保存しても旧ui値・未設定の区別を維持し、tourDone / IPCは残す。新規既定値やリセットを保存しない。
共通shortcut・表示・通知・省電力・privacyとcontrol APIは維持する。未参照23キーを13カタログから削除し、Generalの説明3個をja/enへ登録した。
専用15ケースの廃止・新規4ケース、保存境界と実Electronの再実行は`venice-general-tour-retirement.md`。

## 第十二段階: 非表示の旧Setup画像ガイドを削除する

旧setup-guide / tool-approval、画像・manifest35件と専用capture script、ガイドのDOM / CSSを削除する。
共有のAPIキー・tunnel profile・権限フォーム156個とmainの92関数、拡張導入の79資産は維持する。
専用19キーを13カタログから削除する。旧ChatGPTの承認説明とVenice grant承認は別の所有者で、後者は変更しない。
専用4ケース廃止・新規4ケースと、共有Setup / 導入図 / 現行Veniceの実Electron検査は`venice-setup-guide-retirement.md`。

## 第十三段階: 旧接続案内・実行ブラウザー選択を削除する

実装`fb28e409`。旧ログイン・ログアウト・実行ブラウザー選択と、ChatGPTへのプラグイン追加・refresh案内を所有者ごと削除した。
拡張導入は同じDOMを現行Veniceからdialogで開く。導入先の選択はローカル表示だけで、旧ui値と未設定の区別を維持する。
profile / APIキー・権限とMCP設定、ローカルProject・承認・ツール・履歴・通知・Core Stopは変更しない。
共通Setupは旧ChatGPTへの追加ステップを除く6ステップ。設定完了・導入完了をproviderのタスク成功とは扱わない。
専用5ケース廃止・新規8ケース、混在検査と共通i18nの継続先は`venice-connection-ui-retirement.md`。
最終標準verifyは10,782 passed / 0 failed / 218 skipped。CJS142件、typecheck / buildと4実Electron検査も成功した。

## 第十四段階: 旧Browser動作設定を共有の接続・記録管理から分離する

実装`13d6cedd`。旧background tab / refresh / browser preferences / title / auto compact設定のDOM・参照と専用presentersを削除した。
共有port / Disconnect・記録容量は同じagents-browser routeの「接続と履歴」へ残し、メニューと検索から到達できる。
保存済みui値と未設定、sessionsの閾値・compaction設定・旧acknowledgementは保持する。main / preload / sharedと拡張の契約は変更しない。
専用11ケース廃止・新規7ケースと混在検査の継続先は`venice-browser-settings-retirement.md`。
最終標準verifyは10,778 passed / 0 failed / 218 skipped。CJS142件、typecheck / buildと実Electron2検査も成功した。

## 第十五段階: 旧Goal / Models / Workers設定と共有管理を分離する

実装`4dd898a0`。旧設定ページ・catalog / roster presenterと35コントロールを物理削除した。
共有APIキー管理と既存checkoutの明示review・確認付きcleanupはToolsへ残し、旧routeを同じ共有ページへ解決する。
旧ui / goal / compaction / multiAgentの値・optionalの未設定、secret IPC・権限・記録・履歴・通知・Core Stopは維持する。
専用40件廃止・新規7件の最終標準verifyは10,785 passed / 0 failed / 222 skipped。CJS142件・typecheck / buildと実Electron7検査が成功した。
Health整列のnative checkは比較元でも同値で失敗する既存課題として残した。全UI成功とは扱わない。
範囲・全廃止名・混在assertの継続先と再実行は`venice-agent-settings-retirement.md`。

## 第十六段階: 非表示の会話スタイル編集UIとCoreデータを分離する

実装`8ada6cbb`。Personality / Writing styleのDOM・専用保存 / 描画・listenerとCSSを削除した。
値は共通Core MCP instructionでも使うため、保存値の欠落・undefined・空文字・カスタム文とshared生成器・config / IPCは維持する。
専用14キーを13カタログから削除した。共有dirty-field / 検索・⌘Kは現存コントロールで継続する。
専用4ケース廃止・新規6ケース。標準verifyは10,787 passed / 0 failed / 222 skipped、CJS142件・typecheck / buildと実Electron3検査も成功した。
範囲・全廃止名・継続検査と再実行は`venice-chat-style-retirement.md`。

## 第十七段階: 非表示composerのPlan生成と共通進捗表示を分離する

実装0951398b。旧Plan生成・stage編集・専用送り出しと/planのrenderer所有者を削除した。
Core agentPlan・human userRequests、保存済みstages / objectiveのretry・履歴・process表示 / Stopは本文と既存検査を残す。
main / preload / shared・拡張のAPIとui.planBackend・Core instruction用保存値は変更しない。
専用23ケース廃止・新規5ケースの標準verifyは10,769 passed / 0 failed / 222 skipped。ファイル単位で説明不能な増減0。
CJS142件・typecheck / buildと実Electron5検査が成功した。廃止台帳と継続先はvenice-composer-plan-retirement.md。
既存Health整列は別の0c550e67で上下差2.61→0.61pxへ修復した。判定条件とcard高さは維持する。

## 第十八段階: ChatGPTの画像生成コマンドを共通画像機能から分離する

実装f2c8a206。/imageの専用解釈・draft書換え・imageRequest生成とmenu登録をrendererから削除した。
実Skillのimage、共通の添付・画像履歴 / 保存・CSPとCore image結果、main / preload / sharedの旧APIは維持する。
専用1ケース廃止・新規3ケース、10,771 passed / 0 failed / 222 skipped（538 passed / 20 skippedファイル）。
全558ファイルの件数収支に説明不能な差分0。関連625件・typecheck / buildと実Electron2検査も成功した。
台帳と継続先はvenice-composer-image-retirement.md。state fixtureの実DOM API不足とfocus強化は0293c7abで別に修復した。

## 次のまとまり

Goal / Loop renderer所有者の整理は第十九段階で完了した。
次は残る非表示composerのモデル・compact / resume制御を、共通の履歴・token表記・Core plan / requests・process Stopから区別する。
main / preload / shared・保存済み値とprovider拒否、本文draft・receiptの互換性を残す。既存のdataを消す移行は行わない。
Desktop AX / visionより先に行う。通常版の操作・追加実Venice送信・push / PRは含めない。


### Goal / Loop整理の開始点 — 2026-11-30の調査記録

調査元はc9ed9935。次はrendererのGoal / Loop生成・操作を一つの所有単位として整理する。
単に生成APIの呼出しだけを消してSave taskを別用途に残す変更はしない。旧UI・draft・caller・専用検査を同じ範囲で扱う。

| 所有者 | 現在の意味 | 次の扱い |
| --- | --- | --- |
| initChatのsaveSessionObjective listener | 新規chatではdraftGoalOpening→sendInput、既存chatではsetSessionObjective | 二つの分岐と専用editor / lifecycleを一緒に読む。隣接する共通入力のreceipt処理は巻き込まない |
| cancelGoalRequest / goalProgress / paintGoalProgress | 新規生成、既存chatへの保存、queue受領、mainのgoalDraft / finishGoalDraft / goalWaitを一つの行へ投影 | 新規生成だけの状態ではない。既存履歴・共通recoveryと重なる表示を先に区別する |
| chatAutomation / loopDeliveryとgenerateFinishGoal | session / queued openingのautomation変更とfinish-tool向けの専用生成 | UI listenerと/goal / /loopのapp commandを同時に整理。実Skillのgoal / loopは別に保持する |
| refreshSessionControls | Core agentPlan、人への依頼、turn / held-turn / recovery、旧Goal editorとcompact状態を同時に扱う | GoalのDOMを外す際も関数ごと削除しない。共有状態読込と描画の所有を先に切り分ける |
| stopCurrentTurn / stopShownTurn | ChatGPTのturnを対象にした停止 | CoreプロセスStopとは別。旧配送の整理対象と共通process停止を名前だけで同一視しない |
| stopBackgroundProcess / refreshBackgroundProcesses | session・processId・incarnationを使うCoreプロセスの一覧と停止 | 維持する。api.stopProcessを旧Goal UIの削除に巻き込まない |

#### 下書きは3種類を区別する

- newChatTasksはobjective / automation / loopDeliveryのwindow-local Map。永続化の呼出しはなく、renderer再起動をまたぐ保存ではない。
- createComposerDraftsは別の所有者で、textだけをlocalStorageのchat-on-steroids.composer-draftsへ保存する。
  source自身がGoal / Loop選択と添付をwindow-localとして区別している。普通の本文・draft marker・再起動後の復元を壊さない。
- すでに受理されたInputEntryのobjective / stages / automationとreceipt、session保存状態はdurableな別データ。
  新しいGoal要求UIを消す作業で既存行を削除・書換え・再送する移行を行わない。

#### mainのprovider境界はそのまま使う

src/main/chat-provider.tsとIPCの共通handleが、Veniceではsessions:goalOpening / sessions:generateFinishGoal /
sessions:automation / sessions:objective / sessions:inputAutomation等を拒否している。
rendererの非表示を実行権限の根拠にせず、main / preload / sharedの既存契約と拒否テストを維持する。
tasks:cancelの既存台帳・TaskProgress型までrendererの旧UIと一緒に消さない。

#### 必ず継続する検査

- composer-drafts.test.tsの本文復元とrendererのdraft marker。
- renderer-timeline.part1のowned background process停止・複数process停止・A→B→A後のfocus奪取防止。
- renderer-timeline.part3のdurable full plan retryの4variantと、正確なturnのStop検査。
- 実Skillのgoal / loop、Core agentPlan / human requests・保存キューと履歴、共通Project・承認・通知。
- venice-electron-ipcのprovider拒否と、共有settings / 履歴の既存検査。

ここに列挙したのは削除リストではなく所有境界。テストの専用 / 混在の全数台帳は実装時に作り、共通assertを保つ。
この調査段階ではGoal / Loopの製品コードやテストを変更していない。実装後の結果は第十九段階を参照。


#### 旧Goalの参照ケースを先に分類した（製品・テストは未変更）

c9ed9935を対象に、上記DOM / APIのcallerを含む32宣言を本文まで読んだ。
ソースのliteral it.eachを展開した調査値は41case。専用UIの整理候補21宣言 / 25caseと、共通assertを分離して残す混在11宣言 / 16caseに分類した。
これをそのまま削除許可リストとして使わず、実装時の差分と最終collection件数へ照合する。
全名・現本文・分類理由はoutputs/venice-composer-plan-checks/goal-case-classification.json、一覧再生成は同ディレクトリのgoal-inventory.cjs。

混在していたのはi18n、recording / bridge接続、拒否された本文の復元、20件のlocal session、exact ACKの選択、
compact / cancel、draftのchat往復、無関係なcomposer draftの保持、shared recovery timer、手動本文、modifier配送の11宣言。
特にshared recoveryの4variantをGoal表示とまとめて削除しない。Goal状態の設定を除き、残る共通assertを実際の共有control / 入力経路で継続する。
Astraのdelivery検査は、モデルをfixture条件として使っているがassertは旧Goal / finish行に限られるため専用UI候補とした。
通常のモデル選択・共通outbox・Core Stopと既存backendのテストは、この参照一覧の外でも維持する。


## 第十九段階: 旧Goal / Loopのrenderer所有者を削除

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
