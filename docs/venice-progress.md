# Venice ロードマップと進捗

0〜10（4.5除く）と11のmacOS基本経路は受け入れ済み。Windows / Linuxの実機確認は機材待ちの別枠へ延期し、Macの日常運用改善を進める。**4.5: attestation輸送は保留**。

## 目標

Veniceへの指示から、ローカルのファイルを読み、検索・編集し、コマンドを実行して結果を返せるようにする。
既存CoSのElectron・ツール・承認・記録を流用し、その後にDesktopの観測と画像入力まで広げる。

## 現在地 — 2026-12-01

**macOS MVPの総合検証は完了。現在は日常運用の改善を進めている。**

実ツール連結＋stdin / poll / Stop分離3/3、Chromium 8検証・Electron 4フェーズ・実パッケージ起動を確認済み。
実Veniceの合成カード3種も3/3成功（新規3chat・6送信全200、実行前のツール照合あり／応答改変なし）。履歴・失効・復旧まで確認した。
Windowsは`721b44ed`、Linuxは`0684c558`で観測gatewayを接続済み。Linuxの文字列window ID / AT-SPIと画面全体PNGの契約は維持する。
両OSのnative・通知・パッケージ実機は未確認で、利用者判断により機材待ちの別枠へ延期した。Mac開発の待ち条件にはしない。

`b4689aed`で、アプリ側の**ローカル許可一覧・対象runだけの取り消し**を追加した。Webパネルが固まっても、所有コマンドを終了できる。
最新の全体は**10,845成功 / 0失敗 / 222 skip、552成功・20 skipファイル（572）**、CJS157成功。typecheck / buildと実Electronも成功。
使い方・失敗時の再試行・停止範囲は`venice-local-access.md`。実Veniceの追加送信・通常版停止・pushは行っていない。

`7abc8d04`で初回導線とnativeの3ステップガイドを追加した。日英README・実画面・はじめ方・docs入口・GitHub About文案も整備。待受portとVenice実行成功を区別し、公開説明はローカル文案に留める。詳細は`venice-getting-started.md`と`github-description.md`。

`30b2d605`で実macOSパッケージのガイド・既定OFF／拒否・日英／明暗／sessionの再起動保持を確認した。
実native画像5枚・JSON・通常終了を必須にする手動harnessを追加。関連63件成功、製品コードは変更なし。
**承認後の個別取り消し実機は、nativeフォルダー選択の自動操作が2回期限切れになったため保留**。
次はこの操作経路の復旧を扱う。詳細は`venice-local-access.md`とfindingsの`PACKAGED-ACCESS-20261201-1`。

`d7903abd`でVenice版を通常版CoSのrelease更新経路から分離した。確認・download・install・quit handoffと旧更新後のChatGPT接続を止め、日英のソース更新案内を表示する。古いVenice拡張のreload案内は維持する。
新規18件を追加し、既存ケースの件数／status変更0。実パッケージで更新3 IPC拒否・日英14px・7画像・設定／session保持が成功した。
利用者の許可で開発版だけ再起動し、同じuserDataの12 sessionを保持、8766 / bridge15 / paired=trueと新しいrendererの起動を確認。更新方法は`venice-updates.md`。
通常版の終了は利用者の手動操作と確認済みで、開発版による障害とは扱わない。追加実Venice送信・push / PRは0。

- 実装済み: Web UI送信 / SSE、DOMツール、read、apply_patch、exec_command、write_stdin、find、履歴UI。
  read / write / shellの独立同意、所有権、失効、重複実行防止もローカル経路で検証している。
- 検証の範囲: 実Veniceモデル経由のreadは先行E2Eで1回成功済み。
  write / exec / stdinは実ファイル・実プロセス・認証HTTPと合成モデルで確認済み。
  実モデルのapply_patchは新規合成rootへ1件作成し、固定execは内容検査・stdout/stderr分離・答え一致まで成功した（各1試行中1完走）。
  両runとも完了履歴・Stop失効を確認。前回固定execのHTTP ID / statusは未採取のまま保持する。
  先行stdin / 空poll / 生存プロセスStop課題は機能成功・HTTP4件全200だが、最終回答形式の違反で総合判定は不合格のまま保存する。
  今回の別課題はread → find → patch → exec → doneが1試行中1完走。値だけのsummary、4ツールの実記録、編集結果、HTTP5件全200・欠落なしを確認した。
  read / findは実モデルで各1回を連ね、正解一致まで確認した（read/find試行2件中1件成功）。
  別枠の新規chat read/done試験は3件中、今回1件が完走・以前2件は失効停止。今回の実read1件・正解一致を実台帳とcanonical履歴で確認した。
- 通信失敗修正時の全体検証（2026-11-27 / `d940239c`）: Vitest **13,003 passed / 0 failed / 218 skipped**、
  ファイル **539 passed / 0 failed / 20 skipped**。通知までの12,984件に接続分離15件・探索診断と実HTTP連結2件、今回の通信失敗回帰2件を追加した。
  先行した3失敗は、テストの判定を変えずrunnerの並列上限を直して解消した（`7aa17bcb`）。
  通常経路のCJSは**142 passed / 0 failed / 0 skipped**（今回13件追加）。判定・timeout・既存skipは変更していない。
  typecheck・buildと製品経路のheadless画面確認も成功。実Chromeでの修正受け入れとは分ける。
  通知は`848e554c`の接続に加え、判断の純関数・全ウィンドウのフォーカス判定・対象別5分抑制・失敗ログ・クリック順序を補強した。
  2026-11-26は通常パッケージでもバナー表示・OS実クリック・対象sessionと承認画面への復帰・フォーカスを確認。通知設定のOFF復元も利用者が確認した。

### Chat On Steroids 2.1.56の共通修正を選択的に取り込み

2026-11-29、長い履歴の復元高速化、Filesの保存・リネーム競合対策、Git commitのindex保護、
単位表示、Markdown、plugin ZIP検証、durable読込診断の8系統を採用した。
Veniceの終了runが古いcheckpointから復活する問題と、このMacのcase-only renameも回帰で特定し修正した。
ChatGPT専用のmodel / Goal / worker変更は採用せず、version表記は部分取り込みのため2.1.55を維持。
全体は**13,083 passed / 0 failed / 218 skipped**（539 passed / 20 skippedファイル）、
CJS **142 passed / 0 failed / 0 skipped**。typecheck / build / 標準verifyと、
実ElectronのFiles画面・日本語のRefresh→再保存確認が成功。
採用元・ローカルcommit対応と検証の詳細は`venice-upstream-2.1.56.md`。次の開発順序は変えない。

### Chat On Steroids 2.1.57の共通修正を選択的に取り込み

2026-11-30、Files / Git / searchの名前保持、不完全Git一覧、シグナル終了コード、browser種別、
bridgeのHTTPエラー、Linuxのtray回復とUI検証の修正を18元commit分採用した（`34ae7979`〜`62a51c65`）。
ChatGPT送信・廃止Setupと任意のDEV badge変更は採用せず、version表記2.1.55とVeniceの既存境界を維持。
全体 **10,818 passed / 0 failed / 222 skipped**（534 passed / 20 skippedファイル）。
44追加ケース中40成功、追加のLinux専用4件はMacでskip。既存ケース削除・新規skip化は0。
CJS142件・typecheck / build・実Electron3検証が成功。通常版の操作・実Venice送信・pushは0。
出典・件数収支・未確認事項は `venice-upstream-2.1.57.md`。次の整理キューは変えない。

