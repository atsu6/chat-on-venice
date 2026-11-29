# 実モデルで「読む・探す」を確認する

最初の試行は、専用フォルダーの2ファイルだけを使い、`core/read` → `core/find` → `done`を実際のVeniceモデルで完走させる。
ツールを指定した小さな接続試験であり、自由な課題の成功率とは分けて数える。

## 送信と許可の範囲

- 利用者は2026-11-26に、新しいテストチャット1件・Web UI経由・最大6送信を承認した。
- 2026-11-27に、初回URL確定の確認用に新規チャットをもう1件、read → doneを最大2送信で追加許可した。累計上限6送信は維持する。
- 送るのは合成ファイル2個、保存先パス、指示・ツール定義・結果。実データや既存チャットを使わない。
- 承認rootは試行ディレクトリの`root/`だけ。read / findを許可し、write / shellはOFFのまま。
- クレジットを消費しないと確認できるモデルだけを使う。`Auto`や「プライベート」表示だけで無料と判断しない。
- `maxSteps=3`。現行`venice-agent.js`の各`runTurn`は、JSON解析できない場合に1回だけ再送するため、最大6送信となる。
- 429、認証エラー、想定と違うselector / IPC / モデル応答では停止。private endpointへの再送、認証取得、追加の有料承認は行わない。
- 公開push・PR操作はこの承認に含まれない。
- 最新の明示承認は累計9送信まで・新規チャット1件・最大2送信。以下の累計6・8の記述は各試行時の上限であり、現在の上限を上書きしない。
- 2026-11-27、6送信消費後に提示した追加枠（新規チャット1件・read → done・最大2送信）に対し、利用者が継続と自動承認を指示した。
  再開はこの枠に限る。旧6送信の記録は変更せず、累計上限は8。新しい2送信枠にもJSON再試行を含む。
  合成guide.txt・保存先パス・ツール結果だけを既存Web UIで送り、無料確認・write / shell OFF・通常版維持・pushなしを継続する。

## 合成ファイルと判定

`outputs/venice-mvp/<試行>/root/`には`guide.txt`と`catalog.txt`だけを置く。
`guide.txt`にはランダムな検索語、`catalog.txt`にはその語を含む1行と、別の語を含む対照行を置く。
指示はguideの読取とcatalogの検索を求め、見つかった行の`receipt`値だけを最終summaryに求める。
検索語と正解は指示に書かず、正解記録`expected.json`もgrantのroot外に置く。

1. 準備時に、root内が2ファイル、検索のヒットが1件、行番号とreceiptが正解記録に一致することをローカルで確認する。
2. 通常版を動かしたまま、開発アプリを専用userData・8766固定で起動する。既に使用中なら二重起動しない。
3. 新しいVeniceテストチャットの拡張パネルで、指示を入力し最大ステップを3にする。
4. Electronの実承認UIでrootを選び、write / shell未選択を確認してrunを許可する。debug grantで代用しない。
5. 実ツールの記録でread・find各1回の成功、検索のpath・行番号・内容を確認する。最終summaryが正解と一致した時だけ成功に数える。
6. パネルのStopで許可を失効させる。モデル送信数・再送数・停止した段階・復旧可否を残す。

結果は実モデル試行数・成功数・失敗した段階を記録する。準備検査の成功や`/hello`の応答だけでは、実モデル成功に数えない。
実データを含み得る記録と画面はGit除外の`outputs/`に保存する。

## 2026-11-26の準備と初回の承認要求

- 試行: `outputs/venice-mvp/read-find-20261126-b4b361bd5f/`。合成2ファイルは計360 bytes。
  `instruction.txt`、`expected.json`、`fixture-check.json`を保存し、ローカル準備検査は成功。
- 利用者の拡張有効化後、検証タブを再読み込みすると操作パネルが表示された。既存会話ではなく新規チャットで準備した。
- 通常画面が取得したモデル一覧の応答を受動観測し、`GLM 5.3 Flash`（`z-ai-glm-5-3-flash`）の`usesCredits=false`、`active=true`を確認した。
  UIでもこのモデルを選択。APIへの直接再送・認証取得は行っていない。最小限の記録は`model-pricing.json`。
- 指示とmaxSteps=3を設定して実行したが、承認要求が`not_found`で失敗した。grant取得前なのでモデル送信もツール実行も始まっていない。
  この区間の通信観測は欠落・未取得ページなしで、inferenceへのPOSTは0件。画面と判定は`attempt-01.json`。
