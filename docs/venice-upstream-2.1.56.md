# Chat On Steroids 2.1.56からの選択的取り込み

## Veniceにも効く共通修正を採用する

2026-11-29、Chat On Steroidsの公開リリース`v2.1.56`（`ebbf2ba7`）から、
Veniceのローカル作業・履歴・ファイルパネルにも必要な修正を選んだ。
全体のバージョン更新ではないため、アプリ・拡張のversionは**2.1.55のまま**。
productName / appId、ユーザーデータの場所、開発表示名、既存の接続先と権限既定値は変更しない。
この作業でGitHubへのpush・PR、通常版アプリの操作、Veniceへのモデル送信は行わない。

参照: https://github.com/totec448-spec/chat-on-steroids/releases/tag/v2.1.56

| 採用する修正 | Veniceでの効果 | 元コミット |
| --- | --- | --- |
| 保存完了後の再読込失敗・POSIX権限・古いwatcher結果の対策 | 保存済みを失敗と誤認せず、新しい編集を保持。再保存前に明示Refreshでrevisionを取得 | `de8c6175` / #2262 |
| 作成・リネームの競合防止 | 同じ／重なるrootの操作を順序化し、名前の取り合いで内容を置換しない。別rootは独立 | `2e708ade` / #2258 |
| Git commitのprivate indexと不確定結果の保持 | 無関係な部分stagingを保護。hook等の中断を「未commit」と決めつけず回復用lockを残す | `1a123605` / #2259 |
| 時間・容量・件数の単位境界の丸め | 1000ms / 60秒等で不自然な表示を避ける | `bfb16c71` / #2274 |
| Markdownのコード範囲判定 | 見出し・区切り直後の字下げコードとHTML/commentを正しく区別 | `5f19079e`, `98498c21` / #2277 |
| plugin ZIPのWindows予約名拒否 | CONIN$ / CONOUT$ / COM0 / LPT0等の不正なアーカイブ名を拒否し理由を安全に記録 | `9f58fcb8` / #2278 |
| 長い履歴のmetadata再構築 | 公開されるlive mapはコピーを維持し、未公開の再構築mapだけをin-place更新。読み取りcarryの余計な保持も削減 | `4418e821`, `f3ec7151` |
| durable stateの読込診断 | strict読込の破損とOS拒否を区別し、機密内容を出さず同じ原因の反復ログを抑える | `05814218`, `ed3ce69c`, `1d5ac6dd` |

## 取り込み元とローカルの対応

`git cherry-pick --no-commit`（merge元は`-m 1`）で取り込み、元作者と出典をコミットに保持した。

| 元コミット | ローカルコミット | 扱い |
| --- | --- | --- |
| `de8c6175` | `d27fed86` | 採用 |
| `2e708ade` | `a66f1838` | 採用 |
| `1a123605` | `53ab6f93` | 採用 |
| `bfb16c71` | `2f3eac17` | 採用 |
| `5f19079e` | `d5c694cf` | 採用 |
| `98498c21` | `d5c694cf` | 前のMarkdown取り込みに包含（追加コミットなし） |
| `9f58fcb8` | `0b1f86e8` | 採用 |
| `4418e821` | `33ed49aa` | 採用 |
| `f3ec7151` | `5b7446b5` | 採用 |
| `05814218` | `7e0f12c4` | 採用 |
| `ed3ce69c` | `f915d3d9` | 採用 |
| `1d5ac6dd` | `127078a5` | 採用 |

元のローカル`v2.1.55`は`a6936f41`、公開タグは`256e81b9`で履歴が異なるが、tree差分は0。
元タグは上書きせず、公開baseを`upstream/v2.1.55`として取得した。
比較対象はこの公開baseから`v2.1.56`までの95 non-mergeコミット（差分99ファイル）。
元タグ間の素朴なlogでは無関係な過去履歴まで含まれるため、採用候補の抽出には使っていない。

## 採用しないもの

- ChatGPTのmodel picker / Older models / effort、Goal、worker deadline・復旧・rotation等:
  Venice gatewayの現在の経路では使わない。接続先整理前にChatGPT専用処理を増やさない。
- unattributed noticeの新設定、provider session attribution等: 今回の共通修正から切り離す。
- 開発表示名PR #2285: フォーク側で既に独自のブランド切替があるため重ねて取り込まない。
- release version / What's New / manifest: 部分取り込みなので更新しない。
- private endpoint / attestation輸送: 今回の対象外。既存Web UI輸送を維持する。

## Venice向けの適合と追加の修正

- localeの挿入位置衝突は既存のVenice/dev名と新しいGit診断を両方保持した。
  元の全カタログを残し、フォークの規律に合わせて新規5キーをenにも明示登録した。
- `applyToSummary`の衝突解消では既存のVenice run追跡を維持した。
  追加したcompleted / failed / stopped / interruptedの4回帰が初回はすべて失敗した。
  原因はrebuild後に古いcheckpointの`veniceRuns`を残していたこと。
  `98dc560d`で履歴から再計算した値を採用し、終了済みrunの復活を防いだ。
