# macOS総合検証 — 2026-12-01

読む→検索→編集→コマンド検査→画面取得→履歴→失効を、通常版を動かしたまま3回連続で確認した。実stdin / 空poll / 同一call再取得と、Stopが別runのプロセスを止めないことも3回成功。macOSのローカル受け入れは通過した。続く実Veniceの合成カード反復も、新規chat3件・計6送信で3/3成功した（実行前にツール名と引数を照合、応答改変なし）。ロードマップ11はmacOSの基本経路を受け入れ済み。Windows / Linux実機は後述の利用者判断で機材待ちの別枠へ延期した。

## 今回通したもの

アプリ実装は`843a4277`から変更なし。検証用harnessの補強は`e50e81f8`。

| 経路 | 実行と結果 | 証拠 |
| --- | --- | --- |
| nativeツール連結 | 完全版3/3成功。各11件のhost_admitted tool記録、PNG 640×416 / 46,044 bytes、5 grant全て失効 | `native-full-{1,2,3}/{result.json,chain.json,process-lifecycle.json,observation.png}` |
| 実プロセス | stdinの1行配送・空poll・stdout/stderr分離・同一callId再取得が成功。AのStopでAが実終了しBは生存、BのStop後も実終了 | 上記`process-lifecycle.json` |
| Chromiumの8検証 | panel / patch / exec / stdin / find / popup / Desktop画像 / 通信断が全成功。全HTTPをローカル応答またはabort、個人Chromeと実Veniceは使わない | `visual-checks.json`、各`visual-*/` |
| Electronの4フェーズ | 履歴seed → 別processでrestore、通知の合成クリックによる対象選択、実rendererの共有workspaceが成功。OSバナーは再送しない | `electron-checks.json`、各`electron-*/` |
| 実モデルの反復 | 別コード・個数の合成カード3/3成功、6 POST全てHTTP 200 / response.completed。画像だけのコードと個数、AXボタン名を照合し、各runを失効 | `outputs/venice-vision-repeat-20261201/result.json`（別ルート） |
| パッケージ生成とruntime | macOS arm64を再生成。MCP依存、Sharp/libvips、PTY、tree-sitter、native Desktopの実ロード成功 | `package.log` |
| パッケージの通常起動 | 専用userData / 8878でapp started・window loaded・renderer state readyを確認、10秒以上生存後に正常終了。単なるexit code検査ではない | `packaged-gui.log`、`packaged-profile/app.log` |
| 配布構成audit | metadata / icon、実行可能8ファイル、thin Mach-O 24件、deployment floorと署名方針の既存audit成功 | `package-audit.log` |
| 型・同梱情報・既存契約 | typecheck、privacy / notices成功。変更したsmokeを参照する既存packagingテスト32/32成功 | `typecheck.log`、`privacy.log`、`notices.log`、`packaging-tests.log` |

証拠のルートはGit除外の`outputs/venice-final-regression-20261201/`。実モデル行以外はその配下を記した。Chromium / ElectronのPNG / JSONは存在・非0サイズ・各実行後の更新時刻を検査してから保存した。mobile暗色の画像添付、日本語の通信断／失効表示、日本語workspaceと保持履歴を実画像で確認した。

ローカル検証の前後では、通常版2.1.57（8765）と開発版2.1.55（8766）は同じPID・paired=trueを維持した。起動したパッケージと合成window / processは終了し、8878は閉じた。通知設定は変更せず、このローカル段階の実Venice送信は0。後続の実反復は6送信、push / PR操作は全工程で0。

## 全体テストは同じアプリ実装の証拠を再利用

前回の`outputs/venice-desktop-vision-live-20261201/full-final.json` / `full-final.log`は、Vitest **10,758 passed / 0 failed / 222 skipped、544 passed / 20 skippedファイル（564）**、通常入口のCJS **155 passed / 0 failed / 0 skipped**。

今回`src/`・`extension/`の実装とpackage設定・依存は同一で、変更は検証harnessだけ。全体を確認済みという記録を新規実行と混同せず、この有効な証拠と、今回の32件・実native / Electron / Chromium・実パッケージの検査を組み合わせた。Vitestのcase / file / skip数は変わらない。

## 見つかった古い画面テストを修正