- 同時点の`/hello`は通常版8765がversion=2.1.55 / bridge=15 / paired=true、開発版8766も同じ版でpaired=false。
  現行の共通`discoverNow`は最初に見つかったポートを使い、8765を8766より先に探索する。
  通常版への誤接続が疑われるが、今回のVenice要求の送信先ポートを直接観測したわけではない。
- **実送信0回、実モデル試行0件。** 想定外のIPC応答という停止条件で保留し、再実行していない。
  次はCodexがVenice用の接続先選択を修正・検証する。通常版の終了や、debug grantによる迂回は行わない。


## 2026-11-27の再開結果

ソースは`c846a67d`。接続分離と通常hello互換の追加15テストを含め、全体12,999成功・0失敗・218skip、
539成功・0失敗・20skipファイル、CJS100成功を確認した。型・build・対象1,274件も成功済み。
通常版と開発版を起動して併存させ、開発版の専用helloが200・veniceGateway=1であることを確認した。

Chromeのパネルでは`venice_app_not_found`となり、実送信・ツール実行は0回。
現行GLMモデルの無料フラグは再確認済みだが、読み込み元フォルダーを確認するまでモデル送信へ進めない。
利用者が実際にChromeへ読み込んでいる拡張フォルダーを示し、`/Users/atsu/chat-on-venice/extension`と照合して再開する。
30秒の合成probeは終了済み。根拠と未確定事項はfindingsの同日節、最小限の記録は`attempt-02-20261127.json`。


## 2026-11-27: 接続成功と初回URL確定での誤失効

利用者が開発用拡張を再読み込みした後、同じ検証タブから専用データの開発版に実承認要求が届いた。
最初の承認待ちは時間切れとなったが送信はなく、次の要求でrootだけをネイティブ選択した。
write / shell OFFを確認して許可し、通常版は起動したまま維持した。

- 新規テストチャット1件への実送信は1回、HTTP 200。選択モデルは確認済みのGLM 5.3 Flash。
- モデルは指定どおりcore/readを返したが、`/chat/agent`から初回chat IDが付くURL変更でgrantが失効した。
  履歴保存エラーは、この失効後の報告拒否による停止。ディスク保存不良と断定しない。
- パネルのStopを押し、失効済み表示を確認。appのgrantはactive=false、session記録はstarted/stoppedのみ、tool台帳は未作成。
  実ツール実行0件、read / find完走は失敗1件。実測の成功数には含めない。
- 停止条件に従い追加送信なし。`attempt-03-20261127.json`に観測とcanonical記録の照合を保存した。
- 初回URL確定だけの維持を修正し、対象5ファイル433件・CJS105件・typecheck・buildが成功した。
  修正は未反映のChrome workerではまだ動かない。別chat・再読込・新documentで失効する追加検査も含む。

再開する場合も同じテストチャットを使う。元の承認の送信予算は残り5回であり、次の実行を新たに6回までとは扱わない。
現在のmaxSteps=3は最悪6送信なので、そのまま自動再試行しない。残予算内に制限できる形にしてから再開する。


### 残り5回に収める再開設定

最大送信数の任意指定を追加した。空欄は従来どおり、指定時はJSON再試行も計数する。
利用者が開発拡張を再読み込みしたら、同じテストチャットで「最大ステップ数=3」「最大送信数=5」を設定する。
旧agentが上限を黙って無視する場合は対応表明の確認で実行を拒否する。
今回のページ再読み込みでは新しい入力欄がまだ出なかったため、追加実送信はしていない。累計1/6のまま。
CJS110件、i18n・拡張パッケージ17件、typecheck・buildは成功。実画面と完走は反映後に確認する。


## 2026-11-27: 同じチャットでread / findが完走

利用者の拡張再読み込み後、「最大送信数」の入力欄を実画面で確認した。
同じテストチャットで最大ステップ数3・最大送信数5を設定し、無料フラグ確認済みのGLM 5.3 Flashを明示選択した。
Electronの実pickerでrootだけを選び、write / shell OFFのまま許可した。

- モデルはcore/read → core/find → doneの順で応答し、3送信すべてHTTP 200。JSON再試行なし。
- gateway台帳はread / find各1件・completed・成功。sessionのcanonical tool_callも各1件、host_admitted / outcome=ok。
- findの構造化結果はcatalogの2行目1件、path・行番号・行内容が実ファイルと一致し、truncated=false。
  完了summaryはroot外に事前保存したexpectedSummaryと完全一致した。