### ChatGPT整理 — 拡張の起動・復旧境界を切り離し

第一段階の実装は`97acff72`。現在のVenice-only manifestでは、通常bridgeへの自動pair / presence / 再送、
ChatGPTの復旧・ログインwatcher・旧messageを休止した。旧storageや履歴は消さない。
専用popupはVenice endpointの識別だけで、開くだけではpair / grantを送らない。
共通の承認・kernel・ツール・履歴・通知、Veniceの作業タブDOMと失効は維持する。
対象448テストとCJS142件、en/ja・light/darkのheadless実描画が成功。
最終候補の全体は**13,100 passed / 0 failed / 218 skipped**（540 passed / 20 skippedファイル）。
CJSは別に**142 passed / 0 failed / 0 skipped**。typecheck / build / 標準verifyも成功。
Chromeに読まれている版への反映は開発用拡張の再読み込みが必要で、実機受け入れは未実施。
第一段階の詳細は`venice-chatgpt-cleanup.md`。Electron側の整理結果は次節。

### ChatGPT整理 — Electronの送信・Goal / worker起動と対応UIを切り離し

実装`60bb72f2`、実機で残っていたHomeのworker公開スイッチと読取証明の追補`bc9284da`。
mainがready前にVeniceを選び、旧send / Goal / plan / workerの実行所有者・IPC・認証後HTTPを拒否する。
mainとbridgeの両方で旧command / Goal / swarm / continuationの復元と自動起動を休止する。
保存済み設定・旧台帳・履歴を消さず、共通設定保存とプロジェクトフォルダー追加は維持した。
rendererはChatGPT専用composer・起動設定・compact再開等を隠し、「Veniceを開く」に置き換える。
共通承認・ツール・ファイル・背景プロセス停止・履歴・通知は残す。ソースと専用テストの全削除はまだ行っていない。

`60bb72f2`の標準verifyは**13,135 passed / 0 failed / 218 skipped**、
**543 passed / 0 failed / 20 skippedファイル**。前回13,100件へ新規35件を追加し、skip件数は不変。
最終追補は影響する6ファイル・196件、通常入口のCJS142件、typecheck / build、実Electron UI checkがすべて成功した。
全体検証後の追補はUIのHomeスイッチ非表示と検査強化だけで、起動・承認・ツールの製品コードは変わらない。

開発版だけを同じuserData・8766で再起動した。通常版はPID25120・8765のまま維持し、両方paired=true、active grant=0。
実アプリで旧Venice履歴の表示、Tools & access、旧Goal / workerメニューとHomeスイッチの非表示を確認した。
実Veniceへの追加送信、push・PR操作はしていない。詳細・証拠は`venice-chatgpt-cleanup.md`とfindingsの同日第二段階。

### ChatGPT整理 — 旧popupを物理削除

実装は`d4555f4d`。旧`popup.html` / `popup.js`と専用翻訳1,515項目を削除した。
共通の配色・OSテーマ追従・整数サイズ調整は`popup-shell.js`へ移し、Veniceの実popupで使う。
ユーザー承認済みの専用15ケースを廃止し、新規16ケースを追加した。共通・Veniceの判定やtimeout、skipは緩めていない。

標準verifyは**13,136 passed / 0 failed / 218 skipped、545 passed / 0 failed / 20 skippedファイル**。
前回から成功は差し引き+1、skipは不変。別集計CJS142件とtypecheck / buildも成功。
ja/en・light/darkの実Chrome描画、macOS arm64パッケージのnative起動smoke、
Chromium ZIP / Firefox stageの収録、旧版から安定ディレクトリへの更新で旧2ファイルが消えることを確認した。
通常版・開発版は停止せず、実Venice送信・push・PR操作は0。個人用Chromeの拡張再読み込みは未実施。
廃止ケース一覧は`venice-popup-retirement.md`、再実行と残す境界は`venice-chatgpt-cleanup.md`第三段階。

### ChatGPT整理 — 旧ページreaderと再注入を物理削除

実装は`bbf1d018`。content / fiber / ChatGPT DOMと再注入・修復・ブラウザーrevival復旧を削除した。
共通palette / stylesheet、承認・kernel・記録・履歴・通知の実装は維持する。
混在テストは旧DOM抽出／クリックだけを外し、実recorder・HTTP MCP・plugin台帳等のassertを残した。

標準verifyは**11,119 passed / 0 failed / 218 skipped、532 passed / 0 failed / 20 skippedファイル**。
前回13,136から廃止2,022件＋新規5件で差し引き−2,017件、13専用ファイルを削除。skipは不変。
全ファイルの件数を比較し、説明できない増減は0。CJS142件、typecheck / build、
macOS arm64パッケージのnative smoke・旧版更新、Chromium ZIP / Firefox stage、ja/enの実描画も成功した。
通常版は維持し、実Venice送信・push・PR操作は0。個人用Chromeの拡張再読み込みは未実施。
範囲と件数台帳は`venice-page-retirement.md`、初回失敗とログ欠落を含む検証経緯はfindingsを参照。

### ChatGPT整理 — 独立した旧Goal RPCと拡張専用翻訳を整理

実装は`99af9e37`。goal_open / goal_objective / goal_ackと専用budgetを削除した。
goal_draft / settings_get / settings_setとjournalは変更せず、共通設定・履歴・承認・ツール・通知を残す。
全13カタログを維持し、旧content翻訳・未使用警告・他言語の古いメタデータ計4,025項目を削除した。
拡張の説明とaction tooltipをja/enで直し、他11言語は既存の英語fallbackを使う。

最終標準verifyは**11,122 passed / 0 failed / 218 skipped、533 passed / 0 failed / 20 skippedファイル**。
親HEADから廃止4件＋追加7件で差し引き+3、skip不変。全ファイルを比較し、説明不能な増減は0。
対象9ファイル420件、別集計CJS142件、typecheck / buildも成功した。
macOS arm64 native smoke、Chromium ZIP / Firefox stageの実収録、ja/enのpopup実描画も成功。
初回全体の旧ページカタログ2失敗は継続する共通検査と分離した。timelineの1失敗は単独と最終全体では再現せず、原因未特定として記録した。
通常版は維持し、実Venice送信・push・PR操作は0。個人用Chromeへの反映は開発拡張の再読み込みが必要。
範囲・件数台帳は`venice-goal-catalog-retirement.md`、ログと切り分けはfindingsを参照。

### ChatGPT整理 — 旧composer RPCと共通設定・記録を分離

実装は`a4140162`。旧settings_get / settings_set / goal_draftとGoal専用journal優先待機を削除した。
Electronのsettings:save、mainの/settings、保存値、通常journalの2枠・fairness・失敗保持は維持する。
専用2ケースを廃止し拒否3ケースを追加。混在5ケースの共通記録条件は、通常配信・status retryで検査し続ける。
最終標準verifyは**11,123 passed / 0 failed / 218 skipped、533 passed / 0 failed / 20 skippedファイル**。
前回から差し引き+1、説明不能な増減0、skip不変。対象9ファイル443件、CJS142件、typecheck / buildも成功。
Chrome ZIP / Firefox stageの実background照合も成功した。通常版は停止せず、実Venice送信・pushは行っていない。
所有境界・ケース継続先は`venice-composer-rpc-retirement.md`、証拠と未反映のChromeはfindingsを参照。

### ChatGPT整理 — カタログ・コネクター設定観測を所有者ごと削除

