# Chat On Steroids 2.1.57からの選択的取り込み

## 方針

2026-11-30、公開リリース `v2.1.57`（commit `7b1bfad6`）のうち、現行Veniceの共通ファイル操作・検索・プロセス・bridge・ウィンドウと検証に有効な修正を採用する。
全体mergeや製品のversion変更はしない。ChatGPT専用ページ・Setup・送信の廃止を巻き戻さない。
通常版・個人Chromeの操作と稼働中アプリの手動再起動は行わない。保存済み設定、productName / appId、権限既定値と送信方式は変更しない。push / PR / 実Venice送信は行わない。

参照: https://github.com/totec448-spec/chat-on-steroids/releases/tag/v2.1.57

## 取り込み対象と理由

| 修正 | 出典 | 理由・変更範囲 |
| --- | --- | --- |
| POSIXのバックスラッシュ名をFiles / Git / searchで保持 | bb998a0f, c33b3a64, 77c28b3f | project-files / project-git / searchと回帰。共通ローカルProjectの正しいパスを維持するため |
| 不正UTF-8名・rename・BOM・不完全Git一覧 | eae61ad1, 8b10a36b, f88701c6, d88fc632 | project-git / file-panelと回帰。1名の不正で全体を失わず、未表示をcleanと誤認しないため。backupの追加と削除は同じ取込単位に畳む |
| シグナル終了の128+signalステータス | 10a9554e | unified-execと回帰。既存Veniceのobserver / stdin / process Stopを保持し、クラッシュを正常終了と誤認しないため |
| browser_tabsのbrowser種別 | 6c8650ad | browser-control / bridgeと回帰。共有browserツールで組込と外部を区別。権限は広げない |
| bridgeのinvalid JSON / null / 過大body | cb5b2bfa, f1035193, 8e25f949 | bridgeと回帰。既存gateway / provider停止境界を保持して共通HTTP診断を正す |
| Linuxのtray未検出時はminimize、遅延検出の回復 | 38613476, e47a44f4, 21bd0db0 | linux-tray / window-lifecycle / indexと回帰。macOS / Windowsの動作は変えず、Linuxで隠れたままにならないため |
| UI検証のresize完了待機とLinux terminal表示 | 95e8096f, 5b94e5ad, 976d7d27 | 共通UI検証helper・2消費先と回帰。要求した実サイズで検査するため |

## 除外

- ChatGPTの添付名衝突・upload診断: 34a13d12 / 85e4d335 / 4b39100a。ページ実装は廃止済みで、復活させない。
- Setup rail / composer modelの表示変更: 3ba2dbc7 / c893850f / 0a2ae0e6 / 3eab9514 / 62af06a6。対象UIはVeniceで廃止・非表示。今回は現行共通経路の不具合修正を優先する。同commitに含まれる設定検索placeholderのellipsisは任意の表示改善として今回除外する。
- input-queue検証の引数変更: 7b2a4e8f。旧ChatGPT composerの検証用で、今回の消費先ではない。
- DEV badge: d87cdebe。フォークで合意済みのヘッダ・タイトルの `Chat On Venice (dev)` を維持し、任意の見た目変更を混ぜない。
- release / What's New: a3eae9e3 / 498fd46c。選択的取り込みであり、アプリ・拡張の2.1.55宣言は維持する。

## 検証

通常版・開発watcherを避け、独立worktreeに独立したnpm ciを実施。Node 22.23.5を明示する。
実行ログと画像は `outputs/upstream-2.1.57-checks/` に保存する（Git除外）。

```sh
# 各worktreeで独立したnpm ciを実施。node_modulesは共有しない。
# Macで通常版を終了させる必要はない。NodeはVolta 22.23.5。
node -e "require('electron')"  # Electronの遅延取得を並列テストより先に完了させる
npm test -- test/project-files.test.ts test/project-git.test.ts test/renderer-file-panel.test.ts test/search-ripgrep-stream.test.ts test/unified-exec-exit-code.test.ts test/bridge.test.ts test/browser-control.test.ts test/linux-tray.test.ts test/window-lifecycle.test.ts test/ui-check-window.test.ts
npm test -- test/venice-exec.test.ts test/venice-write-stdin.test.ts test/venice-electron-provider.test.ts test/unified-exec-mutex.test.ts test/unified-exec-output-stream.test.ts
npm run typecheck
npm run build
npm run verify:ui -- venice-workspace
npm run verify:ui -- workspace-terminal
npm run verify:ui -- compact-chat-rows
npm run verify
```

別ディレクトリからは `npm --prefix <worktree> run ...` を使う。npm execのprefixだけでcwdを変えたと扱わない。
標準verifyは全Vitestを通常群とnative入力の直列群に分け、privacy / notices / typecheckも実行する。
CJS6ファイル142件はnpm testの先頭に含まれ、Vitestとは別集計。