- パネルの3ステップ・検索結果・完了を確認し、その後Stopで失効済みへ遷移した。
  appの保存grantもactive=false。完了結果はcanonical履歴へ残り、Stopで完了を取り消していない。
- 累計4/6送信、新規チャットは1件のまま。全run試行2件中1件成功、修正後の再開は1件中1件成功。
  ツールを指定した接続試験であり、自由課題の一般的な成功率とは分けて扱う。

証拠は`outputs/venice-mvp/read-find-20261126-b4b361bd5f/attempt-04-observed.json`、`attempt-04-result.json`、
同ディレクトリruntimeのtool台帳・session記録。認証情報や実通信本文は文書へ転載していない。
`volta run --node 22.23.5 node outputs/venice-mvp/read-find-20261126-b4b361bd5f/verify-live-result.cjs`で、
2件の実行・正解・行内容・所有者・予算・失効を再照合できる。成功表示はすべてのassertと結果JSON保存の後に出す。

初回の空chatからIDが付く遷移はこの再開では通っていない。誤失効修正のその経路は合成回帰のみで、実機再確認は未実施。
write / exec / stdinへの実送信は今回の範囲外として残す。通常版・開発版は維持し、pushしない。


## 2026-11-27: 新規チャットの初回URL試験は不合格

追加許可を受け、新規テストチャットをもう1件だけ用意した。guide.txtのreadを1回行い、次のdoneで3行目の検索語だけを返す課題とした。
答え自体は指示に含めず、ファイル内の別の作業指示を実行しないことも明示した。最大ステップ数2・最大送信数2。
通常UIが取得した最新モデル一覧のHTTP 200で、GLM 5.3 FlashのusesCredits=false / active=trueを再確認して明示選択した。

- 実承認UI・ネイティブpickerで同じrootだけを選択し、write / shell OFFを維持した。
- `/chat/agent`からID付きURLへのhistoryApi遷移が同じURLで2回観測された。inference POSTは2件ともHTTP 200。
  DOMにはJSON再出力の要求も存在し、形式の再試行は1回だった。通信観測の欠落・未取得ページなし。
- モデルはcore/readを呼ばず、「このチャット環境にはcore/readツールがない」という趣旨のdoneを返した。
  パネルは最終履歴の保存エラーになった。appのcanonical記録はstarted → stoppedだけで、開始359ms後に停止していた。
  このrunのtool台帳は0件、completed記録もなく、受け入れは不合格。
- Stopを押して失効済み表示を確認し、保存grantもactive=falseだった。Stop後の追加送信0件。
  累計6/6送信・新規チャット2件に達したため、追加送信せず停止した。

証拠はGit除外の`attempt-05-observed.json`と`attempt-05-result.json`、当該runtimeのcanonical記録。
受け入れ照合はFAIL・終了コード1として記録し、先のread / find成功を新規チャットの成功へ流用していない。
実際のchrome.tabs changeInfoと稼働workerの版は未観測。URL/historyApiの観測だけでloading分岐または古いworkerと断定しない。
`47288b30`は合成回帰を通った修正候補だが、実機での解消は撤回する。まず失効直前のイベントとworker版を認証情報なしで照合する。
モデルのツール認識と外部実行プロトコルの説明も別に見直す。再送は予算追加の承認まで行わない。


## 送信しない初回URL診断

現時点の6/6送信を増やさず、拡張のworker版と実際のChromeイベントを確認する。
開発拡張を反映した後、既存テストタブだけで行う。「実行」は押さず、grantも作らない。

1. `https://venice.ai/chat/agent?cos_venice_diagnostics=1`を開く。空画面を開くだけで送信しない。
2. パネルのメッセージ欄でworkerRevisionが検証対象の版（現行ソースは`document-loading-3`）、agentProtocolRevision=`external-json-1`、recording=trueであることを確認する。版や表示がなければ未確認として止める。
3. サイドバーから既存のテストチャットを開く。実際の対象URLはGit除外の`attempt-05-observed.json`のendUrlにある。新しい会話は送信して作らない。
4. その同じテストURLに`?cos_venice_diagnostics=off`を付けて開く。
   workerRevision、直前16件までのstatus / changedPath / currentPath / pendingPath / decision、recording=falseを確認する。
5. 記録はoutputsへ保存し、通常のURLへ戻す。記録停止を確認できない場合は診断専用タブを閉じ、workerのtab removed処理でも消す。

同じタブのNetworkでinference POSTが増えていないことも確認する。通信記録が欠落した区間を完全観測とは記録しない。
初期段階の表示確認では診断メッセージがまだ空で、Chrome実観測は未完了だった。反映後の結果は次節を参照。
OFF用URLへ移動した後に自分の診断専用タブを閉じ、追加のモデル実行やgrantは行っていない。


