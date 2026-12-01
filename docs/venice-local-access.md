# Webパネルが反応しないときは、アプリ側から許可を取り消す

Chat On Veniceのチャット画面下部で「ローカルの許可（n件）」を開き、対象のタスクの「ローカルアクセスを取り消す」を押す。
Webページ内のパネルとは独立した、Electronからの操作になる。通常版CoSを終了する必要はない。

## 対象を確かめて1件ずつ取り消す

- タイトル、run IDの先頭8文字、指示の冒頭、承認したツールの範囲を表示する。指示は最大240文字＋省略記号。
- 「許可フォルダー」を開くと承認済みrootを確認できる。画面を特定のウィンドウに限定しているrunでは、そのタイトルも表示する。
- read / find、書き込み、コマンド実行、画面の読み取りを区別する。表示はgrantで承認した範囲であり、アプリ全体の権限設定を上書きしない。
- タスクの回答が完了しても、許可が残っていれば一覧に残る。履歴の「完了」と許可の失効は別の状態。
- 取り消し中はそのボタンだけを無効にし、アプリから応答が戻るまで表示を残す。他のrunの許可やプロセスは取り消さない。

許可が確認済みの0件になれば、この欄は隠れる。最後の取り消し後のキーボードフォーカスは「Veniceを開く」へ戻る。
普段は折り畳み、既存の履歴と「Veniceを開く」の導線を優先する。長い一覧は欄内でスクロールする。

## 停止するもの・しないもの

取り消しは既存gatewayのrevokeを使う。対象runの新しいCore / Desktop呼出しを拒否し、そのrunが所有する実行中コマンドを終了する。
履歴・ツール結果の台帳・同じcallIdへの結果再取得の契約は変えない。アプリの再起動で許可を復活させることもない。

Venice側ですでに進んでいる回答生成を停止する操作ではない。適用済みのファイル編集を巻き戻す機能でもない。
従来のWebパネルのStopと、Coreの個別プロセスStopは引き続き使える。

## 失敗したとき

- 「ローカルの許可を取得できませんでした」なら、件数を断定せず、最後に確認できた行と「再試行」を表示する。初回取得失敗を0件とは表示しない。
- 「許可の取り消しを確認できませんでした」なら、「再試行」で失敗した同じrunだけを再要求する。
- 取り消し応答が成功した行は、その後の一覧取得が失敗しても許可中として復活させない。

## 所有境界

mainの`VeniceToolGateway.activeRuns()`が、発行済みかつactiveなgrantだけを複製して返す。保存済み履歴や`SessionSummary.veniceRuns`から権限を推測しない。
開始履歴の永続化が未完了／失敗のgrantは一覧に出さない。browser ID / document IDなどの接続情報もこのDTOには含めない。

`venice:activeRuns` / `venice:revokeRun`は、既存のnative main-frame検証を通るIPCだけに公開する。
revokeはUUIDだけを受け、呼出し側がrootや権限を渡すことはできない。`venice:runsChanged`で一覧を更新し、定期pollはしない。
旧providerではこの欄のAPIを呼ばない。新しいHTTP / MCP / ブラウザー向けの取り消しrouteは作らない。

既存の上限（gatewayのgrant 32件、結果台帳256件、予約512件）と再取得の契約は据え置く。
取り消しても台帳を消したり、上限枠を解放したりする機能ではない。

## 検証を再実行する

正本checkout、Node 22.23.5、checkoutごとの独立した`npm ci`、macOSで起動できる既存Electronが前提。
合成データと専用プロファイルを使い、実Veniceや個人用Chromeには送信しない。

```sh
cd /Users/atsu/chat-on-venice
volta run --node 22.23.5 node node_modules/vitest/vitest.mjs run \
  test/venice-run-access.test.ts test/venice-run-access-ui.test.ts
volta run --node 22.23.5 npm run verify:ui -- venice-workspace
```

前者は21件。実IPCに登録したhandlerで固定NodeプロセスA / Bを起動し、Aの取り消しでAだけが終了しBが生存することも検査する。
後者は本物のrendererを別Electronで描画し、backendだけを合成にする。英語／日本語・1280 / 800px・明色／暗色、
折り畳み、フォーカス維持、取り消し失敗→再試行→対象だけ消えること、最後の欄非表示を検査する。
「Veniceを開く」とエラーがviewport内に収まり、renderer例外がなく、PNG / JSONが存在することを確認してからPASSを出す。

画像の通常出力は`outputs/venice-workspace/`。今回の保存先と全体検証の結果はfindingsの`LOCAL-ACCESS-20261201-1`を参照する。
Windows / Linuxのnative・通知・パッケージ実機は、2026-12-01の利用者判断で機材待ちの別枠へ延期した。