## 適合時の判断

- 並行PR由来のGit衝突は、バックスラッシュ名保持と不正UTF-8名拒否・両回帰を合わせて解消。
  project-gitの製品コードはv2.1.57と一致。既存のcase-only rename修正はproject-filesに維持する。
- mainのLinux tray追加は、既存のinitialTrayImageと `COS_TRAY_DIAGNOSTICS` ゲートを保持して解消。
  macOS template icon / userData / developmentブランドと、provider起動拒否は維持する。
- unified-execはVeniceのobserver / pipe stdin / interaction lock / grant再検証を維持したまま、終了シグナルのステータスだけを採用。
- 元のGit修正で追加→次commitで削除された733行のbackupは同じ取込単位に含め、成果物・履歴にbackup追加を残さない。
- フォーク側の追加回帰2件は、SIGKILLによる実プロセスの137とcallId再取得、Venice認証HTTPの400 / null / 413および401・410の優先順を検査する。
- 既存の実Electron検証でen 1280px / ja 800pxの不完全Git一覧を描画し、clean表示にならないことを確認。
  設定・接続・承認・履歴の既存assertは残す。UIは既存スタイルのまま、文言は既存t()カタログを使う。

## 出典とローカルcommit

| ローカルcommit | 内容 | 元commit |
| --- | --- | --- |
| `34ae7979` | Preserve POSIX file names and incomplete Git snapshots | `bb998a0f`, `c33b3a64`, `eae61ad1`, `8b10a36b`, `f88701c6`, `d88fc632`, `77c28b3f` |
| `f779c887` | Report command exits caused by signals | `10a9554e` |
| `a01609c5` | Identify browser hosts and report invalid bridge bodies | `6c8650ad`, `cb5b2bfa`, `f1035193`, `8e25f949` |
| `f9271960` | Keep Linux windows reachable without a tray | `38613476`, `e47a44f4`, `21bd0db0` |
| `6fd152c4` | Wait for requested UI check window sizes | `95e8096f`, `5b94e5ad`, `976d7d27` |
| `62a51c65` | Verify imported fixes through Venice runtime paths | Veniceでの追加検証 |

## 2026-11-30の結果

- `npm run verify` は全体1回で成功。通常群は **533 passed / 19 skippedファイル、10,812 passed / 0 failed / 198 skipped**。
  直列群は **1 passed / 1 skippedファイル、6 passed / 0 failed / 24 skipped**。
  合計 **534 passed / 0 failed / 20 skippedファイル（554）、10,818 passed / 0 failed / 222 skipped**。
- 件数収支は前HEAD `ff6407fd` の10,778 passed / 218 skippedから、44ケース追加（40成功、Linux専用4件はこのMacでskip）。
  既存ケースの削除・skip追加・assert / timeout緩和は0。追加Linuxケースは元実装のrunIfを保持したもの。
  ファイルごとの実収支は `count-accounting.json`、説明不能な差は0。
- CJS6ファイル **142 passed / 0 failed / 0 skipped**。Vitestの10,818には加算しない。
- 初回の対象10ファイル実行では、Electron 44のrequire時遅延取得が並列で競合し、project-gitの収集が失敗した。
  他9ファイルは1,041 passed。npm ciで依存を分離したこととは別の初回取得競合であり、製品コードの不具合として扱わない。
  Electronを先に単独requireして実ファイルを確認後、project-gitとVenice境界等の6ファイルは **71 passed / 0 failed / 5 skipped**。
  既存verifyも本体解決をテスト並列開始前に行うため、テスト・依存・timeoutの変更で回避していない。
- typecheck / build成功。verify内のprivacy / license notices / native source metadata / ripgrep / Electron解決も成功。
- 実Electronの `venice-workspace` / `workspace-terminal` / `compact-chat-rows` は **3/3成功**。
  英語・日本語の不完全Git一覧がclean表示にならず読めること、通常Veniceの共通設定・承認・履歴、実PTYの入力・Ctrl-C・終了とウィンドウ内への収まりを確認。
  生成したPNG / JSONは33件すべて非0バイト。PNGの目視でも通知文の欠けなし、terminal paneがウィンドウ内にあることを確認した。
  証拠は `ui-artifacts.json` と `ui/`。

## 未確認と次

- Windows / Linuxの実機とパッケージ生成は未実施。Linuxのtray検出・遅延回復は依存注入による全分岐テストで確認した。
  不正UTF-8名の実filesystem試験4件はLinux専用のため未実施のまま引き継ぐ。通常のBOM・バックスラッシュ名はMac上の実Gitで確認済み。
- 稼働中の開発版を手動で再起動・再読込していない。実Venice送信、通常版操作、GitHubへのpush / PRは0。
- 次は従来の整理キューへ戻り、残るGoal / Models / Workers設定UIを共通管理から分離する。Desktop拡張の前に整理する順序は変えない。