### 2026-11-27: loading+URLの実イベントを確認

利用者が開発拡張を再読み込みした後、送信せずに上記手順を実施した。
パネルは`initial-chat-url-1` / recording=trueを返した。空画面から既存の合成テストチャットへサイドバーで遷移すると、
CDPはhistoryApiを、workerはloading+URL・currentPathとchangedPathが同じ・pendingPath=null・`revoke-loading`を記録した。
OFF時に5イベントとrecording=falseを回収し、専用タブを閉じた。grantは作らず、実行・送信操作も行っていない。
Networkは観測分のinference POSTが0件だったが、truncated=trueなので完全観測とはしない。累計6/6は変わらない。
記録はGit除外の`navigation-diagnostic-observed.json`。これは既存チャットへの遷移観測で、過去の失敗時のchangeInfoではない。

この観測を受け、現行候補`initial-chat-document-2`はChrome由来のdocument IDと実URLを照合してから、
loading+URLでも初回確定と同一URL通知だけを保持する。通常CoSに既にあるdocument指定の照合方式をVenice分岐へ適用した。
別chat・別document・pending navigation・証明の不一致は拒否し、Stopを待たせず、古い証明で新しい承認を取り消さない。
この候補の実モデル経由の受け入れは未完了。モデルの外部実行プロトコル認識も未解決で、再送には別途送信枠の承認が必要。


## 2026-11-27: 新規チャット試験の手順（追加2送信枠）

1. 開発拡張の反映後、診断付きの空agent画面でworker / agentの両版を確認する。未反映なら送信しない。
2. 無料モデルを通常画面の最新カタログで確認する。最大ステップ数2・最大送信数2に設定する。
3. 指示はguide.txtだけを1回readし、次のdoneで3行目「検索語:」の右側だけを返すものとする。答えは指示へ書かない。
4. 実承認UIで同じ合成rootを選び、write / shell OFFのまま許可する。
5. readの実台帳・canonical履歴・正解一致・初回URLの保持イベント・送信数を照合する。
   doneだけの拒否回答や、grantの接続成功だけを受け入れ成功へ数えない。
6. Stopで失効を確認し、診断OFFでイベントを回収して専用タブを閉じる。追加2送信に達したら、成否にかかわらず再送しない。

この試験の準備時点では未実施だった。反映後の実測結果は下の節を参照。

送信前の実Chrome確認ではworker=`initial-chat-url-1`、agent版は未表示だったため、手順1で停止した。
診断OFFを確認し、送信・grant要求なし。`attempt-06-preflight.json`へ保存し、開発拡張だけの手動再読み込み後に再開する。


### 追加枠の実測: 1送信で再失敗

両版（worker=`initial-chat-document-2`、agent=`external-json-1`）の反映と、最新カタログのGLM 5.3 FlashのusesCredits=false / active=trueを確認した。
実pickerで同じrootを選び、write / shell OFF・maxSteps=2・maxSends=2で実行した。

- モデルは1送信・HTTP 200で指定どおりcore/readのJSONを返した。JSON再試行は0。
- 実runのrecord 4は初回IDを保持したが、43ms後のrecord 6はURLなしloadingで失効した。
  canonicalはstarted → stoppedだけで開始549ms後に停止、tool台帳0・read未実行・完了なし。受け入れはFAIL。
- Stopで失効済み、保存grantもactive=falseを確認。診断OFFのrecording=falseを回収し、専用タブを閉じた。
  実行中の通信観測は欠落・未取得ページなし。Stop後の診断回収区間にはtruncated=trueがあり、そこは完全観測とはしない。
- 累計7/8送信・3チャット。追加枠は1回残るが、既に新規chat1件を使っているため新しい試験へ勝手に転用しない。
  証拠はGit除外の`attempt-06-observed.json`・`attempt-06-result.json`。不合格を合成テストの成功へ置き換えない。

修正候補`document-loading-3`はURLなし通知にも同一documentの実URL照合を使い、実離脱はpagehideでも失効する。
新document・別chat・pending navigation・証明不一致の拒否は維持する。候補の実Chrome反映と新規チャットでの完走は未確認。


## 2026-11-27: 累計9送信枠で新規チャットの受け入れ成功