実装は`f7f08a7d`。旧4 RPCとmodel picker / plugin settings用の補助タブ・観測・再開処理を削除した。
mainのplugin claim / complete台帳・外部MCP manager・Core kernel・ローカルProject・履歴・通知は維持する。
共通inputのdocument / epoch / idle proofを残し、削除した観測者だけのguard / handoff / load wakeを外した。
最終標準verifyは**11,068 passed / 0 failed / 218 skipped、532 passed / 0 failed / 20 skippedファイル**。
専用60件廃止＋新規5件で前回から−55、説明不能な増減0、skip不変。対象10ファイル695件、CJS142件、typecheck / buildも成功。
Chrome ZIP / Firefox stageの実収録も成功した。範囲と全廃止定義は`venice-catalog-plugin-retirement.md`。
今回の接続確認では8765 / 8766のlistenerと該当アプリプロセスが無く、両bridgeに本日00:30の停止ログがあった。
起動・停止は操作せず、ライブ反映・Chrome再読み込みは未確認としてfindingsに記録した。push・実Venice送信は0。

### ChatGPT整理 — 旧Project作成とWeb入力配送を所有者ごと削除

実装は`fedb170c`。拡張のproject_create / project_unavailable / desktop_input、Project補助タブと入力prepare / offer / 高速retryを削除した。
共通ローカルProject・承認・Coreツールとstdin / poll / Stop・履歴・通知は維持する。
保存済みinput receiptのACK再送、Project→会話のbind、journalの順序と共通更新保護も残し、storageを消す移行は追加しない。
最終標準verifyは**10,944 passed / 0 failed / 218 skipped、532 passed / 0 failed / 20 skippedファイル**。
旧専用132件廃止＋新規8件で前回から−124、全552ファイル照合で説明不能な増減0、skip不変。
対象9ファイル543件、CJS142件、typecheck / build、Chrome ZIP / Firefox stageの実background照合も成功した。
範囲・全廃止ケースと共通検査の継続先は`venice-project-input-retirement.md`。実機反映・個人用Chromeの再読み込みは未実施。
通常版の操作、実Venice送信、push・PR操作は0。証拠はfindingsを参照する。

### ChatGPT整理 — 旧command / resume / native Stop配送を削除

実装は`a0cc6d7d`。拡張の8 RPC、command取得・successor配置・revival offer・ChatGPT native Stop・専用診断を削除した。
保存済みcommand / input receiptのACK再送、通常journal、ローカルProject・承認・ツール・履歴・通知は維持する。
Core exec / stdin / poll / プロセスStopは変更せず、合成実プロセスのgateway Stop・run隔離も検査した。
最終標準verifyは**10,903 passed / 0 failed / 218 skipped、532 passed / 0 failed / 20 skippedファイル**。
旧専用52件廃止＋新規11件で前回から−41。全552ファイル照合で説明不能な増減0、skip不変。
対象回帰9ファイル合算523件、CJS142件、typecheck / buildとChrome ZIP / Firefox stageの実background照合も成功した。
範囲と全ケースの継続先は`venice-command-retirement.md`。実機反映と実Venice送信は未実施。
通常版の操作、push・PR操作は0。証拠と初回fixture修正の経緯はfindingsを参照する。

### ChatGPT整理 — renderer専用翻訳とページ観測・表示補助を整理

実装`58602d29`。未参照の長い専用説明36キーを全13カタログから削除し、言語・英語fallback・参照中と共通の文言は維持した。
旧8 RPCと、login / presence / repair / export / title / archive / keep-awake・activity page wakeの所有者も削除した。
ブラウザー診断・共通browser設定receipt・記録・安全guardと、ローカルProject・承認・ツール・履歴・通知・Core Stopは維持する。
最終標準verifyは**10,790 passed / 0 failed / 218 skipped、533 passed / 0 failed / 20 skippedファイル**（553ファイル）。
10,903 − 136 ＋ 23 = 10,790。全ファイル照合で説明不能な増減0、skip不変。CJS142件、typecheck / buildも成功した。
実Electronの英語／日本語・1280 / 800pxで履歴とTools & access、Venice導線を検査・目視し、Chrome ZIP / Firefox stageの実backgroundも照合した。
個人用Chrome・開発アプリへの反映と実Venice送信は未実施。通常版の操作・pushは0。境界と全ケースは`venice-page-ui-retirement.md`、初回失敗はfindingsへ記録した。

### ChatGPT整理 — Generalの旧送信設定とcomposerツアーを整理

実装`cf965e8e`。旧送信5設定・hint・apply / save / change listenerと、初回ツアーのDOM・初期化・専用CSSを削除した。
共有設定の保存時に旧ui値を再計算せず、AppStateでの未設定も維持する。tourDone / IPC、共通shortcut・通知・表示・省電力・privacy・control APIを残す。
未参照23キーを13カタログから削除し、Generalの現行説明3個をja/enへ登録した。
最終標準verifyは**10,779 passed / 0 failed / 218 skipped、533 passed / 0 failed / 20 skippedファイル**（553ファイル）。
10,790 − 15 ＋ 4 = 10,779。全ファイル照合で説明不能な増減0、skip不変。対象314件・CJS142件・typecheck / buildも成功した。
実Electronのja/en・1280 / 800pxでGeneral、履歴、Tools & accessを確認し、共有設定の実保存と旧6値保持、旧送信0を検査・目視した。
通常版の操作・実Venice送信・pushは0。範囲・全ケース・再実行は`venice-general-tour-retirement.md`、証拠は`outputs/venice-general-tour-checks/`。

### ChatGPT整理 — 非表示の旧Setup画像ガイドを整理

実装`7de3e0a3`。setup-guide / tool-approvalと専用DOM / CSS、画像・manifest35件と専用capture scriptを削除した。
共有フォーム156個・renderer mainの92関数・拡張導入79資産は変更せず、資格情報・profile・権限とVenice grant承認を維持した。
未参照19キーを13カタログから削除。最終標準verifyは**10,779 passed / 0 failed / 218 skipped、533 passed / 0 failed / 20 skippedファイル**（553ファイル）。
専用4件廃止・新規4件で総数不変。全553ファイル照合で説明不能な増減0、skip不変。対象12ファイル合計372件・CJS142件・typecheck / buildも成功した。
共有Setup・拡張導入・現行Veniceの3実Electron検査が成功し、PNG37件と結果JSON3件を保持した。通常版の操作・実Venice送信・pushは0。
境界・共有検査の継続先は`venice-setup-guide-retirement.md`、証拠は`outputs/venice-setup-guide-checks/`。旧互換browserの狭幅header重なりは別残件として記録した。

## ここからの順序

文字作業MVP、通信断、旧ChatGPT専用UIの整理、macOSのAX / PNGと総合検証は完了した。
現在は日常運用の改善へ進む。まずWebパネルから独立したローカル許可一覧と個別取り消しを追加した。
共通Project・資格情報・権限・承認・履歴・通知・Core Stopは維持する。キュー番号は変えない。

| 状態 | キュー | 確認済みのこと | 残す条件 |
| --- | --- | --- | --- |
| 完了 | 7. 履歴UI | 指示・ツール・結果・失敗／停止理由を保存し、再起動後も表示 | 履歴を開いても再実行しない |
| macOS完了 | 8. 通知 | 通常パッケージのバナー・実クリック・対象復帰・非許可 | Windows / Linux実機は別枠に延期 |
| macOS完了 | 9. Desktop AX観測 | nativeの要素・対象window・run所有者・失効 | read-onlyを維持。他OSは接続実装／合成contractまで |
| macOS MVP完了 | 10. Desktop画像 / vision | native PNGの別添付と実モデルの正答 | 対象は合成画像。他model・自然画像は未測定 |
| macOS完了／他OS延期 | 11. 総回帰 | ツール連結・stdin / poll / Stop分離、パッケージ、実モデルの合成カード3/3 | 対応機材が用意できたら他OSのnative・通知・起動を確認 |
| 開発継続 | 日常運用改善 | 許可一覧・個別取り消し、初回ガイドと日英README。詳細は`venice-local-access.md` / `venice-getting-started.md` | 実機待ちで止めず、Macで使う経路を改善する |