- 元のWindows限定case-only renameテストを同じassertのまま全OSへ広げると、
  このMacの大文字小文字を区別しないfilesystemで失敗した。
  `04a74dbe`で衝突判定をlexical名ではなく検証済みcanonical pathへ変更。
  ファイル／ディレクトリの改名成功と、別名hard linkの衝突拒否を検査する。
  大文字小文字を無条件に同一視する変更ではなく、sandbox・link拒否・最終再検証は維持する。
- 保存結果の既存assertはoptional chainingでundefinedが通る形をやめ、preview非nullを明示確認して強化した。
  Gitの旧rollback期待値の更新は、元PRのprivate index / 回復状態を保持する新契約に合わせたもの。
  テスト削除・既存skip追加・assert／既存timeoutの緩和は行っていない。

## 再実行方法と証拠

独立したworktreeで`npm ci`を実行し、rootのnode_modulesと共有しないことを実ディレクトリとinodeで確認した。
rootのdev watcherへ未検証コードを流さずに検証するための分離。検証後は正本の
`/Users/atsu/chat-on-venice`の既存ブランチへfast-forwardで反映する。履歴の再構成はしない。
NodeはVoltaの22.23.5。作業ツリー内で次を実行する。

```sh
npm test -- test/project-files.test.ts test/session-metadata-diagnostics.test.ts
npm run typecheck
npm run build
npm run verify
npm run verify:ui -- pr-workspace
```

`verify`は全Vitestを通常群とnative入力2ファイルの直列群に分けて実行し、privacy / notices / ripgrep / typecheckも確認する。
CJS6ファイルは`npm test`の先頭で実行される。`npm exec --prefix`はcwdを変えないため使わず、
別ディレクトリからは`npm --prefix <worktree> run <script>`を使う。
実コマンド・全出力はGit除外の`outputs/upstream-2.1.56-checks/`。
途中の`targeted-baseline-invocation.log`は誤ってrootの旧候補を実行した記録であり、取り込み候補の合格証拠には数えない。

### 2026-11-29の最終検証

- `npm run verify`: 終了コード0。通常群は538 passed / 19 skippedファイル、
  13,077 passed / 0 failed / 194 skipped。直列群は1 passed / 1 skippedファイル、
  6 passed / 0 failed / 24 skipped。
  **合計539 passed / 0 failed / 20 skippedファイル、13,083 passed / 0 failed / 218 skipped**。
  取り込み前の13,003 passedに対して+80。既存skip総数は218のまま。
- CJS6ファイル: **142 passed / 0 failed / 0 skipped**。Vitestに含めず別集計。
- 修正後のFiles / Venice replay対象2ファイルは67 passed / 0 failed / 0 skipped。
  その前の関連19ファイルも531 passed / 0 failed / 1 skipped（当時のWindows限定case-onlyケース）。
  このskipは後に解除してMacで実行し、失敗を製品側で修正した。
- `npm run typecheck` / `npm run build`: ともに終了コード0。
  verify内のprivacy、license notices、native source metadata、ripgrep、Electron解決も成功。
- 全体ログには既存jsdom fixtureのNodeFilter / CSS未定義や未実装DOMのstderrがある。
  テスト失敗にはなっておらず、これを消すための無関係な変更はしていない。

- `npm run verify:ui -- pr-workspace`: **1/1成功**、renderer errorsは空配列。
  実ElectronのCodeMirrorで保存後のrevisionなし状態→Refresh→再保存、新しいdraft保持を確認。
  英語と日本語の通知、820×740の狭いウィンドウも通した。
  実PNGの目視では、更新ボタンがパネル内に収まり、再読込前の保存無効、日本語通知の折返し、
  再保存後の通常preview復帰を確認した。既存レイアウト・色・コントロールを維持している。
  証拠は`outputs/upstream-2.1.56-checks/ui/`のPNG3件と`results.json`。

- 正本へのfast-forward反映後、開発版だけを同じuserData / 8766で再起動して新mainを読込。
  両helloはpaired=true、通常版PID25120は不変、開発版のactive grantは0。
  実行時の生成コードに今回の履歴・診断修正があり、sourceより新しいことも確認した。
  検証用worktreeは反映後に撤去し、採用コミットと選定ブランチ、必要な証拠は残す。

### 未確認と次

- Windows / Linuxの実機は未確認。Git hook・sparse / split index等はこのMac上の実Gitリポジトリで検証した。
- 履歴再構築の回帰は6,000 tool callの欠落なし・再構築3秒未満をassertした合成試験。
  releaseの83 MB / 94秒という元の測定値を、このMacや実Veniceで再計測したわけではない。
- パッケージ生成と実Veniceのモデル送信は今回実施していない。
- `npm ci`のaudit表示は既存lockで15件（moderate 8 / high 7）。依存・lockは変更しておらず、audit fixは今回の対象外。
- 次はロードマップどおりChatGPT専用処理の整理。共通の承認・実行・履歴・通知は維持する。