利用者が「再読み込みした。累計9送信まで、新規チャット1件・最大2送信で続けて。pushはしないで」と明示承認した。
ソースは`a8715da4`。実パネルでworker=`document-loading-3`・agent=`external-json-1`の反映を確認した。
最新のモデル一覧・選択肢のHTTP 200応答でGLM 5.3 Flashのactive=true / usesCredits=falseを再確認して選択した。
実承認UIとpickerで同じ合成rootだけを選び、write / shell OFF・maxSteps=2・maxSends=2を維持した。

- 空agent画面から新規ID付きURLへ進み、モデルがcore/read → doneを2送信で完走。両POSTはHTTP 200、JSON再試行0。
- 実台帳はreadが1件・completed・成功。canonical tool_callも1件・host_admitted / outcome=okでcallIdと所有documentが一致した。
  読取のpath・全文を原本と照合し、summaryが事前記録の検索語およびguide.txtの3行目と完全一致した。
- 診断record 4の`retain-initial-chat-id`、record 6のURLなしloadingの`retain-proven-document`を回収した。
  このrunは初回URLと続くstatus-only通知の両方を通過している。canonical開始からcompletedまでは4,784ms。
- パネルの完了と2ステップはAXで確認し、Stop後の失効済み・保存grantのactive=false・completed履歴の保持も確認した。
  診断OFFのrecording=falseを回収して専用タブを閉じた。通常版・開発版は起動を維持した。
- 実行から診断回収までのNetworkはtruncated=false / hasMore=false。Stop後の追加モデルPOSTは0。
  送信前のページ初期表示区間にはtruncated=trueがあったが、モデル選択後に観測区間を新たに開始しており、実行区間とは分けて記録した。
- 今回の新規チャットは1件、累計は4チャット・9/9送信。read/find課題は2試行中1完走、初回URL read/done課題は3試行中今回1完走・以前2停止。
  今回の成功で過去の失敗記録は書き換えない。write / shell・枠外送信・pushは実施していない。

証拠はGit除外の`attempt-07-authorization.json`・`attempt-07-observed.json`・`attempt-07-result.json`とruntimeの実台帳・session記録。
`volta run --node 22.23.5 node outputs/venice-mvp/read-find-20261126-b4b361bd5f/verify-initial-chat-result.cjs`で送信せず再照合できる。
検証器は全assertの後に結果JSONを保存し、最後にPASSを出す。今回の結果はaccepted=true・終了コード0。
補助のcrop画像は無描画だったため画像の外観証拠には採用せず、機能受け入れは実台帳・canonical記録・AX表示で判定した。


## 2026-11-27: 合成rootのwrite / exec追加実測

対象は`outputs/venice-mvp/write-exec-20261127-147df9e76f/root`。初期ファイルはchallenge.txtだけ。
製品ソースは`fef9da57`。実パネルのworker=`document-loading-3` / agent=`external-json-1`と、最新カタログの無料GLM 5.3 Flashを確認した。
writeだけ / shellだけの2runを各最大2ステップ・2送信、合計最大4送信とし、新規chatは1件だけ使う。

### write-only: 受け入れ成功

1. 実承認UI・ネイティブpickerでこのrootだけを選び、write ON / shell OFFで許可した。
2. 指定patchでpatch-result.txtを1回だけ作成。パネルで適用前diffを表示し、次のdoneのsummaryはPATCH_APPLIED。
3. モデル2送信はいずれもHTTP 200、再試行0。実runのNetworkは欠落・未取得ページなし。
4. 実台帳・canonicalはapply_patch1件・host_admitted / outcome=ok。patchと所有者を照合した。
   実ファイルは`patched=ok\n`と完全一致し、challenge.txtも変更なし。履歴started → completed、4,810ms。
5. Stopで失効済み・保存grantのactive=falseを確認。従来9回から累計11回、今回2/4回。

証拠は同ディレクトリのauthorization.json、preflight.json、write-observed.json、write-store-evidence.json、write-result.json。
送信なしの再照合は、checkout直下で次を実行する（元のdev runtimeが存在することが前提）。

```sh
volta run --node 22.23.5 node outputs/venice-mvp/write-exec-20261127-147df9e76f/verify-write.cjs
```

全assert・結果保存の後にPASS、accepted=true・終了コード0。

### shell-only: 機能受け入れ成功、HTTP記録は不足

shell権限の範囲を説明した確認への継続指示を受け、同じchatで実承認UI・pickerから同じrootを許可した。write OFF / shell ON。
固定Node22コマンド1回がpatch-result.txtを検査し、challenge.txtの値をstdoutのJSONへ、別markerをstderrへ出した。
通信・追加書き込みはない。モデルの指示にchallengeの答えを含めず、doneとの一致を実store・ファイルで確認した。