### 文字作業MVP — read / findと新規チャット開始の実測完了

合成2ファイル・新規テストチャット1件・最大6送信の承認範囲で実測した。
通常版を維持したまま開発版の実承認UIへ届き、read / findだけを許可できた。write / shellはOFF。
初回は新規chat URL確定時の誤失効で1送信後に停止したが、修正と再開用の最大送信数を追加した。
同じチャットで最大ステップ数3・最大送信数5を設定し、実モデルGLM 5.3 Flashがread → find → doneを3送信で完走した。
canonicalな台帳・session記録でread / find各1回成功、検索1件・2行目・内容の一致、最終summaryと事前正解の一致を検査した。
実送信は累計4/6、JSON再試行0回。試行2件のうち完走1件、失敗1件（誤失効でツール実行前に停止）。
完了後はStopを押し、パネルの失効済みとappのactive=falseを確認した。
通常版と開発版は起動したまま。手順・証拠は`venice-mvp-check.md`。

初回URLの修正候補は一度の合成回帰だけでは解消せず、新規chatで失効を再現した。
実Chrome診断でhistoryApiのloading+URLを特定し、Chrome由来document IDとURLの照合を追加した（`cd966778`）。
外部JSON実行の説明も明記した（`a9dae156`）。旧6送信を消費後、利用者の継続指示を追加2送信・新規chat1件の枠で受けた。

前回の実測では両版の反映と無料モデルを確認し、同じ合成root・write / shell OFFで実行した。
モデルは1送信で正しいcore/read JSONを返し、初回IDのURLも一度は保持された。
しかし43ms後のURLなしloadingで再失効した。read未実行、canonicalはstarted → stoppedのみで開始549ms後に停止。完走の受け入れは不合格。
Stopの失効済み・grantのactive=false・診断OFFを確認し、専用タブを閉じた。証拠は`attempt-06-observed.json` / `attempt-06-result.json`。

`a8715da4` / worker=`document-loading-3`はURLなしloadingもChromeのtab URLと同一documentの証明で判定する。
実離脱のpagehideで所有documentのrunだけを失効させ、別chat・別document・pending navigation・証明失敗の拒否を維持する。
追加6件を含むCJS129件、対象Vitest434件、既存local-read5件、typecheck・buildが成功した。

利用者が累計9送信・新規chat1件・最大2送信を明示承認した後、修正版の反映と無料モデルを確認して再実測した。
空agent画面からcore/read → doneを2送信・HTTP 200で完走し、初回ID確定と続くURLなしloadingの両方で許可維持を観測した。
実台帳・canonical履歴はread1件・host_admitted / outcome=ok。原本の全文とsummaryの正解一致を検査し、canonical開始から完了まで4,784ms。
Stopで失効済み・grantのactive=falseを確認し、完了履歴は保持された。診断OFF・専用タブ閉鎖、Stop後の追加モデルPOST0も確認した。
受け入れ検証はaccepted=true・終了コード0。証拠は`attempt-07-observed.json` / `attempt-07-result.json`。

新規chatのread試験終了時点では4チャット・累計9/9送信。read/find課題は2試行中1完走、別枠の新規chat read/done課題は3試行中1完走・以前2停止。
過去の失敗と同じチャットでの再開成功はそのまま残し、今回の新規開始の成功と区別する。
読む・探すと新規開始の実機受け入れは完了。次は合成フォルダーのpatch / exec、その後stdin / Stopを別の送信・権限枠で確認する。

### 追加実測 — apply_patch / 固定execの機能確認完了

利用者のwrite / exec実測指示により、権限を混ぜず各最大2送信・合計最大4送信とした。
新規chat1件・write ON / shell OFFでapply_patch → doneが2送信で完走し、作成ファイルの完全一致を実台帳・canonical履歴と照合した。
適用前diff表示、challenge原本の非変更、Stop失効も確認。受け入れはaccepted=true・終了コード0、開始から完了まで4,810ms。
続いて範囲説明後の継続指示を受け、同じchat・write OFF / shell ONで固定exec → doneも完走した。
実台帳とcanonicalのexecは1件・引数完全一致・exitCode=0 / running=false。stdout / stderr分離、指示に無いchallengeとsummaryの一致、合成2ファイルの非変更を確認した。
開始から完了まで4,828ms。Stop失効・診断OFF・専用タブ閉鎖を確認した。
モデル応答2件と送信予算2回から、execは論理送信2回・今回4/4回・累計13回。execの独立したHTTP記録は空で、POST ID / statusは未採取。
終了処理のHTTP観測も欠落があり、Stop後のPOST総数0とは断定しない。機能受け入れと通信記録の不足を分ける。
証拠と送信なし再照合は`venice-mvp-check.md`の追加実測節。通常版・開発版は起動を維持し、pushなし。

### stdin / 空poll / 生存中Stop — 機能成功、厳格な回答形式は不合格

今回だけ最大4送信・このrunのshell実行を利用者が明示承認した。新規chat1件・専用合成root・write OFF / shell ONで実測した。
実台帳・canonicalのexec1件 / 入力1件 / 空poll1件が成功。1回の入力をACKし、空pollで遅延receiptを取得した。
done後も実OSプロセスが生存していることを確認してからStopし、対象PIDの消滅とgrant失効を確認した。
HTTPは4POST全200・response.completed、実行開始からStop後の5区間は欠落なし。開始からdoneまで9,307ms。
一方、summaryはreceiptだけでなく説明文になったため、機能成功とは別に厳格な試行をaccepted=falseとして保存した。条件を緩めず、追加送信もしない。
今回4/4回・累計17回、診断OFF・専用タブ閉鎖済み。通常版・開発版は維持、pushなし。
証拠と送信なし再照合は`venice-mvp-check.md`のstdin / poll / Stop節。最終回答形式の指示追従は残課題。

### 削除前の通し基準 — 成功、通信断は下の別試験で確認

基準ソース`0e1cd976`で、新規chat1件・合成3ファイル・write / shellをこのrunだけ許可し、4ツールとdoneを5送信で完走した。
検索語と正解は指示に含めず、readした検索語でfindし、その値でresult.txtだけをpatch、固定execで検査した。値だけの最終summaryも一致した。
実台帳・canonical・原本・HTTPを照合し、accepted=true・終了コード0。開始からdoneまで9,693ms、HTTP5件全200・観測欠落なし。
今回5/5回、累計22回。1試行の基準取得であり、反復した成功率とは分ける。先行stdin試験の形式違反も保持する。
ChatGPTの回復再注入は遮断済みだが、通常bridgeの起動・pairing・maintenanceとログイン有無観測の到達経路がコード上に残る。
通信断の別試験で手動Stopと復元を確認し、その後の修正版も実Chromeで早期失敗・自動失効を確認した。次に起動・所有境界を整理する。実際の通常bridge接続やログイン観測を棚卸しで実行したわけではない。

### 通信失敗の早期伝播と自動失効 — 実Chrome確認済み

