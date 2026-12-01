# 2026-12-01 — renderer整理からDesktop MVPへ

基点d8867752。ユーザーは旧モデル選択 / Compact / Resumeの整理に加え、Desktop AX観測・画像入力 / 画面認識・総合検証まで承認した。
正本 /Users/atsu/chat-on-venice。通常版・個人Chromeは操作しない。push / PR・実Venice送信・実データの外部送信は行わない。
権限の拒否は回避しない。OS同意が不足する部分は対象を限定して記録し、独立した実装・合成検証を進める。

> この文書は初期Desktop MVPまでの作業記録。以後、実Veniceの画像理解が成功し、10はmacOS PNG MVPとして完了した。最新の11の受け入れと残件は`venice-regression-20261201.md`を参照。

## キューと受け入れ

1. 旧Compact / ResumeのUI・要求・再開ボタンを整理。保存済みhandoffと読み取り専用履歴、共通context推定・Core plan / requests / process Stopを残す。
2. 旧ChatGPTモデル選択UIを整理。記録済みmodel / effortの表示とsaved retry / config値・既存main契約を保持し、普通の入力を別modelへ黙って切り替えない。
3. Desktopのread-only観測を既存native owner / kernel / run認証へ接続。screenとcontrolは独立し、今回公開する観測から操作へ昇格しない。既定OFF・許可なし拒否・失効・所有run・履歴を検査する。
4. 画像入力 / 画面認識を既存UI送信経路へ接続。画像を単なるbase64文字列としてモデル本文へ流さない。合成画像で添付・上限・重複送信 / Stop・失敗を検査する。
5. 旧ChatGPT起動 / 再注入 / 実行の残存を分類。共通APIと履歴互換を説明して残し、使わない旧経路を完了と混同しない。
6. 最終候補で標準verify・CJS・typecheck / build、isolated実Electronと合成の連結検証。前後の全case収支、廃止理由、実測と未測定を記録してローカルcommit / FF統合する。

現在: 1完了。専用4caseを廃止し、共有handoff履歴・復旧epochのassertは継続。新規4case、関連8ファイル498 passed / 0 failed、typecheck / buildと実Electron composer検査が成功。全体収支は最後の候補で照合する。2も完了。モデル選択UIの専用17caseを廃止・4caseを追加し、exact default / saved retry / recorded labelは維持。型・build・関連テストと実Electronの共有操作を検証。台帳は`venice-model-ui-retirement.md`。次は3 / 4。


## Desktop / 画像の受け入れ状況

- 3: macOSのread-only AX / native screenshot・所有run・失効・重複再取得を実測済み。実装`68a5b579`。詳細`venice-desktop-observation.md`。
- 4: 画像入力・次turn添付・上限・Stop・重複防止と実ChromiumのFile受付を合成検証済み。Venice実モデルの画像理解は未測定のため、ロードマップ10は進行中のまま。詳細`venice-image-input.md`。
- 5: 残存entry pointと互換所有者を監査。共有retry / Core Stop・通知・保存値の変更なし。詳細`venice-residual-owners-20261201.md`。
- 6: ローカルの標準全体回帰・型・build・実Electron / Chromiumと実ツール連結を完了。実Venice画像認識と他OS実機は総回帰の残件。


## 最終検証（候補0ee4734d、harness追補を含む）

- 標準`npm run verify:ci`: 10,750 passed / 0 failed / 222 skipped。543 passed / 0 failed / 20 skippedファイル、合計563。
- CJS通常経路: 149 passed / 0 failed / 0 skipped / 0 cancelled。
- 基点d8867752の559ファイル・10,750成功から、Compact専用4とモデル専用17を廃止、新規4＋4＋9＋4=21を追加。ファイルは4増、case数は差引0。全ファイルとskip件数の照合で説明不能0。`outputs/venice-overnight-checks/count-accounting.json`。
- 新規Desktop合成テストはmacOSアダプターを固定し、ホストOSへ依存しない契約検査にした。最終追補後も9 passed。実プラットフォーム分岐は独立したnative harnessで確認。
- 型 / build成功。実Electron composerとVenice workspace、実native AX / screenshot、実ChromiumのFile添付・キーボード開閉・light/dark / 390pxが成功。
- 実ローカル連結: read→find→patch→固定Node検査（stdout validated、exitCode 0）→observe→completed履歴→revoke。result.txt=RESULT=42。先行観測1＋連結5ツールのcanonical履歴6件、失効後の新規call拒否。
- 共有renderer owner10個とconfig / shared types / 通知 / recorder / package identity等11ファイルは基点から同一。ja/en既存訳変更0。`preservation-audit.json`。

### 初回の赤をどう直したか

`verify-first.log`に初回を保存。56ファイルが赤（collection失敗を含む）、実caseの失敗5。大半はgatewayからDesktop schemaをeager importしてkernelの定数初期化前に参照する循環だった。session.test単独でも再現し、Desktopの登録をadmission後へ遅延して解消。未使用ph-brain mappingも削除した。テスト・timeoutの緩和は0。

既存`codex-runtime-parity.test.ts`の「terminating a POSIX PTY session kills descendants in its process group」では初回だけprocessIdが残る期待差が出た。対象ファイルと修正後全体で再現せず、フレークとして記録。PTY実装・assert・timeoutは変更していない。負荷時のyield競合が疑われるが根因は確定していない。

修正対象等6ファイルは296 passed / 0 failed / 3 skipped。続く標準全体が上記の0 failed。collection減少を削除で処理せず、全ケースが戻ったことまで照合した。

### 証拠の保存と残件

ログ・ledger・監査: `outputs/venice-overnight-checks/`。有効な合成PNG / JSON / result.txtだけを同ディレクトリ`artifacts/{native,image-visual,composer,workspace}/`へ保存した。userData / profileや個人情報はアーカイブしない。古いmodel-menu画像は新候補の証拠にしない。

9のmacOS read-only観測は完了。10の実Venice画像受付・内容理解、11の実モデル画像経路とWindows/Linux実機は未完了。ローカルモデルスタブの応答を認識成功に数えない。次は送信枠・無料visionモデル・合成画像に限定した実測範囲を具体化してから進む。通常版・個人Chromeを操作せず、push / PR / 実Venice送信0。


### 正本へのローカル統合

基点d8867752・cleanの正本を確認して、bb3bdbbcまでfast-forward統合した。正本`/Users/atsu/chat-on-venice`でbuildとmacOS arm64 native backendの既存ビルドも成功（`root-build.log` / `root-desktop-helper-build.log`）。pushは行っていない。
有効な合成証拠はworktree外の`outputs/venice-overnight-checks/artifacts/`に保存し、native windowと画像添付のprovenanceも照合した。

開いている実Veniceページとインストール済み開発拡張への反映は未実施。次の実測前に**Venice開発版だけ**を再起動し、開発拡張と専用Veniceタブを再読み込みする。通常版CoSは止めない。