`venice-panel.visual.cjs`だけが初回に赤だった。期待は履歴導入前の4 RPC、実際は2つのnowステップ＋completedを保存する3 RPCが増えた7 RPCだった。agentの既存history契約とbackgroundの台帳を確認し、全7 RPCの正確な順序、2ステップのindex / name / args / ISO結果、completed本文、実history transportとの一致、同一runを検査する形へ更新した。

任意件数を許容したり履歴を除外したりせず、画像成果物とJSONも最後の判定前に確認する。初回のログは`visual-panel/run-first.log`、修正後は`visual-panel/run.log`。既存テストの削除・skip追加・timeout緩和は0。

## 再実行する

正本checkout・Node 22.23.5・独立したnpm ci・既存native helperが前提。OSの画面／アクセシビリティ同意は事前に必要。normal CoSやVenice開発版を終了する必要はない。

```sh
cd /Users/atsu/chat-on-venice
# 別々の実行結果を残す場合は各回直後に.tmp/venice-desktop-nativeを保存する
COS_VENICE_SCREEN_WINDOW='{"title":"CoS owned desktop fixture 0"}' \
  /Users/atsu/.volta/bin/volta run --node 22.23.5 \
  node scripts/verify-venice-desktop-native.mjs
node test/venice-desktop-images.visual.cjs
node test/venice-network.visual.cjs
npm run verify:ui -- venice-workspace
```

native検証とその画像を読むChromium検証はこの順に行う。画像送信は合成routeだけで、実モデルの認識とは別集計。履歴は`Electron test/venice-history.visual.cjs --seed`→`--restore`、通知は`Electron test/venice-notifications.visual.cjs`で、checkoutのElectronを使い`ELECTRON_RUN_AS_NODE`を外す。`--native`はOS通知を伴う別の検証なので今回付けない。

パッケージは通常の`npm run dist:dir:mac:arm64`で生成する。ローカルGUI smokeでは**必ず第3引数に専用userDataを渡し、既存appと別の空きbridge portを指定する**：

```sh
env -u ELECTRON_RUN_AS_NODE CLF_BRIDGE_PORTS=8878 \
  /Users/atsu/.volta/bin/volta run --node 22.23.5 \
  node scripts/smoke-macos-gui.mjs arm64 \
  /Users/atsu/chat-on-venice/outputs/venice-final-regression-20261201/packaged-profile
```

第3引数なしの既存CI呼出しは変更していない。今回のpackageはafterPackのad-hoc resource sealを検証したもの。Developer ID署名／notarizationやOS通知バナーの新しい検証には数えない。

## 残る受け入れ

- **Windows**：後続`721b44ed`でVenice観測の入口を接続した。対応環境でnative・通知・パッケージ起動を確認する必要がある。
- **Linux**：後続`0684c558`でread-onlyアダプターを実装した。string ID / AT-SPIとdisplay screenshotの契約を維持し、合成contractは成功。native・OS通知・パッケージ起動は対応OSでの実測が必要。

attestation輸送は別管理の保留、Chat On Steroidsへの既存PR用ブランチは凍結したまま。


## 実モデル反復後の復旧

`venice-image-input.md`の最終節が、3チャット・6送信の方法と結果の正本。実行前にDebuggerでツール名・引数を照合してから再開し、モデルへ修正指示を与えたり引数を書き換えたりしていない。準備中の2件の中断（fixture未ready、旧tabを指す承認をdeny）はともに0送信で、モデル試行3件とは別に記録した。

この実測では開発版だけを一時window policy付きで再起動し、終了後は同じ8766 / userDataへpolicyなしで復旧。通常版は全工程を通して同じPIDを維持した。全fixture終了・全grant inactive・両bridge paired=trueを照合。追加の総合記録は`outputs/venice-final-regression-20261201/acceptance.json`、生の認証情報／request／SSEは保存しない。

受け入れは今回の合成データによるmacOS MVP。自然画像・別モデル・無人長時間の成績は未測定。Windows / Linux実機は対応環境で継続する。


## 後続のWindows接続修正 — WIN-OBSERVE-20261201-1

上記のローカル／実モデル受け入れは`8fd879e8`時点の記録。後続`721b44ed`では、Windowsの通常Desktop名とVenice名が一致していないことを発見し、既存の共通native読取ownerへ接続した。Macの観測処理本文・control / clipboard本文と通常Windows MCP契約は維持する。