初回の2026-11-27は、同じ合成chat・UI送信1回・readのみで専用タブの推論HTTPだけをローカル遮断した。
パネルのエラーは90,626ms後で、read grantも手動Stopまでactive=trueだった。Stopで失効し、遮断設定を空へ戻した。
その後の`d940239c`でreconの失敗を既存500ms pollへ伝え、失敗履歴保存後に所有runを自動失効させた。

2026-11-29、修正版4スクリプトの読込を確認し、同じchat・root、maxSteps=1 / maxSends=1、readのみ・write / shell OFFで再実測した。
推論POST試行1件がローカル遮断で失敗し、canonical履歴はstarted → failed、開始から失敗記録まで961ms。
パネルの通信エラー・自動失効文言を目視し、Stop無効を確認した。Stop操作やページ離脱の前に実storeのactive=falseを保存し、手動失効と区別した。
表示そのものの厳密な時刻は未採取。ツール実行0、合成3ファイル変更なし、先の通し成功履歴も保持された。

遮断を空へ戻し、通常ページのモデル一覧等のHTTP 200を確認した。診断OFF・専用タブ閉鎖、pushなし。
故障区間は欠落なし。復元ページの初期読込は欠落あり・モデル往復は未実施として分ける。
今回1/1回で累計UI送信試行24回。最後の2回はローカル遮断であり成功応答には数えない。
証拠と送信なしの再照合は`venice-mvp-check.md`。次は専用部分の整理へ進める。

Desktopを増やす前に、現行のWeb UI送信で次の小さな作業を確認する。
通し検証の5回と、通信断試験・修正再確認の各1回の枠は消費済み。追加のモデル送信は行わず、write / shellは各runの必要範囲だけを許可する。

1. 完了: 読む・探す。read / findの結果に基づいて回答する。
2. 完了: 合成rootへのpatch作成と、独立したshell許可の固定execによる検査・結果返却を実測した。
3. 機能確認済み: 合成execへのstdin入力・空poll・生存中Stop。最終回答の値だけ指定は未達で、試行全体は不合格。

試行数・成功数・失敗した段階・復旧可否を記録する。合成テストの件数とは別に集計する。
この確認を挟む理由は、ツール単体の成功と、モデルが正しくツールを選んで作業を完遂することが別だから。
履歴UIを先に整えることで、失敗が送信・モデル応答・権限・ツールのどこで起きたかを追えるようにする。

## 別管理にするもの

- **4.5 attestation輸送: 保留。** 輸送本体と認証取得は未実装。過去の403・利用停止警告に関する未解決事項は
  `venice-attestation-status.md`とADR 0001へ残す。既存のUI送信経路の開発とは分ける。
- **devブランディング: 完了済み。** 名前・アイコンの整理は開発基盤の前作業。
  Chat On Steroidsの公開リポジトリへPR #2285を提出済み。提出用ブランチは凍結し、Venice開発とは別管理にする。
- **Windows / Linuxの実機: 機材待ちの別枠へ延期（利用者承認、2026-12-01）。** Windowsの観測入口は`721b44ed`、Linuxのread-onlyアダプターは`0684c558`で接続した。Linuxは既存opt-inを維持し、snapshotの文字観測とdisplay 0の全画面PNGを区別する。両OSのnative・通知・パッケージ起動の実機結果はなく、通知を含む現在の実機受け入れはmacOS。

### 手動PNGの実モデル認識 — VISION-LIVE-20261201-1

承認済みの新規合成chat1件・PNG1枚・最大2送信枠で、実送信1回・1/1成功。実PNGは640×400 / 11,575 bytes。大きな英数字R7Q2、赤い円3個、青い正方形2個を全て正答し、JSONのdoneで終了した。追加送信はしていない。
現行のPrivate GLM 5.3 FlashはUIの選択variantと最新catalogのusesCredits=false / supportsMultiModal=trueを照合。送信前後の表示名は不変。HTTP 200・recon #1の本文完了・response.completedを確認し、PNGはmultipartの別binary partだった。答えやimage base64をrequest JSONへ入れていない。
read / findだけのgrantは合成PNGだけのrootに限定し、write / shell / Desktop OFFを維持。canonical履歴のstarted→completedと正答本文、Stop後のactive=falseを照合した。通常版8765を維持、開発版8766、pushなし。
実機で発覚した注入欠落は`d24db9d4`で修正し、今回の実preview / native添付 / 正答で反映を確認した。モデル名guardは`ee5ad34f`。最終全体10,750成功 / 0失敗 / 222 skip、CJS155成功と型 / buildの証拠を維持し、コード無変更の今回は再実行していない。詳細は`venice-image-input.md`、実IDを含む証拠はGit除外の`outputs/venice-vision-live-20261201/result.json`。

### ローカル総合検証 — REGRESSION-MAC-20261201-1

検証補強`e50e81f8`。固定windowのnative連結に実stdin / 空poll / 同一call再取得と、AのStopがBを止めないことを加え、最終版3/3成功。各runの11 tool記録・5 grant失効を照合した。Chromium 8検証、履歴再起動復元・合成通知遷移・共有workspaceのElectron 4フェーズ、macOS arm64の生成 / native runtime / 通常GUI起動 / bundle auditが成功。通常版と開発版のPIDは変えず、追加実Venice送信・pushは0。

初回panel検査の旧4RPC期待を、現行の履歴3件を含む7RPCの厳密検査へ更新した。アプリ本体は変更せず、影響するpackaging既存32件と型を再確認。全体テストは直前の同じアプリ実装の証拠を再利用し、新規実行とは数えない。再現手順・初回の赤・残件は`venice-regression-20261201.md`。その後の承認枠は`VISION-REPEAT-20261201-1`で3chat・6送信を使い切り、3/3成功。code / 個数 / AXラベルの正答、全HTTP200・canonical記録・全grant失効を照合した。実行前のツール照合以外にモデル応答や引数を改変していない。詳細は`venice-image-input.md`の最終節。

## 番号付きキュー

| 状態（番号・項目） | 根拠commit | 残作業 |
| --- | --- | --- |
| 0. recon / 送信 / SSE — 完了 | `f03f7792`, `5ecd2d67` | なし |
| 1. agent契約とDOMツール — 完了 | `f9572fcd`, `72616f62`, `2e1a37ba` | なし |
| 2. Electron read E2E — 完了 | `26188ebf`, `d2e9c4c6` | なし |
| 3. apply_patch — 完了 | `c3137481`, `063e6cb9` | なし（全体 516 passed / 0 failed） |
| 4. exec_command — 完了 | `eba8035a`, `969752ce`, `ab7dd7a8`, `0c3fb4fd` | なし（追加20件成功。全体の失敗と切り分けは下記） |
| 4.5. attestation輸送 — 保留 | 補助修正のみ `1ee5c67a` | 輸送本体・認証取得・401/403後の自動再送・実fetchのConsole手順は未実装。NUL除去と計画だけの応答への1回再試行のみ完了。詳細は `venice-attestation-status.md` |
| 5. write_stdin — 完了 | `1d1eb1bd` | なし（追加15件。全体 529 passed / 0 failed / 20 skippedファイル、12,915 passed / 0 failed / 218 skippedテスト。2.1.55取込済み） |
| 6. find — 完了 | `72b6daea`, `78d02537` | なし（追加16件、全体 523 passed / 0 failed） |
| 7. 履歴UI — 完了 | `4aae9145` | なし（追加16件。全体12,931成功・失敗0。実store・認証HTTP・実Electron再起動で確認） |
| 8. 通知 — 完了（macOS受け入れ済み） | `848e554c`, `5f5b7fbc`, `7f56cb27` | macOSは通常パッケージで確認済み。Windows / Linux実機は11の総回帰で扱う。再実行手順は計画§17 |
| 9. Desktop AX観測 — 完了（macOS read-only） | `68a5b579`, `0ee4734d` | 独立screen同意・既存kernel / native AX・run所有者・失効を実測。操作は公開しない。他OS実機は11で扱う |
| 10. Desktop画像 / vision — 完了（macOS read-only PNG MVP） | `0ee4734d`, `d24db9d4`, `843a4277` | 合成ウィンドウ固定→native observe→PNG自動添付→実モデル正答が1/1成功・2送信。HTTP / 履歴 / Stop失効まで確認。他OS・多様な画像と反復は11で扱う |
| 11. 総回帰 — macOS完了／他OS実機延期 | `843a4277`, `e50e81f8`, `0f1ecd68`, `721b44ed`, `0684c558` | 前段のMac実測・実パッケージ起動・実Veniceカード3/3を保持。Windows / Linux観測入口を接続し、Linux接続時の全体10,794成功 / 0失敗 / 222 skip・CJS157成功。接続後もMac native連結と画像UIを再確認。Windows / Linux実機は利用者判断で機材待ちに延期。詳細`venice-regression-20261201.md` |