- exec台帳・canonicalは各1件、引数完全一致・host_admitted / outcome=ok。exitCode=0 / running=false。
- stdout / stderrは原本期待値と完全一致し、パネルでも分離表示。ファイル2個とも変更なし。
- 履歴started → completed、4,828ms。完了後Stopで失効済み・grantのactive=false。
- execのモデル応答2件とmaxSends=2の完走を照合。今回4/4回、過去分を含め累計論理送信13回・chat累計5件。
- 継続ターンでNetwork.enableを再発行せず、execのCDPイベントは空。POST ID / statusは未採取で、上の2回は独立したHTTP件数ではない。
  終了処理の観測もtruncated=trueで、Stop後のPOST総数は断定しない。この不足を隠すための再送はしない。
- 診断OFFのrecording=falseを確認し、専用タブを閉じた。通常版・開発版は維持、pushなし。

証拠は同ディレクトリのexec-observed.json / exec-store-evidence.json / exec-result.json。
次のコマンドは送信・ツール再実行なしで実storeとファイルを照合する。

```sh
volta run --node 22.23.5 node outputs/venice-mvp/write-exec-20261127-147df9e76f/verify-exec.cjs
```

全assert・結果保存の後に機能PASS。functionalAccepted=true / httpCaptureComplete=false、終了コード0。
次の実測では、継続ターンごとにNetwork.enable / Page.enableを行い、既知の通常ページ応答を観測してから実行区間のcursorを切る。


## 2026-11-27: stdin / 空poll / 実行中Stop（4送信を明示承認）

専用rootは`outputs/venice-mvp/stdin-stop-20261127-1087db218b/root`。
利用者が今回だけ最大4送信とこのrunのshell実行を明示承認した。write OFF / shell ON、新規chat1件、maxSteps=4 / maxSends=4。

1. 専用workerとchallenge.txtだけを準備し、指示にreceiptを入れない。workerは通信・書き込みなし、5分の安全終了付き。
2. 継続ターンでもNetwork.enable / Page.enableを再実行。通常ページの既知のHTTP応答を確認し、無料GLM 5.3 Flashを照合した後、新しいcursorを切る。
3. 実承認UI・ネイティブpickerで専用rootだけを許可する。debug grantで代用しない。
4. exec(stdin_open=true) → 非空write_stdin → 空write_stdin → doneを実モデルへ依頼する。
   processIdをそのまま引き継ぎ、1行入力は1回だけ。入力時にないreceiptが空pollで届くことを確認する。
5. done後もrunning=trueのworkerについて、stdoutが示すOS PIDと実スクリプトをpsで確認する。managerのprocessIdをOS PIDとして扱わない。
6. パネルのStopで失効を確認し、OS PIDの消滅とgrantのactive=falseを照合する。生存確認から終了確認までが安全終了時刻より前であることも確認する。
7. HTTPを途中とStop後に回収し、cursorの連続性・欠落の有無・POST数・status・SSE終端を確認する。診断OFFで専用タブを閉じる。

### 結果: 機能とHTTPは成功、最終回答形式は不合格

- 実台帳・canonicalはexec1件 / 入力1件 / 空poll1件。引数一致・同じ所有者・host_admitted / outcome=ok。
- ACKのinputCount=1と入力行が一致。入力時にないreceiptを空pollで取得し、stdout / stderrも分離表示された。ファイル2個は変更なし。
- 全ツール応答はrunning=true / exitCode=null。done後の実OS生存を確認してからStopし、対象PID消滅・grant失効を確認した。
- HTTP4件は全200・response.completed、実行〜Stop後の5観測区間に欠落なし。終了処理への移動前までの追加モデルPOST0。
  初期ページ読込の欠落は別区間であり、実行区間のログに混ぜない。ログは認証情報を含まないmetadataだけを保存した。
- doneのsummaryは値だけではなく説明文になった。正解を含んでいても完全一致条件は不合格とし、試行全体をPASSにしない。
  開始からdoneまで9,307ms、今回4/4送信。過去分を含め累計17回（前回固定execの2回はHTTPではなく論理数）。通常版を維持、pushなし。

証拠は同ディレクトリのauthorization.json、http-log.json、observed.json、store-evidence.json、process-before-stop.json、process-after-stop.json、result.json。
checkout直下から、送信・プロセス実行なしで再照合できる。元のdev runtimeと合成rootが存在することが前提。