修正後の新規全体実行は **10,771 passed / 0 failed / 222 skipped、545 passed / 20 skippedファイル（565）**、CJS **155 passed / 0 failed / 0 skipped**。前回から新規13ケースだけ増え、既存ファイルのcase数・statusの変化は0。型チェック・build、Macの実native全連結1回も成功し、11 canonical tool calls、stdin / poll / replay / 別run Stop分離を確認した。PNGは640×416 / 46,044 bytesで目視済み。

検証根拠は`outputs/venice-windows-observe-20261201/{full.json,full.log,test-count-delta.json,native/}`。Windows選択を必須assertにした合成テストであり、Windows実機の観測成功とは扱わない。この追補では追加の実Venice送信・通常版停止・pushは0。既存の実モデル3/3を、新候補で再送した結果として数え直さない。Windows実機とLinuxアダプター／実機を残して11は進行中。


## 後続のLinux接続 — LINUX-OBSERVE-20261201-1

`0684c558`で、Linuxの既存read-only観測をVeniceの`desktop/observe`へ接続した。`snapshot`は返された文字列IDを指定する文字観測、`screenshot`はdisplay 0の画面全体であり、ウィンドウ限定画像へ言い換えない。別のLinux opt-inとscreen同意、既存のbrowser / 自アプリ除外・ref検証を維持し、native入力は登録しない。

23件の新規Vitestと2件の新規CJSを追加。合成画像で再現した、圧縮が小さくても400万画素を超える場合と、PNGのbyte数がledgerを超える場合を修復した。Veniceの既存700KB / 400万画素以内へ、取得済みPNGだけを縮小する。通常MCPの画像予算は維持する。inventoryの待機中にrevokeされた場合はsnapshotを始めず、portal待機中の失効・screen喪失・opt-in OFFは画像を返さない。

新規全体1回は **10,794 passed / 0 failed / 222 skipped、546 passed / 20 skippedファイル（566）**、CJS **157 passed / 0 failed / 0 skipped**。前回10,771＋23＝10,794、CJS155＋2＝157。全ファイルのcase/status比較で他の増減は0、既存skipも不変。型チェック・build成功。

Macの既存native全連結を再実行し、11 canonical callsとstdin / poll / replay / Stop分離、640×416 / 46,044-byte PNGが成功。独立Chromiumの画像UIも2合成turn・1 observe・外部通信0で成功し、明色と390px暗色の実描画を目視した。画像／JSONは`outputs/venice-linux-observe-20261201/{native,visual}/`、全体と収支は同ルートの`full.json` / `full.log` / `test-count-delta.json`。既存の見た目・文言・操作は変えていない。

Linuxのbackendは合成応答であり、Linuxネイティブ画面・実モデルの新規試行には数えない。Windows / Linux実機を残して11は進行中。通常版維持、追加Venice送信・push / PR操作0。


## 実機待ちと日常運用の扱い — 2026-12-01

利用者から「一旦実機ないから大丈夫。開発をつづけて」と指示されたため、Windows / Linuxのnative・通知・パッケージ実機確認は機材待ちの別枠へ延期した。上の「11は進行中」は当時の状態として残す。現在はmacOSの受け入れを完了扱いにし、他OSを検証済みとはせずMacの日常運用改善を続ける。

後続のローカル許可一覧・個別取り消しは`venice-local-access.md`、根拠はfindingsの`LOCAL-ACCESS-20261201-1`を参照する。この追加は実モデルの再試行ではない。元のMac native・パッケージ・実モデル3/3の証拠と区別して記録する。

`b4689aed`の追加後は、全体 **10,815 passed / 0 failed / 222 skipped、548 passed / 20 skippedファイル（568）**、CJS **157 passed / 0 failed / 0 skipped**、typecheck / build成功。前回10,794に新規21件・2ファイルを追加し、既存ファイルの件数・status変化は0。実登録IPC handlerと既存kernelを通す合成NodeプロセスではAだけの取り消し／終了とB生存を確認した。別Electronでは本物のrendererと合成backendで一覧・再試行・フォーカス・日英／明暗／2幅を確認した。今回の追加機能を含むパッケージ生成や実Venice再送は行っていない。


## 新しい初回導線のパッケージ検査 — PACKAGED-ACCESS-20261201-1