実送信の証拠と各段階の条件は `venice-findings.md` と `venice-integration-plan.md` を参照。
3・4・5・6・7・8の初期実装は実Venice送信なしのローカル・合成経路で検証した。後日の実Venice結果は上の実測節とfindingsを参照。4・5は独立したshell同意を使う。

## 3の検証状況

- writeの独立同意、root内のapply_patch、適用前unified diff、折り畳み、i18nを実装済み。
- 追加15テスト、既存関連テスト、headless画面確認、型チェック、buildは成功。
- 全体 `npm test` の再実行は **516 passed / 20 skipped / 0 failed**（ユーザー確認済み）。
- 初回の既存PTYテスト1件の失敗は、全体再実行と単独実行で再現せず、フレークと判断。
  `test/unified-exec-output-stream.test.ts` の単独実行も成功している（ユーザー確認済み）。
  テストとexec実装は変更していない。
- 3のapply_patchは完了。今回の4の着手前ベースライン。


## 4の検証状況

- shellを独立した既定OFFのgrantに追加。read / writeだけではexecを許可しない。
  指定の警告文を既存の承認UI・全12アプリカタログへ登録し、拡張の出力ラベルも全13カタログへ登録した。
- 既存exec handler / command policy / UnifiedExecProcessManagerを使用。
  grant内cwd、run所有、同時3本、revoke / Stop / app終了のプロセスツリーkill、64KiB先頭保持、
  stdout / stderr分離、既定10秒・最大30秒のyield、同一callId再取得を実装した。
  実行中の出力観測にも既存secrets shieldと出力上限を適用する。
- 追加20テストは全て成功。最終の対象実行は **103成功 / 0失敗**
  （追加20件と既存renderer-i18nの83件）。既存gateway / patch / secrets-shieldの関連実行も成功。
- 全体 `npm test` は指定どおり1回実行し、**517 passed / 2 failed / 20 skipped**（ファイル）、
  **12,794 passed / 3 failed / 218 skipped**（テスト）だった。
  - ドイツ語の敬称1件は単独でも再現。今回追加した文言を既存のdu表記へ修正し、該当83件が全て成功した。
  - execのshield / 上限の2件は該当ファイル単独で再現せず、15件全て成功。
    全体実行中にその実装を補修したため、変換キャッシュ/読込時点の影響の可能性もあるが原因は未特定。
    非再現失敗として記録し、全体テストは重ねて実行していない。全体0 failedとは記録しない。
- `npm run typecheck` / `npm run build`は成功。headless Chromeで指定の日本語警告、独立チェック、
  日本語/ドイツ語、PC/モバイル、分離出力、改行、横スクロール、省略、yield後の観測、Stop、axeを確認した。
- 補助の既存CJS実行は68成功 / 2失敗。2件は直前HEAD `158d68c1` のソースでも再現した
  （初期localDocument通知と、core/readのスラッシュを許容しない既存CONTRACT検査）。既存テストは変更していない。
- 検証ログ・画像: `outputs/venice-exec/`。実Venice送信は未実施（指定どおり）。次は5のwrite_stdin。


## 5の検証状況

- run所有のprocessIdに対し、同じ`/venice/tools`・host_admitted経路でpoll / stdinを接続した。
  read / writeだけでは拒否し、shell同意を独立・既定OFFのまま維持する。
- 既定のstdin-closedを変えず、Veniceの`exec_command({stdin_open: true})`だけでpipe入力を開く。
  通常CoSのschema・PTY既定・read / write / findの動作は維持する。
- runのleaseとmanagerの所有者を照合し、同一callIdは二重送信せず、別run・別document・失効後の新規操作を拒否する。
  待機lock取得後にもcommand permission / grantを再検証する。終了後は空pollのみ、Ctrl-Cはpipeでも割り込みとして扱う。
- 累積stdout / stderrを既存secrets shield・64KiB上限を通してパネルの同じプロセス行へ反映する。
  新しいUIラベルを増やさず、既存のtextContent表示・改行・横スクロール・省略表示を再利用した。
- 追加15件は実プロセス・実kernel・認証HTTP、およびMAIN / ISOLATED合成経路で成功。
  既存テストはshell grantのtools配列2箇所に`core/write_stdin`を追加しただけ。削除・skip追加・判定緩和はない。
- 全体`npm test`を実装固定後に1回実行し、**529 passed / 0 failed / 20 skipped**（549ファイル）、
  **12,915 passed / 0 failed / 218 skipped**（13,133テスト）。先行するCJS6ファイルも**100 passed / 0 failed / 0 skipped**。
- `npm run typecheck` / `npm run build`と変更JSの`node --check`は成功。
  headless ChromeでPC / モバイルの実描画、safe text、1つの累積プロセス行、横スクロール、ページ例外0を確認した。
  ログと画像は`outputs/venice-write-stdin/`、仕様と再実行コマンドは計画§15。実Venice送信は未実施。

## 6の検証状況

- 新しい承認要求はread + findを明示し、同じ読み取り権限で検索する。write / shellは既定OFF。
  旧read-only grantは変更せず、findの利用には新しい承認を取る。
- 既存find schema / search guard / ripgrep経路を使い、検索範囲をgrantのcanonical rootsに限定する。
  Veniceはcontent / 200件を既定とし、最大500件。上限+1件を確認してから返すため、ちょうど200件の完了は打ち切りとしない。
- path・行番号・抜粋とtruncated / 停止理由を返す。0件、NULを含むbinaryの除外、UTF-16 BOM、symlink脱出拒否を実ファイルで確認した。
  パネルはtextContentで表示し、NULを空白へ置換、改行と横スクロールを維持する。
- 追加16テスト成功。read / patch / exec / gateway / 承認の関連テストも成功し、既存テストは変更していない。
  既存ブラウザ経路のCJS53件も成功。
- 全体`npm test`は実装とテストを固定して1回実行し、**523 passed / 0 failed / 20 skipped**（ファイル）、
  **12,829 passed / 0 failed / 218 skipped**（テスト）。`npm run typecheck` / `npm run build`も成功。