```sh
volta run --node 22.23.5 node outputs/venice-mvp/stdin-stop-20261127-1087db218b/verify-result.cjs
```

この試行の正しい結果は**非0終了**とaccepted=false / mechanicsAccepted=true / httpCaptureComplete=true / summaryExact=false。
検証器は全照合と結果保存の後に判定を出す。最終回答の完全一致条件を緩めたり、4送信を超えて再試行したりしない。


## 2026-11-27: 削除前の文字作業通し基準（5送信を明示承認）

対象は`outputs/venice-mvp/workflow-20261127-870176bd5a/root`、基準ソースは`0e1cd976`。
新規chat1件・maxSteps=5 / maxSends=5、実承認UI・pickerから専用rootだけのwrite / shellを許可した。

- guide.txtをreadし、そこだけに置いた検索語でcatalog.txtをfindする。1ヒット・2行目のvalueを使ってresult.txtをpatchする。
- 固定Nodeコマンドでguide / catalog / resultの整合性を検査する。指示に検索語も正解も書かず、doneのsummaryは検査stdoutのreceipt値だけを求める。
- 結果は4ツール各1件・順序どおり・host_admitted / outcome=ok。result.txtだけが変わり、他2ファイルは原本一致。
  execはexitCode=0 / running=false、stdout / stderr完全一致、summaryも値だけで完全一致。履歴に4ツールとcompletedが保存された。
- 開始からdoneまで9,693ms。5HTTP全200・SSE完了、実行〜Stop後の4観測区間に欠落なし。JSON再試行0、終了処理移動前までの追加モデルPOST0。
- Stopで失効済み・保存grantのactive=false・完了履歴保持を確認し、診断OFF・専用タブ閉鎖。通常版を維持、pushなし。

証拠は同ディレクトリのexpected / authorization / preflight / observed / store-evidence / http-log / resultの各JSON。
送信なしの再照合はcheckout直下で実行する。元のdev runtimeと合成rootの保持が前提。

```sh
volta run --node 22.23.5 node outputs/venice-mvp/workflow-20261127-870176bd5a/verify-workflow.cjs
```

全照合・結果保存後にPASS。accepted=true・終了コード0。通し課題は1試行中1成功で、成功率の反復測定や通信断の検証とは区別する。
この結果を削除前の基準にし、通信断の別確認後に専用処理を単位ごとに整理する。先行stdin試験の最終回答形式FAILは書き換えない。


## 2026-11-27: 推論HTTPの故障注入と手動復旧（同じchat・UI送信1回）

ユーザー承認は同じ合成chat・UI送信最大1回・readのみ・write / shell OFF・専用タブだけの通信断と復元。
同じ合成rootを実承認UIで許可し、maxSteps=1 / maxSends=1、ツールを使わずdoneを返す合成指示で試験した。

1. Network / Page観測を有効にし、通常ページのHTTP 200と無料モデルを確認する。
2. 専用タブの推論HTTPだけをNetwork.setBlockedURLsで遮断する。OS全体や通常CoSの通信を切らない。
3. UI送信は1回だけ。inference POST試行1件のloadingFailed / blockedReason=inspectorを観測した。HTTP応答・ツール実行・ファイル変更は0。
4. Venice画面のエラーと、パネルのエラー・failed履歴を確認した。ただしパネルの失敗表示まで90,626msかかり、read許可はStopまでactive=trueだった。
5. Stopで失効済み・grantのactive=falseを確認。failed履歴と、先行した成功runの履歴を保持した。
6. 遮断リストを空に戻し、同じchatを診断OFFで読み直す。モデル一覧等のHTTP 200、recording=false、通常版・開発版の稼働を確認して専用タブを閉じた。

故障区間4観測窓は欠落なし。復元ページの初期読込は欠落ありとして別記し、追加モデルPOST総数0とは断定しない。
モデル再送で復元を試さず、1回の上限を維持した。端末全体のオフライン、Electron接続断、復元後のモデル往復はこの試験には含まない。

証拠は`outputs/venice-mvp/connection-loss-20261127-d1dc9bc755/`のexpected / authorization / preflight / observed / failure-store-observed / store-evidence / http-log / health-after / resultの各JSON。
送信なしの再照合はcheckout直下で実行する。元のdev runtimeと合成rootを保持していることが前提。

```sh
volta run --node 22.23.5 node outputs/venice-mvp/connection-loss-20261127-d1dc9bc755/verify-connection-loss.cjs
```

結果はaccepted=true・終了コード0。合格範囲は故障の観測・副作用なし・手動失効・設定と通常ページHTTPの復元。
次は90秒を待つ既存の失敗伝播を直してから専用化へ進む。