アプリ実装`f5cc4e01`を通常のmacOS arm64 packageコマンドで再生成した。ad-hoc resource sealと
MCP / Sharp / PTY / tree-sitter / Desktopの同梱runtimeロードが成功。Developer ID署名／notarizationや新規Macへの導入は未確認。

`30b2d605`の手動harnessは実パッケージのmain / preload / rendererを使い、専用userData・空きbridgeポートで
日英ガイド・明暗・Escのfocus復帰・既存拡張導入画面・実HTTPからの承認画面とnative IPCによる拒否・設定とsessionの再起動保持を確認した。
ガイドの実矩形は1292×811 viewport内、横overflowなし。PNG5枚と結果JSONの実在・非0、検査中のrenderer例外0、
各起動の`shutdown sequence complete`とexit 0を確認してからPASSを出した。実ウィンドウ画像も目視済み。

根拠は`outputs/venice-packaged-frontdoor/runtime-kSmnbx/`、入口ログは同親の`acceptance.log`。
packageログは`outputs/venice-packaged-access-20261201/package.log`。関連5ファイルは**63 passed / 0 failed / 0 skipped**。
製品コード・依存・既存テストは変更していないため、全体10,827 / 0 / 222、CJS157、型・buildの前段の証拠を再利用し、新規実行とは数えない。

実フォルダー選択の自動操作は2回失敗し、承認後の個別取り消し・所有process終了は保留した。
既存のbackend検査をパッケージの実機結果に読み替えない。詳細と再開条件は`venice-local-access.md`。
最終検証の専用PID77385 / 77570・ポート53407 / 53417は終了し、通常版PID14820・8765と開発版8766はpaired=trueを維持。
実Venice追加送信・push / PR操作・通常版の停止は0。


## 通常版の更新経路から分離 — UPDATE-POLICY-20261201-1

実装`d7903abd`。VeniceではCoSのrelease確認・配布URL・install・quit handoff・Update allを入口で拒否／休止する。
旧更新後のChatGPTコネクター復旧も開始せず、通常の共通plugin管理と診断・履歴・許可・通知は維持する。
既存provider未指定／ChatGPTの更新契約は残す。

新規backend11件・renderer7件。最終全体は **10,845 passed / 0 failed / 222 skipped、552 passed / 20 skippedファイル（572）**、CJS **157 passed / 0 failed / 0 skipped**。
前回10,827＋18＝10,845。全ファイルのcase名／statusを照合し、追加2ファイル以外の変更・削除・新規skipは0。
関連336件、typecheck、build、既存Electron workspaceも成功。最終根拠は`outputs/venice-update-policy-20261201/{full-final.json,full-final.log,test-count-delta.json}`。

初回の全体は緑だったが、実パッケージ検査で新しい案内文が11pxと判明し失敗した。
新しい段落だけ既存tokenの14pxへ直し、全体を最終候補で取り直して上の数字を得た。元の11px検査を緩めず、失敗ログは`package-ui-first.log`へ保持した。

通常のmacOS arm64 packageを再生成し、ad-hoc seal・native runtimeを検査した。
本物のmain / preload / rendererでdownload / install / Update allを直接呼んで拒否され、refreshの後もcheckedAtはnullのまま。
Activityの日英案内・14px・横はみ出しなし、旧更新操作の非表示を確認した。ガイド・承認既定／拒否・再起動保持の既存検査も継続し、実画像7枚と結果JSON・通常終了の後にPASSを出した。
根拠は`outputs/venice-packaged-frontdoor/runtime-Uo9Vah/`、入口ログは`outputs/venice-update-policy-20261201/package-ui-final.log`。更新案内の日英の実画像を目視した。

利用者の承認後、開発版PID83597を通常終了し、旧dev serverだけを止めて同じ専用userData・8766で再起動した。
新PID15524、保存済みsession 12件の欠落0、renderer準備完了、bridge15 / paired=true、新起動以降に旧CoSのrelease通知が無いことを確認。
通常版の終了は利用者が手動操作したと確認したため、開発版の障害とは扱わない。検出直後に通常版を一度起動し直しており、以降の手動終了は自動復旧しない。
最後の通常版8765は2.1.57 / bridge15 / paired=true。実Venice追加送信・push / PR操作は0。liveの復旧入口と記録は`outputs/venice-update-policy-20261201/{start-dev.zsh,live-dev.log,live-health.json}`。