- headlessでread+find承認、write/shell OFF、ja/enのscope、MAIN / ISOLATEDの結果表示、NUL除去、安全な文字列表示、
  打ち切り、PC/モバイル、横スクロール、axe違反0を確認した。実Venice送信は行っていない。
  ログと画像は`outputs/venice-find/`。仕様は`venice-integration-plan.md` §14を参照。

## 7の検証状況

- app承認済みのrunについて、指示・DOM等のステップ・終了報告を既存sessionのnoteへ保存する。
  Coreの成功は既存kernelの実記録を再利用し、runId / wire callIdで対応付ける。
  ページ報告は実行証明と区別して表示する。新しい履歴DBや任意IPCは追加していない。
- grant / sender / documentを確認する表示データ専用routeを追加した。同じステップのACK再取得は重複保存せず、ツールも再実行しない。
  保存不能はパネルに明示して次のステップを止める。初回の終了を保持し、Stopや再起動で処理・権限は復元しない。
- 追加16テスト成功。既存テストの削除・skip追加・assert緩和はない。CJS harnessには新しい履歴transportの明示的なmockを追加した。
- 初回全体テストは12,928成功だったが、実Electronで中断済みの履歴に「作業中」が残ることを発見した。
  sessionへ未終了run一覧を投影し、複数runと通常のconversation付きsessionを分けて修正した。
- 修正後の全体`npm test`は**532 passed / 0 failed / 20 skipped（552ファイル）**、
  **12,931 passed / 0 failed / 218 skipped（13,149テスト）**。CJS6ファイルも**100 passed / 0 failed / 0 skipped**。
- 最終コードのtypecheck・build・変更JSのnode --checkが成功。
  実Electronのseed / restoreを別プロセスで実行し、英語5履歴行から日本語6履歴行への復元、
  中断の記録、作業中表示の解消、入力送信0、ページエラー0を確認・目視した。実Venice送信は未実施。
- 仕様と再実行コマンドは計画§16。正のharnessは`test/venice-history.visual.cjs`、ログ・画像は`outputs/venice-history/`。
  対象はローカルのタスク履歴。Veniceサーバの過去チャット取り込みは含まない。次は8の通知。

## 8の検証状況

- 完了・失敗・フォルダー承認待ちを、既存のElectron通知・サウンド・スマホ配信へ接続した。
  保存後の新しい報告だけを受け、同じrun / 承認ID、Stop、履歴読込・再起動中断では重複通知しない。
- 完了の既存設定、全ウィンドウのフォーカス中の抑制、サウンド・スマホの既定OFF / quiet hours / 頻度制限を維持する。
  生の指示・回答・エラーは通知に載せず、スマホのタイトルは詳細表示の同意がある場合だけ送る。
  VeniceにはChatGPTリンク、Telegram返信先・Deny操作を付けない。
- 通知から全OSでローカルsessionを開く。Settingsからタイムラインへ戻り、承認通知は要求IDを選ぶ。
  失効済み通知を別の承認へ振り替えず、クリックで送信や同意をしない。フォルダー選択中の切り替えは待つ。
- 初回の新規4ファイル・30テスト、既存関連を含む13ファイル・104テストは成功した。
  その後の全体3失敗の原因調査とrunner上限修正はfindingsの2026-11-25節に記録し、全体0 failedを確認した。
- 今回は通知判断とnativeコンストラクタをOSから分離し、追加23件、既存関連を含む7ファイル69件が成功。
  同じ対象・種別・承認要求の同一タイトルを5分抑制し、キャッシュ故障時は出す。別session・失敗・別承認は隠さない。
  WindowsのAppUserModelIdと起動順、show → focus → 対象への転送、OS失敗ログ・重複予約解除も固定した。
  最終実装`5f5b7fbc`で全体**12,984 passed / 0 failed / 218 skipped（13,202テスト）**、
  **537 passed / 0 failed / 20 skipped（557ファイル）**。CJS6ファイルも100件成功。
  typecheck・build成功。既存Vitestテストの変更・削除・skip追加・判定緩和はない。
- 実store / gateway / preload / rendererを使う専用Electronで、合成clickからの対象選択、ja / en、失効通知、入力送信0・自動承認0・ページエラー0を確認・目視した。
  通常パッケージと同じbundle署名整備をしたコピーでは、ネイティブ通知4件のOS受付（show）も成功した。
- 2026-11-26は利用者の実クリックを受信し、専用Electronの対象session・可視・フォーカス検査が成功した。
  JSONのfocus値は画像保存後に再取得していたため、検査時の値を固定するようharnessを修正した。初回の証跡はfindingsへ残す。
- **macOS受け入れ完了:** 通常パッケージの本物のmainへ認証HTTPで承認要求を発行し、利用者がOS通知を実クリックした。
  非フォーカスのSettings画面から対象sessionと承認画面へ戻り、OS上の可視・フォーカス、write / shell未許可、許可ボタン無効を検査した。
  最後にharnessが実UIから拒否し、HTTP 200の拒否応答も確認。最小化済みからの復帰は今回実測していない。
  バナー表示と通知設定のOFF復元は利用者が確認した。ad-hoc署名の弱い検証という条件は維持する。
  証跡は`outputs/venice-notifications-packaged/runtime-nOBI12/`。検証用子プロセスは正常終了し、通常アプリ・開発サーバは再起動していない。
- 正のharnessは`test/venice-notifications.visual.cjs`と`test/venice-notifications.packaged.cjs`。仕様・コマンドは計画§17。証跡はGit除外のoutputs配下。
  実Venice送信とスマホへの実送信は行っていない。attestationは保留。Chat On Steroidsへ提出済みのPRとそのブランチは変更しない。

### ChatGPT整理 — 接続案内・実行ブラウザー選択を共有管理から分離

実装は`fb28e409`。旧ログイン・実行先選択・ChatGPTへのプラグイン追加案内を削除した。
拡張導入は同じDOMをVeniceのdialogで開く。導入先は表示内の選択だけで、保存済み実行ブラウザーを上書きしない。
共通profile / APIキー・権限・MCP接続、ローカルProject・承認・ツール・履歴・通知・Core Stopは維持する。

最終標準verifyは**10,782 passed / 0 failed / 218 skipped、534 passed / 0 failed / 20 skippedファイル**（554ファイル）。
親10,779件から専用5件廃止・新規8件で差し引き+3、説明不能な増減0。CJS142件、typecheck / buildと4実Electron検査も成功した。
初回全体の2失敗は、未使用glyph定義と旧Continue前提の混在assertを修正して解消した。判定やtimeout・skipの緩和はない。
導入図の狭幅重なりも解消し、現行Veniceからの導入・共通Plugins設定を含めPNG46件と結果JSON3件を保持する。
通常版・常用開発アプリ・個人用Chromeは未操作。実送信、push・PR操作も0。詳細と廃止台帳は`venice-connection-ui-retirement.md`。

### ChatGPT整理 — 旧Browser設定を削除し、共通の接続・記録管理を可視化

実装`13d6cedd`。旧タブ配置・refresh / preference・ChatGPT表示と自動compact設定のrenderer所有者を削除した。
共通port / Disconnect・記録容量は既存routeの「接続と履歴」に残し、メニューと検索から使えるようにした。
保存済みui / sessions / compaction値・optionalの未設定とacknowledgementは保持し、共有保存で閾値を再計算しない。