## 2026-11-27: 通信失敗の早期表示と自動失効（実送信なし）

先の90,626ms待ちに対し、reconの失敗情報を既存senderへ渡す修正を加えた。
通信エラーの表示を履歴保存ACKより先に行い、失敗履歴保存後に所有runの許可を失効させる。
失効ACKなしを成功扱いにせず、Stopの再試行を残す。正常done後の生存execは維持する。

### 再実行

作業ディレクトリは`/Users/atsu/chat-on-venice`。Node 22.23.5、プロジェクトのnode_modulesと、
Nodeから解決できる既存Playwright、`/Applications/Google Chrome.app`が前提。通常アプリ・開発アプリの停止や再起動は不要。

```sh
volta run --node 22.23.5 npm run test:venice
volta run --node 22.23.5 node test/venice-network.visual.cjs
```

harnessの正は`test/venice-network.visual.cjs`。独立したheadless Chromeを使い、service workerを無効にする。
全リクエストはローカル応答／abortのみ。製品のrecon / SSE / UI sender / agentとISOLATEDパネル、合成workerを連結する。
実Veniceへの送信、認証profile、通常版・開発版への接続、実コマンド実行はない。

- ja: PC幅1280・ライト、en: 幅390・ダーク。1件の合成fetch拒否で早期エラーを表示する。
- 履歴ACK前は新規実行不可・Stop可、失敗履歴のACK後に失効要求、失効ACK後は実行可・Stop不可。
- 各言語のbefore / after PNGとresult.jsonを実行ごとの`outputs/venice-network-failure/<実行時刻>/`へ保存する。
  PNGの非0サイズ・前後が非同一・結果JSONの存在を検査してからPASSを出す。1件でも不足すれば非0終了。

これは合成の連結／描画検証。実ページでの早期表示・保存grantのactive=false・実HTTPの再照合は未実施。
次の実測は開発用拡張と専用Veniceタブの再読み込み後に行う。先のUI送信1回枠は消費済みなので、追加1回の承認を得るまでは送信しない。
再実測も同じ合成chat・root、readのみ・write / shell OFF、専用タブの推論HTTPだけを遮断し、最後に設定を復元する。
大規模削除・Desktop追加へ進む前の確認として扱い、合成結果だけで実機受け入れ完了にしない。


## 2026-11-29: 同じ合成chatで通信失敗の修正版を再確認（1送信）

基準HEADは`e3469c09`。読込済み4スクリプトの新しい失敗処理を確認してから、同じchat・root、maxSteps=1 / maxSends=1で実行した。
実承認UI・pickerでreadだけを許可し、write / shellはOFF。専用タブの推論HTTPだけを遮断した。

- UI送信1回・推論POST試行1件がloadingFailed / blockedReason=inspector、HTTP応答なし。ツール実行・合成3ファイルの変更は0。
- canonicalはstarted → failed、開始から失敗記録まで961ms。パネルの自動失効文言とStop無効を目視した。
  ページ離脱前に保存したgrantはactive=false。手動Stopは使っていない。961msは履歴の時刻差で、厳密なDOM描画時刻ではない。
- 先の通し成功履歴と今回のfailed理由を保持。故障区間は連続4区間で欠落なし。
- 遮断リストを空へ戻したACK後、通常ページの7応答がHTTP 200。診断OFF・専用タブ閉鎖済み。
  復元ページ読込は欠落ありで、追加POST総数0とは断定しない。復元後のモデル送信はしていない。
- 通常版への停止・再起動操作は0。通常版はPID変更を観測したため、連続稼働とは分ける。終了時は2.1.56 / 8765、開発版は2.1.55 / 8766が応答した。

証拠は`outputs/venice-mvp/connection-loss-recheck-20261129-fc7018b087/`のexpected / authorization / preflight / observed /
failure-store-observed / http-log / health-after / resultの各JSON。元のruntimeと合成rootを保持し、checkout直下で送信なしに再照合できる。

```sh
volta run --node 22.23.5 node outputs/venice-mvp/connection-loss-recheck-20261129-fc7018b087/verify-recheck.cjs
```

全assertと結果保存の後にPASS、accepted=true・終了コード0。今回1/1回で累計UI送信試行24回。最後の2回はローカル遮断であり成功応答には数えない。
この範囲の失敗伝播と自動失効は実Chrome確認済みとし、次はChatGPT専用部分の整理へ進む。追加のモデル送信枠は残っていない。