標準verifyは初回から**10,778 passed / 0 failed / 218 skipped、532 passed / 0 failed / 20 skippedファイル**（552ファイル）。
親10,782から専用11ケース廃止・新規7ケースで差し引き−4、全ファイル照合で説明不能な増減0・skip不変。
CJS142件、関連386件と最終layout / i18n / main texts 80件、typecheck / build、実Electronの2検査が成功した。
ja/en・1280px / 800pxの共有設定・記録容量dialogと設定検索を確認し、PNG17枚・結果JSON1件を保持する。
通常版・個人用Chromeは未操作。常用開発版の再起動、実Venice送信、push・PR操作も0。範囲と台帳は`venice-browser-settings-retirement.md`。


### ChatGPT整理 — 旧Goal / Models / Workers設定ページを共有管理から分離

実装`4dd898a0`。旧設定ページ・35コントロールと専用Goal catalog / worker roster presenterを物理削除した。
APIキー管理と既存checkoutの明示review・確認付きcleanupは「ツールとアクセス」へ残し、旧routeも同じ共有ページへ解決する。
共有保存では旧ui / goal / compaction / multiAgentの値とoptionalの未設定を保持する。secret IPC・権限・履歴・通知・Core Stopのbackendは変更していない。

最終標準verifyは**10,785 passed / 0 failed / 222 skipped、535 passed / 0 failed / 20 skippedファイル**（555ファイル）。
親10,818から専用40件廃止・新規7件で差し引き−33、全ファイル照合で説明不能な増減0・skip不変。
初回4失敗は旧タブ参照2件・孤立plural form・旧worker補足文への混在参照で、対象実行で切り分けて修復した。
CJS142件・typecheck / buildと実Electron7検査が成功。ja/en・1280px / 800pxの共有キー・checkout管理も確認した。
`settings-layout`のHealth整列だけは比較元でも同値で失敗する既存不具合として未解消。閾値を緩めず、別件として保持する。

専用翻訳base120キーと未参照3系列の派生plural formを13カタログから除き、残る既存訳の変更は0。新規2キーはja/enへ登録した。
通常版・個人Chromeは未操作、実Venice送信・push / PRなし。範囲・全廃止名と継続検査は`venice-agent-settings-retirement.md`、証拠は`outputs/venice-agent-settings-checks/`。


### ChatGPT整理 — 非表示の会話スタイル編集UIとCore instructionデータを分離

実装`8ada6cbb`。Personality / Writing styleのDOM10 ID・textarea2個、編集listener・専用保存 / 描画・CSSを削除した。
保存値は共通Core MCPのinstruction生成でも使うため、sharedの既定文・生成器・config / IPCと検査は維持する。
共有設定保存ではキーの欠落・明示undefined・空文字・カスタム文を変えず、旧フォームから既定文を書き戻さない。

標準verifyは全体1回で**10,787 passed / 0 failed / 222 skipped、536 passed / 0 failed / 20 skippedファイル**（556ファイル）。
親10,785 − 専用4廃止 ＋ 新規6 = 10,787。全ファイル照合で説明不能な増減0・skip不変。
共有dirty-fieldと⌘K・検索のassertは現行コントロールへ移し、初回の旧検索語2失敗も修復した。
CJS142件、typecheck / build、実Electronの現行Venice・accessibility・設定検索が成功。en / ja・1280px / 800pxの共有管理とCore用保存値の保持を確認した。

専用14キーを13カタログから削除し、残存訳変更と新規キーは0。src/main / preload / shared・拡張・依存・CIは変更していない。
通常版・個人Chromeは未操作、実Venice送信・push / PRなし。範囲・全廃止名・継続検査は`venice-chat-style-retirement.md`。


### ChatGPT整理 — 非表示composerのPlan生成を共通進捗表示から分離

実装0951398b。Plan生成・stage編集・新規送り出しと/planをrendererから削除した。
Core agentPlan・human userRequests、保存済みstages / objectiveのretry・履歴とプロセスStop、既存APIとui.planBackendは維持する。
専用31キーを13カタログから削除し、残存訳変更0。専用23ケース廃止・新規5ケースの全体は10,769 passed / 0 failed / 222 skipped。
537 passed / 20 skippedファイル（557）、説明不能な増減0・既存skip不変。CJS142件・typecheck / buildと実Electron5本も成功。
既存Healthの上下差2.61pxは0c550e67で0.61pxへ修復した。既存2px判定を変えず、padding合計とcard高さを維持する。
通常版・個人Chromeは未操作、実送信・push / PRなし。廃止台帳と保持検査はvenice-composer-plan-retirement.md、整列はvenice-health-alignment.md。


### ChatGPT整理 — 旧画像生成コマンドを共通画像機能から分離

実装f2c8a206。旧/imageの特別解釈・draft書換え・imageRequest生成とmenu登録をrendererから削除した。
実Skillのimage、共通の画像添付・履歴 / 保存・CSP、Core image結果とmain / preload / sharedの互換APIは維持する。
chat343関数中340本文不変。専用1キーを13カタログから削除し、新規キー・残存訳変更0。

標準verifyは10,771 passed / 0 failed / 222 skipped、538 passed / 0 failed / 20 skippedファイル（558ファイル）。
親10,769 − 専用1 ＋ 新規3 = 10,771。全ファイル照合で説明不能な増減0、テストファイル削除0・既存skip不変。
関連625件・typecheck / buildと実Electron2本も成功した。CJS142件は変更対象外のため前段の有効な検証を再利用。
state fixtureのCSS / NodeFilter不足は0293c7abで修復し、pin 5回のfocus assertも追加した。全体のReferenceError出力0。

通常版・個人Chromeは未操作、実送信・push / PRなし。台帳と共通検査の継続先はvenice-composer-image-retirement.md。
残るGoal / Loopの専用生成・送信と他の非表示composer所有者を整理してからDesktop AX / visionへ進む。


### renderer検証の見逃しを防ぐ

28df6767で2共有fixtureのWindow例外をafterEachの失敗にした。
実際のNodeFilter欠落の負例が赤になることを示し、復元後に全consumer22ファイル・826 passed / 0 failed / 0 skippedを確認した。
case追加・削除は0。製品コードは変更せず、未変更部分の全体・native証拠を再利用する。再現はvenice-dom-test-globals.md。


### ChatGPT整理 — 旧Goal / Loop UIを保存状態と共通制御から分離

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


### 2026-12-01 — Compact / モデルUI整理とDesktop / PNG MVP

`3bf42f8b` / `44507723`で非表示の旧Compact / Resume・モデルpicker / slider・専用app commandを除き、保存済みhandoff / exact default / retry / model表記と共通ownerを保持した。
`68a5b579` / `0ee4734d`でread-only DesktopとPNG1枚のUI添付を実装。macOSのnative AX17要素・640×416 PNG46,044 bytesを実測し、全通信ローカルの実Chromiumで画像のFile受付・次turn添付・light/dark / 390px表示も確認した。
実ツールのread→find→patch→固定Node検査→observe、canonical履歴6件（先行観測1を含む）とrun失効も成功。実Venice送信0であり、モデルの画像理解の実測には数えない。

標準verify: **10,750 passed / 0 failed / 222 skipped、543 passed / 0 failed / 20 skippedファイル（563）**。
親10,750 − 廃止21 ＋ 新規21 = 10,750。全ファイル照合の説明不能増減0、skip不変。CJSは142＋7=149、失敗0・skip0。
型・build・実Electron composer / Venice workspaceも成功。通常版・個人Chromeの操作、push / PRは0。
詳細・初回失敗と修復・件数台帳は`venice-overnight-20261201.md`。9はmacOS read-only完了、10 / 11は上表の実測を残す。
