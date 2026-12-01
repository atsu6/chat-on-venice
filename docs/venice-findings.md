# Venice findings

## 2026-11-23 — ADR と手動 fetch 偵察の準備

### 分かったこと

- 作業場所は `/Users/atsu/chat-on-venice`。
  `venice-transport` から `codex/venice-web-recon` を作成した。commit / push は行っていない。
- ADR、作業範囲の `AGENTS.md`、5つのアダプタ境界、手動手順を作成した。
  既存の `AGENTS.md` は `docs/chat-on-steroids-agent-map.md` にそのまま保存した。
- manifest の `host_permissions` に `https://venice.ai/*` を追加した。
  元から `https://*/*` の許可もあるため、今回の追加は対象ホストの明記になる。
  Venice 限定の MAIN スクリプト登録を追加し、ChatGPT 用の3つの登録内容は変更していない。
- `usage.js` は Venice ホストの場合だけ `venice-recon.js` の記録器を設置して戻る。
  ChatGPT の既存トレース・パーサ本体、`content.js`、`chatgpt-dom.js`、`fiber.js`、`src/` は変更していない。
- `app-palette.js` はこのチェックアウトの追跡ファイル・作業ツリーには存在しなかった。
  既存 `usage.js` の manifest MAIN / document_start 注入方式を使用した。
- 手動の `start()` から `save()` / `stop()` まで、ページが元々行う fetch だけを観測する。
  宛先エンドポイントは未設定。Venice ドメインの書き込みと実測の SSE GET が記録候補になる。
  元の fetch は1回だけ呼び、その Promise をそのまま返す。再送・自動送信・意味パースはない。
- Authorization / 観測できた Cookie の値などを伏字化してからブラウザダウンロードする。
  保存ダイアログで `fixtures/` を選ぶ。ブラウザから絶対パスへの自動書き込みは行わない。
  実測 `venice-capture-*.json` は `fixtures/.gitignore` で Git 除外にした。
- ページ fetch ではブラウザ自動付与の Cookie と Set-Cookie は読めない。
  それらの値は取得・保存せず、不可視であることを出力へ記録する。
- 構文検査と `node --test docs/venice-recon.test.cjs` の10件が成功した。
  合成データで opt-in、元の Promise / 本文の保持、認証値の伏字、Request 複製、
  日本語UTF-8の分割、SSEの生フレーミング、対象外ホスト、取得上限、途中停止、
  セッション切替後の遅延応答、送信・再送が増えないことを確認した。
- 公式の [Pricing](https://venice.ai/pricing) と [ToS §12(d)](https://venice.ai/legal/tos) を確認した。
  Pro の100クレジットは $1相当で、プレミアムテキストモデルには別途クレジットが必要。
  Web UI 自動化の禁止は、1〜2秒の待機や1チャットへの制限では解除されない。ADR に確認注記を付けた。

### 不明なこと

- 送信先エンドポイントとメソッド: （空欄・不明）
- 履歴がサーバ保持かクライアント送信か: （空欄・不明）
- モデルIDの決定箇所: （空欄・不明）
- 認証が Cookie かヘッダか: （空欄・不明）
- SSE のチャンク形式: （空欄・不明）
- Venice の実通信・Chrome 上の拡張注入・ダウンロード完了はまだ検証していない。
  実測 fixture はまだない。XHR / WebSocket / EventSource を使うかどうかも不明。
- 既存 Vitest 群は `node_modules` がないため未実行。依存は追加・インストールしていない。
  `test/extension.test.ts` の既存テストは MAIN 登録の**全ホスト合計を2件**と固定している。
  今回は ChatGPT 2件を保ったまま Venice 1件を加え、全体が3件になるため、この既存アサーションとは不一致。
  `test/` は指定された編集範囲外なので変更していない。新しい合成テストでは ChatGPT 用登録の完全一致を確認した。

### 次に確認したいこと

1. 人間が `docs/venice-recon.md` の手順どおり操作し、2ターン分の実測 JSON を `fixtures/` へ保存する。
2. 人間が伏字と個人情報を確認し、モデル表示名・該当レコード番号とともに結果をこの文書へ追記する。
3. その記録を受け取った次のタスクで、5つの未確認項目を根拠付きで埋める。
   記録に送信がなければ、まず実際の transport / host を確認する。
4. 既存テストを実行する段階では、編集範囲の許可を得て MAIN 登録の固定アサーションを
   ChatGPT / Venice のホスト別境界を確認する形に更新する。

ここで停止する。アダプタ実装、実アカウントへの送信、API 呼び出しは行わない。

## 2026-11-23 — upstream 2.1.54 への同期

### 分かったこと

- `git fetch upstream` で確認した `upstream/main` は `f4c63cdd`、バージョンは 2.1.54。
  ローカル `main` を fast-forward し、`codex/venice-web-recon` をその上へ rebase した。
  同期前のブランチは `codex/venice-web-recon-before-upstream-2.1.54` に残した。
  依頼末尾の「push はしない」を優先し、手順3の `git push origin main` は実行していない。
- 衝突したのは `AGENTS.md` と `extension/usage.js`。
  `AGENTS.md` は upstream 全文を復元し、末尾に Venice 用の節だけを追加した。
  `usage.js` は upstream 全文に Venice ホスト分岐だけを再適用した。
  manifest も upstream を基準に Venice の host_permissions / content_scripts だけを再適用した。
- upstream の manifest は 2.1.35 → 2.1.54 へ更新され、ChatGPT 用の ISOLATED 登録へ
  `app-palette.js` が加わった。これは拡張UIの配色を CSS に反映する55行のスクリプト。
  ページ JS の注入ヘルパーではなく、MAIN へ移す必要はない。
- upstream の `usage.js` では observer version が 7 → 8 になった。
  会話ストリーム・他の backend SSE・WebSocket に現れるIDの位置を追う bounded 診断が追加された。
  診断はIDとフィールドの経路だけを通知し、呼び出し帰属の根拠とは分けている。
  同時読み取りが2本ある場合は古いものを解放し、新しい会話ストリームを観測するようになった。
- 利用制限の `wham/usage` は ChatGPT の共有枠ではなく Codex の枠として扱うようになった。
  システムヒントからの識別は Core に加えて Plugins も対象となり、完全な一覧を優先して
  不完全な後着一覧で既知の識別を消さないようになった。これらはすべて upstream のまま保持した。
- `docs/venice-recon.md` は拡張一覧のバージョン2.1.54確認と、現在の `app-palette.js` の構成を反映した。
  合成テストの ChatGPT 用登録の期待値にも `app-palette.js` を追加した。
  `venice-recon.js`、ADR、アダプタ境界、保存済みの旧設計資料、fixtures の管理ルールは維持した。
- 指定の `node --check extension/venice-recon.js`、`node --check extension/usage.js` が成功し、
  `node --test docs/venice-recon.test.cjs` は10件すべて成功した。

### 不明なこと

- 実際の Venice 送信、拡張の実ブラウザ注入、実測 JSON の保存はこの同期タスクでは実行していない。
  エンドポイント・履歴送信・モデルID・認証方式・SSE形式の5項目は引き続き空欄・不明。
- 依存未導入のため既存 Vitest 群は未実行。
  upstream の `test/extension.test.ts:118–119` は引き続き MAIN 登録を全ホスト合計2件に固定しており、
  Venice を加えた3件とは不一致。指定範囲外のテストは変更していない。

### 次に確認したいこと

1. 更新済みの `docs/venice-recon.md` に沿って、人間が拡張を再読み込みし、手動通信を記録する。
2. 実測結果を受け取った次のタスクで、5つの不明点を確認する。
   既存 Vitest 群を扱う場合は、先に編集範囲を確認して MAIN 登録のホスト別アサーションへ更新する。

同期と指定チェックで停止する。開発の追加、push、実アカウントへの送信は行わない。

## 2026-11-23 — 既存 MAIN 登録テストのホスト別更新

### 分かったこと

- 該当箇所は `test/extension.test.ts` の `extension release metadata` 内。
  テスト名を `scopes the two ChatGPT MAIN readers and one Venice MAIN trace to their own hosts` に変更した。
- MAIN 登録を全体3件とし、ChatGPT 用2件と Venice 用1件を個別に検査する。
  ChatGPT は `fiber.js` と `usage.js` がそれぞれ `chatgpt.com` / `chat.openai.com` のみ、
  Venice は `venice-recon.js` → `usage.js` が `venice.ai` のみで、各登録の `world: MAIN` も完全一致で確認する。
  その他の登録が ISOLATED のままで、これらの MAIN 用スクリプトを含まないことも確認する。
- lockfile の既存依存を `npm ci --ignore-scripts --no-audit --no-fund --offline` で導入した。
  package.json / package-lock.json は変更せず、依存追加・ライフサイクルスクリプト実行は行っていない。
- `npm test -- test/extension.test.ts` で該当ファイルだけ実行し、1ファイル・393件すべて成功した。
  以前記録した「MAIN 登録を2件に固定する不一致」はこの変更で解消した。
  アプリ・拡張の実装や manifest は変更していない。commit / push は行っていない。

### 不明なこと

- 他のテストファイルは今回実行していない。依存導入時に Node 24.8.0 と一部の jsdom 関連依存の
  engine 条件との差が警告されたが、今回の対象ファイルは実行・成功した。
- 実ブラウザ注入・Venice 実通信の検証は引き続き未実施。

### 次に確認したいこと

- `docs/venice-recon.md` に沿った人間の手動記録を受け取り、未確認の通信仕様を確認する。

## 2026-11-23 — Chrome 上の一貫偵察を送信前に中断

### 分かったこと

- 既存の `https://venice.ai/chat/agent` タブの Console（top 文脈）で status を実行した。
  最後に確認できた結果は `installed: true, recording: true, requests: 6, readingBodies: 0, limitReached: false`。
  前回開始した記録が残っていた。この6件は今回指定された2つのテスト文の送信記録ではない。
- 表示中のチャット入力欄は `TEXTAREA`、aria-label は `チャットメッセージ入力` と確認できた。
  今回は入力欄へのテスト文挿入・送信ボタンクリックを行っていない。
- 現行の `window.__cosVeniceRecon` の公開APIは `install / start / stop / save / status` のみ。
  `status()` は件数などを返すが、内部クロージャの `session.records` や最後の
  `response.body.complete` は公開していない。このため依頼の手順4の完了条件を参照できず、
  指示に従って送信前に中断した。`readingBodies: 0` だけで完了したとは扱わない。
- タブの再読み込みはしていない。既存記録を置き換える新しい `start()` も実行していない。
  記録を消さず停止するため `stop()` の実行を試みたが、Chrome 操作がタイムアウトし、
  接続の再取得もタイムアウトした。停止操作が成立したかは未確認で、上記statusは停止試行前の値。
- `save()` は実行していない。今回の保存ファイルはなく、JSON の取得・移動・伏字検査も未実施。
  commit / push はしていない。

### 知りたい項目5つ（今回の実測結果）

| 項目 | 結果 | 根拠ファイル名・number |
| --- | --- | --- |
| 送信先エンドポイントとメソッド | 不明。指定テスト文は送信していない | なし（未保存） |
| 履歴がサーバ保持かクライアント送信か | 不明 | なし（未保存） |
| モデルIDの決定箇所 | 不明。画面の表示名だけではIDの根拠にしない | なし（未保存） |
| 認証が Cookie かヘッダか | 不明。認証値の伏字も未検証 | なし（未保存） |
| SSE のチャンク形式 | 不明 | なし（未保存） |

### 不明なこと

- 今回の送信 transport は不明（送信していない）。既存6件の URL・method 一覧は未取得。
- 記録器の現在の recording 状態と、既存記録の内容は操作接続のタイムアウト後は再確認できていない。
- Authorization / Cookie の生値が保存ファイルに残るかどうかは未検証。

### 次に確認したいこと

- Codex 側で Chrome 操作接続を復旧して既存記録の状態と保存を確認する。タブを再読み込みしない。
- 再試行前に記録器の公開APIへ、本文や秘密を公開せず最後の record の番号・完了状態を読める
  最小の観測口を追加する。今回の指示は詰まった時点で停止するため、このコード変更は行っていない。

## 2026-11-23 — progress 観測口と2ターンの実測完了

### 分かったこと

- `venice-recon.js` に `progress()` を追加した。返すのは
  `{ recording, requests, lastNumber, lastBodyComplete, lastStatus }` の5つだけで、本文・URL・ヘッダ・秘密は返さない。
  record がなければ番号0・未完了false、レスポンス未観測ならステータスは `null`。
  構文検査と合成テスト12件が成功した。
- Chrome の既存タブへのブラウザ接続は今回の初回で取得できた。タブは再読み込みしていない。
  以前の記録は8件で記録中だったため `stop()` を実行し、`recording: false` を確認した。
  その後、停止済みの旧記録器を残して、タブ内の公開APIを progress 付きの記録器へ切り替えた。
  旧フックは停止状態で通過するだけになり、新しい記録器だけを `start()` した。
- `aria-label="チャットメッセージ入力"` の TEXTAREA に native value setter と bubbling input を使い、
  Enter の keydown / keypress / keyup で指定文を送信した。送信ボタンへのフォールバックは不要だった。
  1回目・2回目の質問と、それぞれへの「青い伞」という回答を実画面で確認した。
- 完了条件は500ms間隔・90秒上限のポーリング処理で評価した。確認を始めた時点では既に条件を満たしていた。
  1回目は `lastNumber: 2`、2回目は送信前の2を超えた `lastNumber: 4` を確認し、
  いずれも `lastBodyComplete: true`、`readingBodies: 0`、`lastStatus: 200` だった。
  1回目の完了確認後、2回目の送信まで1.5秒待った。
- 保存前の status は `installed: true, recording: true, requests: 4, readingBodies: 0, limitReached: false`。
  progress は `recording: true, requests: 4, lastNumber: 4, lastBodyComplete: true, lastStatus: 200`。
  `save()` 後は両方の `recording` が `false` になり、他の値は同じ。
- 保存ダイアログは出ず Downloads への保存が完了したため、次のファイルを `fixtures/` へ移動した。
  `fixtures/venice-capture-2026-11-23T13-15-07-891Z.json`（28,305 bytes）。
  4件すべて HTTP 200、response body は `complete: true`、取得制限・networkError はなかった。
  実測ファイルは既存ルールで Git 除外のままとし、ローカル証拠として保持する。

### 知りたい項目5つ（実測）

以下の number はすべて `venice-capture-2026-11-23T13-15-07-891Z.json` 内の値。

| 項目 | 分かったこと | 根拠 number |
| --- | --- | --- |
| 送信先エンドポイントとメソッド | `POST https://outerface.venice.ai/api/inference/chat/agents/venice`。クエリは `agentModelId=deepseek-v4-1-flash&allowPaidImages=true&paidImagesMode=allow` | 2, 3 |
| 履歴がサーバ保持かクライアント送信か | 少なくともクライアントが履歴を再送している。1回目の `input.messages` は1件、2回目は4件で、前の user、reasoning item、assistant「青い伞」、新しい user を含む。サーバ側に保持されるかは不明 | 2, 3 |
| モデルIDの決定箇所 | 送信時の指定箇所はURLの `agentModelId`。値は `deepseek-v4-1-flash`。画面の選択表示は `DeepSeek V4.1 Flash (1017)`。内部でこの値を決める関数や対応表は未調査 | 2, 3、同時の実画面 |
| 認証が Cookie かヘッダか | 不明。`credentials: include` は観測したが、チャット通信の記録された request headers は空。ブラウザ自動付与 Cookie は不可視で、Authorization 不使用とも断定できない。別途 token 発行通信は観測した | 1–4 |
| SSE のチャンク形式 | LFの空行区切り。`event: response.*` と `data: {JSON}`。JSONは `sequence_number` とイベント別フィールドを持つ。`: keepalive` コメントあり。`response.completed` の後に `data: [DONE]` で終わる | 2, 3 |

SSE の詳細: `response.created` → `response.in_progress` → `response.output_item.added` /
`response.content_part.added` → `response.output_text.delta` → 各 `*.done` → `response.completed` → `[DONE]`。
delta のキーは `sequence_number / response_id / item_id / output_index / content_index / delta`。
`output_index: 0` の item は `reasoning`、`output_index: 1` は `message`（role: assistant）で、
どちらも `output_text.delta` を使う。将来のアダプタは delta を全連結せず、item の種類を区別する必要がある。
記録内の response headers は空のため、Content-Type ヘッダの値はこの記録からは確認できない。

### request.url / method の全件

| number | method | request.url |
| --- | --- | --- |
| 1 | POST | `https://outerface.venice.ai/api/app/user/client_attestation/mint` |
| 2 | POST | `https://outerface.venice.ai/api/inference/chat/agents/venice?agentModelId=deepseek-v4-1-flash&allowPaidImages=true&paidImagesMode=allow` |
| 3 | POST | `https://outerface.venice.ai/api/inference/chat/agents/venice?agentModelId=deepseek-v4-1-flash&allowPaidImages=true&paidImagesMode=allow` |
| 4 | POST | `https://clerk.venice.ai/v1/client/sessions/{session-id}/tokens?__clerk_api_version=2026-11-18&_clerk_js_version=6.46.2` |

この表では session ID を伏せた。実測 JSON のURLパスには実値が残っている。
チャット送信そのものを fetch として記録できた（#2, #3）。WebSocket 等が使われていないことまでは判断しない。

### 認証値の確認と不明なこと

- 記録された Authorization / Cookie / Set-Cookie ヘッダは0件なので、これらの値が
  `[REDACTED]` に置換されたかは実通信では確認できない。見えないヘッダを取得したとは扱わない。
- #1 の response body の `token` と #4 の `jwt` は `[REDACTED]`。
  保存JSONの認証フィールド確認では未伏字の値は0件、JWT形式・Bearer形式の生値も見つからなかった。
  ただし上記の session ID はURLパスに残っているため、このファイルをそのまま公開・コミットしない。
- サーバの履歴保持、認証ヘッダの実態、UI内部のモデルID決定コード、Content-Type は不明。
  通信エンドポイント・履歴のクライアント再送・送信時モデルID・SSEフレーミングは実測できた。

### 次に確認したいこと

- アダプタ実装へ進む場合は、この実測を入力にする。認証方式などの不明点は不明のまま引き継ぐ。
  今回は再送、API直叩き、自動ループ、アダプタ本体には進まず、指定のコミットで停止する。

## 2026-11-23 — fixture #2 / #3 に基づく送信実装

### 分かったこと：本文の構造と共通・可変部分

根拠: `fixtures/venice-capture-2026-11-23T13-15-07-891Z.json` の #2 / #3。
#2 の `request.body.text` を JSON としてそのまま写す（整形のみ）。

```json
{
  "clientTools": [
    {
      "description": "Asks the user to approve spending credits on paid usage. Venice calls this itself; never call it.",
      "inputSchema": {
        "properties": {},
        "type": "object"
      },
      "name": "approve_paid_usage"
    },
    {
      "description": "Edit a video from the conversation and produce a new video. Provide the source video's media_id and an     ordered list of operations. Supported operations: trim (keep a time range), add_audio (add or replace the     audio track using another media_id, optionally mixing), concat (append other clips), set_volume (scale or     mute the existing audio; 0 mutes), speed (change playback speed), and resize (change dimensions). The edited     video is rendered before the tool returns, and the result includes the media_id of the finished video, which     you can pass as source_media_id to run further edits on the result. If an edit fails, do not retry     automatically. Instead, inform the user that the edit failed and explain the reason. Only retry if the user     explicitly asks.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "operations": {
            "description": "Ordered list of edit operations applied to the source video.",
            "minItems": 1,
            "type": "array",
            "items": {
              "oneOf": [
                {
                  "type": "object",
                  "properties": {
                    "op": {
                      "type": "string",
                      "const": "trim"
                    },
                    "end_seconds": {
                      "description": "End of the kept range, in seconds.",
                      "type": "number",
                      "minimum": 0
                    },
                    "start_seconds": {
                      "description": "Start of the kept range, in seconds.",
                      "type": "number",
                      "minimum": 0
                    }
                  },
                  "required": [
                    "end_seconds",
                    "op",
                    "start_seconds"
                  ],
                  "additionalProperties": false
                },
                {
                  "type": "object",
                  "properties": {
                    "op": {
                      "type": "string",
                      "const": "add_audio"
                    },
                    "source_media_id": {
                      "description": "media_id of the audio (or video) providing the new audio.",
                      "type": "string",
                      "minLength": 1
                    },
                    "mode": {
                      "description": "'replace' swaps the video's audio for the new track; 'mix' overlays it. Defaults to 'replace'.",
                      "type": "string",
                      "enum": [
                        "mix",
                        "replace"
                      ]
                    },
                    "volume": {
                      "description": "Volume multiplier for the added audio (1 = unchanged).",
                      "type": "number",
                      "minimum": 0
                    }
                  },
                  "required": [
                    "op",
                    "source_media_id"
                  ],
                  "additionalProperties": false
                },
                {
                  "type": "object",
                  "properties": {
                    "op": {
                      "type": "string",
                      "const": "concat"
                    },
                    "source_media_ids": {
                      "description": "media_ids of clips to append after the source video, in order.",
                      "minItems": 1,
                      "type": "array",
                      "items": {
                        "type": "string",
                        "minLength": 1
                      }
                    }
                  },
                  "required": [
                    "op",
                    "source_media_ids"
                  ],
                  "additionalProperties": false
                },
                {
                  "type": "object",
                  "properties": {
                    "op": {
                      "type": "string",
                      "const": "set_volume"
                    },
                    "factor": {
                      "description": "Volume multiplier applied to the existing audio (0 = mute).",
                      "type": "number",
                      "minimum": 0
                    }
                  },
                  "required": [
                    "factor",
                    "op"
                  ],
                  "additionalProperties": false
                },
                {
                  "type": "object",
                  "properties": {
                    "op": {
                      "type": "string",
                      "const": "speed"
                    },
                    "factor": {
                      "description": "Playback speed multiplier (>1 speeds up, <1 slows down).",
                      "type": "number",
                      "exclusiveMinimum": 0
                    }
                  },
                  "required": [
                    "factor",
                    "op"
                  ],
                  "additionalProperties": false
                },
                {
                  "type": "object",
                  "properties": {
                    "op": {
                      "type": "string",
                      "const": "resize"
                    },
                    "height": {
                      "description": "Target height in pixels.",
                      "type": "integer",
                      "exclusiveMinimum": 0,
                      "maximum": 9007199254740991
                    },
                    "width": {
                      "description": "Target width in pixels.",
                      "type": "integer",
                      "exclusiveMinimum": 0,
                      "maximum": 9007199254740991
                    },
                    "fit": {
                      "description": "Fit algorithm. Defaults to 'contain'.",
                      "type": "string",
                      "enum": [
                        "contain",
                        "cover",
                        "fill"
                      ]
                    }
                  },
                  "required": [
                    "height",
                    "op",
                    "width"
                  ],
                  "additionalProperties": false
                }
              ]
            }
          },
          "source_media_id": {
            "description": "media_id of the source video to edit.",
            "type": "string",
            "minLength": 1
          }
        },
        "required": [
          "operations",
          "source_media_id"
        ],
        "additionalProperties": false
      },
      "name": "edit_video"
    }
  ],
  "input": {
    "messages": [
      {
        "content": [
          {
            "annotations": [],
            "text": "この通信テストでは「青い伞」とだけ答えてください。",
            "type": "output_text"
          }
        ],
        "id": "G0QBYAX4DyU7-Y",
        "role": "user",
        "status": "completed",
        "type": "message"
      }
    ]
  }
}
```

- トップレベルのキーは `clientTools` と `input` の2つ。`input` のキーは `messages` だけ。#3 でも同じ。
- `clientTools` の2要素は #2 / #3 で全フィールドが同一。この観測範囲の固定テンプレートとして複製する。
  全モデル・全機能で固定かどうかは不明。ツール定義はデータとして送るだけで、こちらから実行しない。
- 可変部分は `input.messages`。#2 は1件、#3 は4件。#2 の user message は #3 の先頭にもそのまま入る。
  新しい user message は text と id が異なる。履歴には user / reasoning / assistant の形があるので、sender は正規化せず丸ごと渡す。
- URL の3つのクエリ値は #2 / #3 で同一。sender では依頼どおり `agentModelId` だけを model 引数で置換する。
  本文に model キーは追加しない。
- #2 / #3 の保存された `request.headers` は空。本文は JSON なので、今回の送信では標準ヘッダ
  `Content-Type: application/json` だけを明示する。これは本文から決めた送信方針であり、見えていない元通信のヘッダを復元した値ではない。
  Authorization と独自ヘッダは加えず、`credentials: include` を使う。401等が返っても認証値の追加や再試行はしない。

### 単発senderの実装と実通信の結果

- `extension/venice-send.js` に `window.__cosVeniceSend.sendTurn(messages, model)` を追加した。
  #2 の本文テンプレートを複製し、`input.messages` だけを引数で置換する。
  URLは #2 と同じで `agentModelId` だけを model 引数にする。
  fetch の Promise と元の Response をそのまま返し、応答のパース・自動再送・認証補完は行わない。
- 新しいsenderを manifest へ常時登録していない。既存の Venice タブへ Console 相当の MAIN 評価で読み込み、
  明示的な関数呼び出しで1回だけ送信した。タブの再読み込みはしていない。
- 送った `messages` は role: user の1件。#2 と同じ content / annotations / type / status の形を使い、
  text は `この通信テストでは「赤い椅子」とだけ答えてください。`。
  id は既存値を再利用せず、ローカルで新規に生成した14文字の不透明な値を使った。
  サーバ側のID生成・検証規則そのものは不明。
- **HTTP 200 ではなく HTTP 403** が返った。Response はsenderから返された時点で `bodyUsed: false`。
  Content-Type は `application/json; charset=utf-8`。エラー文は次のとおり。

  > Programmatic use of this API is forbidden by TOS. Continued attempted use will result in suspension of service.

  続きは Venice の programmatic API のドキュメントを参照するよう案内していた。
  追加送信、Authorization追加、独自ヘッダ追加、Content-Type変更による再試行は行っていない。
- この実測は `fixtures/venice-capture-2026-11-23T13-27-41-319Z.json` の **#1**。
  #1 の実際の送信本文を元の #2 と比較し、`input.messages` 以外が完全一致することを確認した。
  送信URLも元の #2 と同じ。記録されたヘッダは `content-type: application/json` のみで、
  `credentials: include`、本文は user 1件だった。
- 新しいcaptureは3件で、#1がチャット送信403、#2と#3は補助通信200。
  `progress().lastStatus: 200` は末尾の補助通信の値であり、チャットの成功を意味しない。
  `save()` 後は `recording: false, requests: 3, readingBodies: 0`、
  `lastNumber: 3, lastBodyComplete: true, lastStatus: 200`。追加captureも Git 除外のままローカル保持した。
- sender の合成テスト6件（401 / 403をそのまま返すことを含む）と構文検査が成功した。
  ローカルfixtureとの等価性確認も成功した。合成テストは private fixture なしで実行できる。

### 不明なこと

- HTTP 200 が返る条件は未確認。今回の拒否は401ではなく、明示的な403の規約警告だった。
  元fixtureの #2 / #3 の request.headers は空で、Authorizationを付ける根拠にはならない。
  今回の結果から Authorization の必要性や、追加すれば成功することは推測しない。
- 403の本文はJSONエラーで、SSEではなかった。この送信について先頭20行のSSEや
  `output_index: 0 / 1` の本文位置は検証できていない。
  元fixture #2 / #3での「0がreasoning、1がassistant message」という観測は前回分の結果として区別する。
- Content-Typeを明示しなかった場合や、別の認証条件での挙動は調べていない。再試行しない。

### 次に確認したいこと

- 実際の規約警告が出たので、ADRの再検討条件は成立した。private endpointのreplayは停止する。
  API移行など次の方針はユーザーの判断を待ち、このタスクでは移行・追加送信を行わない。
- 指定の `venice: replay sender` コミットで結果を記録して停止する。pushはしない。

## 2026-11-23 — 追加送信なしのリソース・Service Worker登録確認

### 分かったこと

- 既存の Venice タブの MAIN 文脈で読み取りだけを行った。タブは再読み込みしていない。
  JSチャンクの追加fetch、トークン取得、ヘッダ変更、inference endpointへの追加送信はしていない。
- `performance.getEntriesByType('resource')` の name をURLとして読み、pathname が `.js` で終わる
  リソースを列挙した。この実行時点では0件で、同一originの一覧も空だった。
  保持されたresource timingに対象がないという結果であり、ページがJSを使っていないことは意味しない。
- `navigator.serviceWorker.getRegistrations()` は実行可能で、登録は1件。
  scope は `https://venice.ai/`、active workerあり、waiting / installing はともにnull。
- 現在の `navigator.serviceWorker.controller` は次のとおり。

  ```json
  {
    "scriptURL": "https://venice.ai/pwa-install-sw.js",
    "state": "activated"
  }
  ```

- 記録器は `installed: true, recording: false, requests: 3, readingBodies: 0, limitReached: false`。
  この3件は前タスクで保存したcaptureのままで、今回の新しいチャット送信ではない。

### 不明なこと・未実施の範囲

- SW登録とcontrollerの存在だけでは、送信の中継やヘッダ付与をしているとは判断できない。
  SWソースの解析は行っていないので、その役割は不明。
- inference endpointを含むチャンクの特定、前後2000文字の転載、fetchのヘッダ組み立て、
  attestationの生成・取得経路、Authorization値の取得元は今回調べていない。
- 必要な追加ヘッダ名・値の出所は未確定。候補の列挙や推測での補完はしていない。
- 前回の403はプログラム利用禁止と継続時の利用停止を明示していた。
  その拒否を回避するための認証・attestation再現と、追加の単発送信は実施しない。
  今回の新しいHTTP 200 / 403やSSE先頭20行はない。

### 次に確認したいこと

- ADRの再検討条件が成立した状態を維持する。提供元の許可確認、または公式APIを使う方針の判断が必要。
  今回は読み取り結果の文書化とコミットで停止し、pushはしない。

## 2026-11-23 — タスクA: 送信なしのオフラインSSEパーサ

### 分かったこと

- `extension/venice-sse.js` に `__cosVeniceSse.parse(rawText)` を実装した。
  入力は取得済みの文字列だけで、fetch・ブラウザ状態・認証値へアクセスしない。
  戻り値は `{ text, reasoning, ok, termination, malformedJsonEvents }`。
- 空行で閉じたイベントから `event:` / `data:` を読み、複数data行は改行でまとめる。
  壊れたJSONイベントは数えて破棄し、次へ進む。CRLF、LF、コメント、先頭BOMに対応した。
- `response.output_text.delta`（または `output_text.delta`）の数値 index 1だけを text、0だけを reasoningへ連結する。
  その他のindex、文字列のindex、非文字列delta、`*.done` の全文は本文へ混ぜない。
- `response.completed` は正常終了。先行する `[DONE]` は `done_without_completed`、
  完了なしのEOFは `eof`、error / failed / incomplete / cancelled はそのイベント名で異常終了する。
  終端後のデータと、空行で閉じていない最後のフレームは採用しない。
- 元の `fixtures/venice-capture-2026-11-23T13-15-07-891Z.json` の **#2** を実際に読み、
  `text: "青い伞"`、`reasoning.length: 315`、`ok: true`、`termination: "response.completed"`、
  `malformedJsonEvents: 0` になることをテストで確認した。reasoningは本文へ混ざっていない。
- `node --check extension/venice-sse.js` と
  `node --test docs/venice-sse.test.cjs docs/venice-sse-fixture.test.cjs` が成功した。
  合成15件と実fixture1件の計16件。合成テストはprivate fixtureなしで実行でき、
  実fixtureテストだけが既存のローカルcaptureを必要とする。capture自体はGit除外のまま。

### 不明なこと・今回の範囲

- このAPIは保存済みSSE全文の解析用。ライブ受信やUI送信との結合は検証・実装していない。
- タスクBの `follow()` / `sendViaUi()` と、そのConsole送信は実施していない。
  `venice-recon.js`、`venice-send.js`、manifestは変更していない。今回の追加送信は0回。
  403の制限を実UI経由で通す自動送信へは進めない。

### 次に確認したいこと

- このパーサの追加検証は保存済みfixtureまたは合成データで行える。
  ライブ送信の方針とは分け、今回のタスクAだけをコミットして停止する。pushはしない。

## 2026-11-23 — UI送信基盤（実送信なし）

### 分かったこと

- 前提の実測は、実UIの2ターンが `POST /api/inference/chat/agents/venice` でHTTP 200
  （`venice-capture-2026-11-23T13-15-07-891Z.json` の record #2 / #3）、
  fetch再現はHTTP 403（`venice-capture-2026-11-23T13-27-41-319Z.json` の record #1）。
  今回、新しい実通信のrecordは取得していない。
- manifestのVenice用MAIN / document_start登録を
  `venice-recon.js` → `venice-sse.js` → `venice-send.js` → `usage.js` の順にした。
  傍受の設置は引き続き `usage.js` のVenice分岐が担当する。
- `follow(cb)` はチャットURLを含むPOSTのSSE応答から、到着ごとの生テキスト差分を
  `cb(text, recordNumber)` へ渡す。戻り値の関数で購読解除できる。再配信はしない。
  応答はcloneだけを読み、元fetchは1回だけ呼び、元のPromiseを返す。
- `chatProgress()` は `/inference/chat/` を含む最新recordの番号・本文読み取り完了・HTTP statusを返す。
  対象なしは `0 / false / null`。補助通信のHTTP 200をチャット成功に取り違えない。
  既存 `progress()` / `status()` の戻り値と意味は変えていない。
- `__cosVeniceSend.sendViaUi(text)` は記録を必要時に開始し、既存の最新チャット番号を基準値にする。
  対象TEXTAREAのnative setter、bubbling input、Enterのkeydown / keypress / keyupを使い、
  500ms間隔、最大90秒で新しいチャット本文の読み取り完了を待つ。
  同じrecordのSSEだけを既存パーサで解析し、正常終端ならtextを返す。
  タイムアウト例外はメッセージと `baseline` / `chatProgress` プロパティに基準値・最終進捗を持つ。
  終了時は購読を解除する。旧 `sendTurn` は「403 のため未使用」として残し、UI経路から呼ばない。
- `test/venice-ui-send.test.cjs` はjsdomのTEXTAREA、合成Response、仮想時計を使用する。
  native setterの使用、イベントの順序とbubbling、500ms待機、旧recordの除外、
  補助通信と未完了本文の区別、90秒の例外内容、異常SSE・401 / 403での停止、購読解除を確認した。
  実ブラウザやprivate fixtureには依存しない。
- 構文検査、合成テスト43件、既存fixtureのオフライン解析1件、既存拡張テスト393件が成功した。
  fixtureテストはファイル不在時にskipするようにした。実fixture自体は変更・コミットしない。

### 不明なこと

- 403の原因、§12(d)の解釈、UI送信の許可の可否、attestationと認証ヘッダの要否は未確認。
  未解明のまま引き継ぐ。今回、原因調査やヘッダ・attestationの補完は行っていない。
- 合成イベントが実Venice UIで送信を成立させるかは未確認。今回の検証はローカル合成DOMのみで、実送信は0回。
- サーバ側の履歴保持と実UIのContent-Typeの不明点も引き継ぐ。

### 次に確認したいこと

- 実UIでの検証に進む場合は、利用許可と実送信の実施範囲を先に確認する。
  今回は実装・ローカル検証・コミットまでで停止し、pushしない。

## 2026-11-23 追記 — UI送信成功のユーザー報告

### 分かったこと

- ユーザーから、`sendViaUi` で1ターン送信し、HTTP 200、本文「黄色い自転車」を取得したとの実測報告を受けた。
  送信はfetch再現ではなく、TEXTAREAへの値設定とEnterで行ったとの報告。
  本タスクでは再送していない。根拠は本タスクのユーザー報告で、新しいcaptureファイル名とrecord番号は未提供。
- fetch再現の `sendTurn` は403のため未使用。`extension/venice-send.js` にもその旨のコメントがある。
  先行するfetch再現の403は、`venice-capture-2026-11-23T13-27-41-319Z.json` のrecord #1として記録済み。
- `docs/venice-adapter-contract.md` を現存する `sendViaUi(text)` の説明へ更新した。
  旧 `sendTurn` のResponseではなく、解析後の本文文字列を返す非同期関数として区別した。
- 本タスクの変更は文書のみ。`extension/venice-send-ui.js` の削除、manifestの変更、送信実装の一本化は行っていない。
- `venice-recon.js`、`venice-sse.js`、`venice-send.js`、`venice-send-ui.js` の `node --check` が成功した。
  SSEのオフラインテストは合成15件と既存fixture1件の計16件が成功した。
  UI送信関数は実行せず、UI送信のテストは今回の確認に含めていない。

### 不明なこと

- 403の原因、§12(d)の解釈、attestationと認証ヘッダの要否は未確認のまま。
  今回調査せず、未解明のまま引き継ぐ。
- 新しい成功報告に対応するcaptureファイル名・record番号と、既存の2つのUI送信実装のどちらが実行されたかは未確認。

### 次に確認したいこと

- 既存の成功記録を独立検証する場合は、対応するcaptureファイル名・record番号が必要。
  今回はユーザー報告として記録し、追加送信・pushは行わない。

## 2026-11-23 — runTask と現在タブのDOMツール（実送信なし）

### 分かったこと

- `extension/venice-agent.js` の既存 `runTurn` / `now` に、`query`、`read_text`、
  `click_selector`、`scroll` と `runTask` を追加した。既存のVenice用manifest登録をコミット対象に含める。
  参照・操作先は現在のdocument/windowのみで、Chrome APIは使わない。
- queryは総件数と最大20件の番号付き要約、read_textはinnerTextの空白を畳んだ最大2000文字。
  click_selectorはスクロール後のclickイベント発生を確認する。対象なし・disabled等は `ok: false`。
  イベント発生はクリック先の処理成功とは区別する。scrollはscrollBy後のscrollYを返す。
- runTaskは同じ指示と直前のツール結果でrunTurnを繰り返し、doneで `{summary, steps}` を返す。
  stepsには終了を含む各ステップのnameとokを保持する。既定10、最大40ステップ。
  上限時は件数・最後のactionをメッセージと例外プロパティに残す。
- `node --check`（実装・新規テスト）と
  `node --test test/venice-agent.test.cjs test/venice-ui-send.test.cjs` が成功した（23件）。
  即done、連続tool、失敗結果の引渡し、既定/指定/40の上限、上限ちょうどのdone、
  DOMの件数・文字数制限、クリック失敗、スクロールを合成データで確認した。
  jsdomにinnerText/レイアウトがないため、innerTextとスクロールは合成値・スタブで検証した。
- 実送信は0回。新しいcaptureおよびrecord番号はない。上の根拠はローカル合成テストで、
  過去の実通信recordとは別の証拠である。

### 不明なこと

- 実Venice UIでの複数ステップ動作・レイアウトを伴うスクロールは未確認。
- private endpoint直叩きの403原因、§12(d)の解釈、attestationと認証ヘッダの要否、
  サーバ側の履歴保持、Content-Typeは未解明のまま引き継ぐ。今回の調査・再送対象に含めていない。

### 次に確認したいこと

- 実UIでの検証に進む場合は利用許可と送信範囲を先に確認する。
  今回は合成検証とローカルcommitまでとし、pushしない。

## 2026-11-23 — 作業タブとMAIN/ISOLATEDブリッジ（実送信なし）

### 分かったこと

- `venice-bridge.js` をVenice限定の ISOLATED / document_start に追加した。
  MAINからの `{__cosVeniceBridge: {id, op, args}}` を、同じwindowとVenice originであることを
  確認して固定type `cos-venice-bridge` でbackgroundへ転送し、対応するidで応答を返す。
- `background.js` はVenice用関数表とメッセージ分岐の追加のみ。既存ChatGPT処理は変更しない。
  `ensureTab` / `eval` / `activate` / `close` に対応し、作業タブのIDは脳タブごとの
  session storageキーに保存する。既存のserializeTabで要求を直列化する。
- `tab_open({url})` は作業タブを非アクティブで新規作成するか、既存タブを指定URLへ遷移させ、
  最大30秒で読み込み完了を待ってURLを返す。保存IDを使ったworker再起動後の再利用も合成検証した。
  Venice脳タブそのものを遷移・DOM操作の対象にはしない。
- DOM 4ツールはbackground内の固定関数表から、作業タブのトップフレーム・ISOLATEDへ
  executeScriptする。任意コードを受け取らず、成功値とDOM例外を注入先で明示的に返す。
  件数・文字数の制限とクリック判定は維持した。
- 作業タブがないと `ok: false` と「先に tab_open(url) を実行してください」を返す。
  自動で脳タブにフォールバックしない。手動閉鎖は次の要求で保存IDを掃除し、ensureTabだけが再作成する。
  Chrome APIの権限拒否はタブ不在と区別し、再試行・迂回をしない。
- 実装3ファイルと合成テスト/ヘルパー3ファイルの `node --check` が成功した。
  `node --test test/venice-agent.test.cjs test/venice-bridge.test.cjs test/venice-ui-send.test.cjs` は41件成功。
  MAINにChrome APIがない構成で、往復・送信元検査・誤id無視・タイムアウト・作成/再利用/閉鎖・
  worker復帰・連続要求・runTaskからの呼び出しを確認した。DOMは別の合成documentで実行する。
- 既存回帰テスト `test/extension.test.ts` と `test/cos-browser-extension-worker.test.ts` は
  初回400件成功、manifestの旧期待値1件が失敗した。前タスクで追加済みのvenice-agent登録を
  そのVenice期待値に反映し、該当1件の再実行が成功した。ChatGPT側の期待値は変更していない。
- 今回は実ブラウザ操作も実送信も0回。新しいcapture/record番号はない。
  上記の根拠はローカル合成テストであり、通信recordの追加取得ではない。

### 不明なこと

- 実Chromeでのworld間往復と作業タブ操作は未確認。合成テストはChrome APIを模し、
  注入関数を文字列化して別documentで再構築する。innerTextとスクロールは合成値・スタブを使う。
- private endpoint直叩きの403原因、§12(d)の解釈、attestationと認証ヘッダの要否、
  サーバ側の履歴保持、Content-Typeは未解明のまま引き継ぐ。今回の調査・再送対象ではない。

### 次に確認したいこと

- 実ブラウザでの確認時は拡張を再読み込みし、非機密の作業ページでブリッジの往復を確認する。
  今回は合成テストとローカルcommitまでとし、送信・pushは行わない。

## 2026-11-23 — sendViaUiの送信トリガとnudge（実送信なし）

### 分かったこと

- ユーザーから、長い複数行テキストでbaseline=7のまま90秒タイムアウトしたとの報告を受けた。
  対応するcaptureファイル名・record番号は未提供。今回、実UIで再現・再送はしていない。
- manifest登録済みの `extension/venice-send.js` を変更した。native setterとinputイベントの後、
  requestAnimationFrameを2回、さらに50ms待つ。待機後の値が空白のみまたは空なら例外で停止する。
- 有効な送信ボタンを見つけた場合はさらに100ms待ってclickする。ボタンなし・disabled時はEnter。
  100msの間に無効化・切断されたボタンもクリックせずEnterへ切り替える。
  Enterのkeydown / keypress / keyupはcomposed=true、isComposing=falseにした。
- 初回送信トリガ後から500ms間隔でchatProgressを確認する。2秒経ってもlastChatNumberが
  基準値と同じ場合だけEnterで1回nudgeする。新しいrecord番号があれば、本文が未完了でもnudgeしない。
  応答待ちの90秒は初回送信トリガ後から数え、入力反映・ボタン待機時間は含めない。
- タイムアウトのErrorは既存のbaseline / chatProgressを保ち、textareaLength / buttonFound /
  buttonDisabledを追加する。メッセージにも文字数・有無・disabled状態を記録し、入力本文は含めない。
  ボタンがない場合のbuttonDisabledはnull。診断はタイムアウト時点の状態を使う。
- `node --check extension/venice-send.js` と `node --check test/venice-ui-send.test.cjs` が成功。
  `node --test test/venice-ui-send.test.cjs` は16件成功した。2フレーム+50ms、ボタンの100ms、
  長い複数行文字列、両方のボタンセレクタ、disabled時のEnter、空値停止、nudgeの時刻と回数、
  タイムアウト診断を合成DOM・合成通信・仮想時計で確認した。
  既存のSSE異常終端、401/403停止、重複呼び出し、購読解除の検証も成功した。
- 実送信・実ブラウザ操作は0回。新しいcapture/record番号はない。
  この実装の根拠は上記合成テストであり、実通信の成功確認ではない。

### 不明なこと

- Reactの状態反映前にEnterが届くことが実際の原因か、および今回の待機で実UIの不送信が解消するかは未確認。
- 実ブラウザのrequestAnimationFrameの実行間隔とバックグラウンドタブでの待機時間は未検証。
- 既知のprivate endpointの403原因、規約解釈、認証等の不明点は未解明のまま引き継ぐ。

### 次に確認したいこと

- 実UIで検証する場合は送信範囲を確認し、長い複数行テキストでrecord番号が進むかを確認する。
  今回は合成検証とローカルcommitまでで停止し、送信・pushはしない。

## 2026-11-23 — runTask・作業タブの実行成功（ユーザー報告）

### 分かったこと

- ユーザーの実行報告により、runTaskがtab_openに成功し、作業タブのquery / read_textが動作した。
- モデルはh1が存在しないことを正しく報告し、doneに至った。
- 返り値のstepsは4件で、tab_openは `ok: true` だった。
- 根拠は2026-11-23の本チャットでのユーザー実行報告。今回の作業は成功結果の文書化のみで、
  コード変更・タスク再実行・追加送信は行っていない。

### 不明なこと

- この成功実行に対応するcaptureファイル名・record番号は未提供。

### 次に確認したいこと

- 今回の成功記録に伴う追加確認はなし。findingsの追記をローカルcommitし、送信・pushは行わない。

## 2026-11-24 — 入力・キー・待機・アクティブ化ツール（実送信なし）

### 分かったこと

- backgroundのVenice専用関数表と `venice-agent.js` にfill / press / waitを追加した。
  既存のISOLATEDブリッジ経由で作業タブに実行する。activateは既存backgroundのactivate操作へ接続した。
  CONTRACTは既存ツールを含め、1行1ツールを維持した。
- fillは対象をscrollIntoViewし、プロトタイプ上のvalue setterで文字列を設定してから、
  bubbles付きinput / changeを順に送る。input / textarea / selectと、空文字によるクリアを合成検証した。
  要素なし・value setterなしはok=false。入力した本文はツール結果に含めない。
- pressは指定要素に、keyを保ったkeydown / keypress / keyupを順に送る。
  bubbles / composed付き、isComposing=falseで、Enterには既存senderと同じcode / keyCode等も設定する。
- waitは作業タブのタイマーで待ち、0以上の有限数値を受け付ける。10000msを超える指定は10000msへ制限し、
  適用した待機指定値を `{ms}` で返す。activateは保存された作業タブだけをactive=trueにする。
  作業タブがない場合は4ツールとも既存の「先にtab_open」エラーを返す。
- 実装2ファイルと `test/venice-input.test.cjs` のnode --checkが成功した。
  `node --test test/venice-input.test.cjs test/venice-agent.test.cjs test/venice-bridge.test.cjs` は50件成功。
  値設定とイベント、キー送出、仮想タイマーでの待機と上限、activateの宛先、
  1行1ツールのCONTRACT、runTaskからの新ツール連続実行を確認した。
- 根拠はローカル合成テスト。今回の実送信・実ブラウザ操作は0回で、新しいcapture / record番号はない。

### 不明なこと

- 新しい入力・キーイベントが実際の対象ページでどう処理されるかは未検証。
  実ブラウザのタイマー抑制等による実待機時間も未検証。msは待機指定値であり実測値ではない。
- 既知のprivate endpointの403原因、規約解釈、認証等の不明点は未解明のまま引き継ぐ。

### 次に確認したいこと

- 実ブラウザで確認する際は、非機密の作業ページで入力値・イベント処理・アクティブ化を確認する。
  今回は合成検証とローカルcommitまでで停止し、送信・pushはしない。

## 2026-11-24 — 実測に合わせたフォーム内送信ボタンの出現待ち（実送信なし）

### 分かったこと

- ユーザー実測報告では、送信ボタンのaria-labelは「メッセージを送信」で、入力欄に文字がある場合だけ
  DOMに現れる。Reactは設定値を認識し、約300msでボタンが出現する。そのボタンのclick()でHTTP 200を
  得たとの報告を受けた。空欄時のボタン検索は見つからず、Enterも効かなかったとの報告。
  根拠は2026-11-24の本チャットでのユーザー実測報告。対応するcaptureファイル名・record番号は未提供。
- 登録済み `extension/venice-send.js` の入力欄を
  `form textarea[aria-label="チャットメッセージ入力"]` に限定した。
  native setter、bubbling input、2回のrAF＋50ms待機、空値チェックは維持する。
- 待機・空値チェック後、`form [aria-label="メッセージを送信"]` を100ms間隔・最大3000msで確認する。
  出現かつdisabledでないものをクリックし、汎用submitやフォーム外のボタンは使わない。
  有効なボタンが得られない場合だけ、3秒の期限後にEnterへフォールバックする。
- 初回トリガ後の500msポーリング、record番号が進まない場合の2秒後・最大1回のnudge、
  応答待ち90秒、文字数・ボタン有無・disabledのタイムアウト診断は維持した。
  従来どおり初回ボタンクリック後にも、record番号が基準値のままならnudge条件を適用する。
- 実装・テストのnode --checkが成功し、`node --test test/venice-ui-send.test.cjs` は20件成功。
  遅延出現、disabledから有効化、disabledのままの期限到達、フォーム外要素・汎用submitの除外、
  期限ちょうどと期限後の出現、Enterフォールバックと1回のnudgeを合成DOM・仮想時計で確認した。
  既存のSSE処理・401/403停止・空値停止・購読解除・タイムアウト診断の検証も成功した。
- 今回の実送信・実ブラウザ操作は0回。新しいcapture / record番号はない。
  上記のコード検証はローカル合成テストであり、ユーザーの実測報告と区別する。

### 不明なこと

- 修正後のsendViaUiが実UIで安定して送信できるかは未検証。
- 既知のprivate endpointの403原因、規約解釈、認証等の不明点は未解明のまま引き継ぐ。

### 次に確認したいこと

- 実UIで確認する際は、修正後のsenderがボタンの遅延出現を待ち、record番号が進むかを確認する。
  今回は合成検証とローカルcommitまでで停止し、送信・pushはしない。

## 2026-11-24 — 推論通信だけの記録と最新200件リングバッファ（実送信なし）

### 分かったこと

- ユーザー実測報告では、記録が8件の上限に達してlimitReached=trueになり、それ以降のチャット送信が
  記録されなかった。t.venice.aiの計測通信も記録枠を使っていたとの報告。
  根拠は本チャットのユーザー実測報告。対応するcaptureファイル名・record番号は未提供。
- venice-recon.jsの対象を、従来のVenice HTTPSホスト条件に加えて、パスに `/api/inference/` を含む通信に
  限定した。t.venice.ai / clerk.venice.aiも明示的に除外する。
  計測・認証・`/api/app/user/client_attestation/mint` 等は記録せず、本文も複製しない。
- MAX_REQUESTSを200にし、満杯で新しい記録を追加する場合は最古を破棄する。
  numberはsession.nextNumberで管理し、配列長とは独立して単調増加する。
  以前と同じく新しいstart()で番号は1から始まる。
- status()と保存JSONのlimitReachedを「直近のレコード追加で破棄が起きたか」に変更した。
  200件ちょうどではfalse、201件目からの破棄でtrue。対象外通信・状態参照・stop/saveで消費せず、
  新しいstart()でfalseに戻す。従来の「上限到達」の意味とは区別する。
- 既存のsummary追加差分を維持してコミットに含める。progress / chatProgress / summary / followの形は維持し、
  200件超の最新チャットも本文・record番号付きで通知する。元fetchは1回だけ呼び、元Promiseと元Responseを保つ。
- 実装と影響する2テストファイルのnode --checkが成功した。
  `docs/venice-recon.test.cjs` の18件と `test/venice-ui-send.test.cjs` の21件、計39件の合成検証が成功。
  対象外URL、205件追加後の最新200件と連番、limitReached、summaryの形、followとchatProgress、
  破棄済みの遅延レスポンス、満杯からのsendViaUiによる201件目の取得を確認した。
  既存の本文上限・伏字・SSE・停止・購読解除も検証した。テストの合成URLを新しい対象範囲へ合わせ、
  Venice用manifestの古い期待値を現在のMAIN/ISOLATED登録へ更新した。
- 今回の実送信・実ブラウザ操作は0回。新しいcapture / record番号はない。
  上記のコード検証はローカル合成テストであり、ユーザーの実測報告と区別する。

### 不明なこと

- 修正後の実UIで、長時間の連続使用による上限到達が解消するかは未検証。
- 既知のprivate endpointの403原因、規約解釈、認証等の不明点は未解明のまま引き継ぐ。

### 次に確認したいこと

- 実UIで確認する際は、200件を超えてもrequestsが200のままlastNumber / lastChatNumberが進むかを確認する。
  今回は合成検証とローカルcommitまでで停止し、送信・pushはしない。

## 2026-11-24 — 入力を含むrunTaskの6ステップ完走と記録器修正の成功（ユーザー報告）

### 分かったこと

- ユーザー実行報告により、runTaskが `tab_open → fill → press → wait → read_text → done` の
  6ステップをすべて `ok: true` で完走した。
- モデルはEnterで遷移しないことを正しく診断し、h1の実テキストを報告した。
- 記録上限の修正（推論通信のみを記録し、最新200件を保持）が有効に働いた。
- 根拠は2026-11-24の本チャットでのユーザー実行報告。今回の作業は成功結果の文書化のみで、
  コード変更・タスク再実行・追加送信は行っていない。

### 不明なこと

- この成功実行に対応するcaptureファイル名・record番号は未提供。

### 次に確認したいこと

- 今回の成功記録に伴う追加確認はなし。findingsの追記をローカルcommitし、送信・pushは行わない。

## 2026-11-24 — 脳タブのShadow DOM操作パネル（実Veniceへの送信なし）

### 分かったこと

- venice-panel.jsをVenice限定のISOLATED / document_startへ登録した。body準備後に右下へ表示し、
  指示・実行・最大ステップ数（既定10、上限40）・ステップログ・停止・畳む/開くをShadow DOM内に実装した。
  読み込みだけでは実行しない。Electron側と既存background処理は変更していない。
- 見た目は既存extension/popup.cssのグレー基調、青の操作色、ライト/ダークの役割を継承した。
  小さな作業用パネルとして日本語システムフォント、明確なフォーカス、モバイルの44px操作領域、
  横スクロールできる1行ログを採用した。方向は既存拡張を主参照とし、Refero同梱のフォーム/タイポグラフィ資料と
  Emilの操作フィードバック指針を補助にした。ページ側の強いCSSを入れた合成ページでも分離を確認した。
- MAINとISOLATED間は固定typeのpostMessageを使い、同じwindow・https://venice.aiのoriginを両側で検査する。
  MAINがwindow.__cosVeniceAgent.runTaskを呼ぶ。実行idで進捗・停止を対応付け、別idの停止は無視する。
- runTaskに任意のonStepを追加した。完了したtool / doneごとに第1引数 `{index, name, ok}`、
  第2引数で結果の先頭60文字を渡す。既存の戻り値とstepsの形は維持した。
  パネルは結果をtextContentで表示し、結果に含まれるHTMLは実行しない。
- stopTaskはフラグをfalseにし、次の処理の前で停止する。進行中の送信やツールは中断しない。
  送信中に停止した場合は応答を待ち、その応答のツールやJSON再出力を始めずに停止する。
  停止時はVENICE_TASK_STOPPEDと完了済みstepsを残し、再実行できる。
  パネルは停止要求の送出とMAINの受付を「停止要求中 / 停止待ち」で区別する。
- 変更した実装2ファイル、合成テスト/画面検証2ファイル、manifest検証を更新した既存テストの
  node --checkが成功した。対象の合成テストは計100件成功した。
  onStep全ステップ通知、停止後の次ターン抑止、送信/ツール完了待ち、JSON再出力抑止、再実行、
  進捗・上限エラー・折り畳み・送信元検査・document_startの初期化を確認した。
- 既存のホスト側PlaywrightとGoogle Chromeで合成ページを表示し、CDPでMAINと実際のISOLATED worldを分けた。
  ISOLATEDからMAINのagentがundefinedである構成でも、実行・進捗・停止・折り畳みが動作した。
  PC 1280px/ライト、モバイル390px/ダークを描画して目視確認し、横はみ出し・ページ例外なし。
  axe検査の指摘を修正して違反0件となった。再現用はtest/venice-panel.visual.cjs、画面は
  docs/screenshots/venice-panel-desktop.png / venice-panel-mobile.png。
- 実Veniceへの送信は0回。ヘッドレスChromeのページ要求はローカル応答または遮断に置き換え、
  モデル応答も合成値を使った。サインイン済みタブは操作していない。新しいcapture / record番号はない。
  上記の根拠は合成テストと合成ページの描画であり、実通信recordではない。

### 不明なこと

- 実Veniceページ上でのパネル表示と、パネルからの実モデル実行は未検証。
- 既知のprivate endpointの403原因、規約解釈、認証等の不明点は未解明のまま引き継ぐ。

### 次に確認したいこと

- 使用時は拡張機能とVeniceタブを再読み込みしてパネルを表示する。
  今回は合成検証・描画確認・ローカルcommitまでで停止し、実送信・pushはしない。

## 2026-11-24 — Electronの接続点とVenice統合計画（実装・送信なし）

### 分かったこと

- `/Users/atsu/chat-on-venice` の `pwd` と直近3 commitを確認した。調査開始HEADは `ffa8acac`。
- 保存版agent mapを参照し、現行AGENTS.md・ADRとsrc/nativeの実装を照合した。
  app 2.1.54 / bridge protocol 15。8765–8769等のbridgeはHTTP/JSONとwake-only WebSocketで、
  local toolを実行するMCP listenerとは別。pairingはloopbackの自動token発行で、OS操作の同意ではない。
- 現行Venice bridgeはMAIN→ISOLATED→background→作業タブまで。Electronへlocal toolを依頼するrouteはない。
  Coreはregistrar/kernel経由でread・apply_patch・UnifiedExecProcessManager・searchを呼ぶ。
  macOS Desktopはobserve/computerからcomputer/index.ts、Worker/N-API、SwiftのJSON dispatcherへ進む。
- `docs/venice-integration-plan.md` に8行のmap要約、通信と認証、tool関数/呼び出し元、native入口、A/B比較を作成した。
  A（拡張loop＋local tool RPC）を推奨し、app許可/正規callerの契約、readの縦接続、patch/shellへの拡張を最初の3ステップとした。
  code候補19対25、直接testとdocs込み26対34は、画像添付まで含めた設計見積りであり実測diffではない。
- 根拠は同設計書のソースパス/行番号。通信captureの追加はなく、対応するrecord番号はない。
  今回は文書2ファイルだけを作成・更新し、実装・アプリ起動・実送信・pushは行わない。

### 不明なこと

- 稼働listener・pairing・local tool RPCの実動作は今回未検証。新RPC自体は未実装。
- Venice chatの一意binding、画像添付UIのDOMと受付証拠、利用モデルのvision対応は未確認。
  現行sendViaUiはtext専用で、screenshotを返すだけではモデルに画像を見せられない。
- 既知の403原因、規約解釈、認証/attestation、provider側の履歴保持、Content-Typeは未解明のまま引き継ぐ。

### 次に確認したいこと

- 次回は本書のsrc変更範囲とrun同意/caller契約の承認を得てから、合成応答とテスト用rootでreadの接続を実装する。
  現行のsrc編集禁止をこの文書作成で解除しない。private endpoint再送停止を維持する。
- 今回の成果物は文書チェックとローカルcommitまで。実送信・pushはしない。

## 2026-11-24 — A案の接続契約・wire型と合成モデルテスト

### 分かったこと

- 作業ディレクトリと直近logを確認した。開始HEADは `6cc6823c`、続く履歴は `ffa8acac` / `6d99720a`。
  A案の採用とAGENTS.mdのElectron統合範囲に従い、今回は型・契約・合成テスト・文書に限定した。
- `src/shared/venice-integration.ts` に `VeniceToolCallRequest` / `VeniceToolCallResponse` /
  `VeniceRunGrant` の3型だけを追加した。runtime exportはなく、appのRPCやgatewayには接続していない。
- コメントに、app発行のrun許可、実際の送信元照合、受付の副作用前永続化、call IDの同時予約、
  同じ要求の記録再取得、異なるpayloadの拒否、run失効後の新規拒否、成否不明時の再実行禁止を定めた。
- `test/venice-integration.test.ts` の8件が成功した。疑似永続化の完了前は実行0回、
  同時重複・実行中の再取得・完了後の再取得を通じて実行1回、run失効後の新規呼び出し拒否を確認した。
  保存待ち中の失効、clientが作ったrun ID、引数を変えたcall ID、受付/結果の保存失敗も合成モデルで確認した。
- `node --check src/shared/venice-integration.ts` と `node --check test/venice-integration.test.ts` が成功した。
  `npm test -- --run test/venice-integration.test.ts` と `npm run typecheck` も成功した。
- 統合計画へ今回/次回の対象ファイルと承認UIの文言案を記載した。初回接続は `core/read` のみ。
  将来のshell同意は「あなたの権限でコマンドを実行できます」「選択したフォルダー内に隔離されず」
  「その外のファイルやネットワークにもアクセスできます」と明示し、read許可と分離する。
- 根拠は型・契約コメント・合成テスト。実fixture・Venice通信は使っておらず、新しいcapture / record番号はない。

### 不明なこと

- 実gatewayでの排他・ディスク永続化・再起動復元・sender/session認証は未実装で、今回のモデル検証には含まない。
- Venice chatの一意binding、画像添付UI、vision対応、既知の403原因・規約解釈・認証/attestation・
  provider側の履歴保持・Content-Typeは未解明のまま引き継ぐ。

### 次に確認したいこと

- 次の実装段階で、appの許可記録と実際のtab/documentを照合し、既存kernel経由のreadだけを接続する。
  今回の契約モデルを実gatewayのテストへ適用し、同時受付・保存失敗・失効を実装に対して確認する。
- 今回はローカルcommitまで。アプリ起動・ブラウザ操作・実送信・pushは行わない。

## 2026-11-24 — ビルドとElectron起動の確認（ソース変更なし）

### 分かったこと

- `/Users/atsu/chat-on-venice` でpwdと直近logを確認した。開始HEADは `00ce8fb2`、
  続く履歴は `6cc6823c` / `ffa8acac`。src/native/package.json/package-lock.jsonは変更していない。
- package scriptsでは `npm run build` がelectron-viteによるmain/preload/rendererのビルド、
  `npm run dev` が開発ビルドと起動。既存ビルドを直接起動する入口は `node_modules/.bin/electron .`。
  macOS DesktopのSwift/helper/dylib/Node addonは別の `npm run desktop:mac`。
- `npm ci --no-audit --no-fund` は終了コード0、678パッケージを導入した。
  Node v24.8.0 / npm 11.6.0で、一部のdev依存にNode 24.15.0以上等を要求するEBADENGINE警告と
  deprecated警告が出たが、導入は成功した。lockfileは変更していない。
- `npm run build` は終了コード0で完了した。Swift/Node addonのビルドはこのscriptからは実行されず、
  今回 `desktop:mac` は実行していない。nativeのコンパイル成否は未検証。
- 通常版 `/Applications/Chat On Steroids.app` が既に8765を使用していたため、別のuser-data-dirで
  今回のビルドを起動した。コマンドは
  `env -u ELECTRON_RUN_AS_NODE CLF_DEBUG=1 ./node_modules/.bin/electron . --user-data-dir=/Users/atsu/chat-on-venice/outputs/build-startup-check-20261124/runtime`。
  検証用Electronは8766で待ち受け、window loaded / renderer state readyを記録した。usableまで10.11秒。
- 実ウィンドウのセットアップ画面をaccessibility treeとスクリーンショットで確認した。
  起動時のエラーダイアログはなく、dialog surfacesは空。npm/build/startupログにエラーはなかった。
- `curl -s http://127.0.0.1:8766/hello` の実応答は
  `{"app":"chat-on-steroids","version":"2.1.54","bridge":15,"compatible":null,"paired":false,"disconnected":false}`。
  独立した新規プロファイルの検証用アプリは未ペアリング。通常版8765は同じapp/version/protocolで `paired:true`。
  pair操作や拡張の接続先変更は行っていない。
- Xcode 26.5（17F42）、CommandLineToolsディレクトリ、Apple Swift 6.3.2が存在する。
  選択中のDeveloper directoryは `/Applications/Xcode.app/Contents/Developer`。
- 結果を報告後、今回のElectronだけを通常終了した。shutdown sequence completeと8766のlistener消失を確認し、
  通常版のプロセスと8765のpaired:trueは維持された。
- 完全なログと画面はGit除外の `outputs/build-startup-check-20261124/` に保存した。
  今回の証拠はローカルビルド・起動画面・loopbackのhello応答で、Veniceへの送信や新しい通信record番号はない。

### 不明なこと

- 今回のビルドと通常拡張との実ペアリング、native Desktopのコンパイル/実操作は未検証。
  `/hello` のpairedは保存済みのpairing情報の有無であり、現在の拡張との疎通完了までは示さない。
- 既知のVenice private endpointや認証等の未解明事項は今回の調査対象外として引き継ぐ。

### 次に確認したいこと

- ビルド・GUI起動・bridge応答の確認は完了。native Desktopが必要な段階では、別scriptのビルドを確認する。
- 上記の実測結果を記録し、追加指示に基づいて本findingsのみローカルcommitする。
  ビルド・起動の再実行、Veniceへの送信、pushは行わない。

## 2026-11-24 — POST /venice/tools と core/read の縦接続

### 分かったこと

- `pwd` と直近3 commitを確認した。開始HEADは `13f9929a`、続く履歴は `00ce8fb2` / `6cc6823c`。
  AGENTS.mdのElectron統合範囲と採用A案に従い、readだけを実装した。
- `venice-tool-gateway.ts` がcall IDを最初のawait前に予約し、既存durable storeで受付を副作用前に保存する。
  同一要求は進行中の処理または保存結果に合流し、別payload/所有者の同じIDは拒否する。
  受付・結果の保存失敗、再起動でpendingが残った場合はunknownとして再実行しない。
- `kernel.ts::invokeHostAdmitted` とcall-contextのoriginを追加した。既存read schema/handlerとsandboxを使い、
  read capability・read-only・canonical root・symlinkを検証する。grant外の暗黙Skill rootや別chatのcwdは持ち込まない。
  app許可済みのローカルsessionへ `host_admitted` として記録し、ChatGPTのrequest/conversation IDは捏造しない。
- POST `/venice/tools` は既存bearer/protocol/Origin検証の内側に追加した。browser IDは既存header、
  tab/document IDはbackgroundのChrome MessageSenderから取得してgrantと照合する。
- 一時IPCは `venice:debugGrant` の1本でgrant/revokeを扱う。development・非packaged・app main frameだけを許可する。
  session IDと既存承認root、Chromeから取得したsenderを受け取り、appがrun IDを発行する。承認UIやroot追加機能は作らない。
- `executeTool('core/read', args)` は既存の `{ok:true,result}` / `{ok:false,error}` を維持する。
  transport失敗/pending時は同じcall IDで1回だけ再取得し、unknownでは新しい実行を始めない。
  他のブラウザtoolは従来経路のまま。shell・patch・find・Desktopは公開せず、desktopUnattributedも有効化しない。
- 通常アプリを終了し、`CLF_BRIDGE_PORTS=8766 npm run dev` にElectronの専用user-data-dir引数を加えて起動した。
  source extensionを読み込んだ隔離Chrome for Testingの実VeniceページとElectron rendererのConsoleから確認した。
  `ELECTRON_CLI_ARGS`環境変数はCLIに上書きされたため、最終起動は `npm run dev -- -- --user-data-dir=...` を用いた。
- 許可rootの小さい合成ファイルから `VENICE_LOCAL_READ_OK` と本文が返った。
  別の承認rootだがgrant外のファイルは拒否され、その本文は返らなかった。
  同じcall IDを2回送ると同一結果となり、該当IDのdurable台帳は1レコードだった。
  debug IPCでrevoke後、新しいcall IDは `RUN_REVOKED` で拒否された。
- 実測時の `/hello` はapp `chat-on-steroids`、version `2.1.54`、bridge protocol `15`、paired:true。
  実測用grantは失効済み。開発アプリは8766で稼働し、通常アプリは終了したままにする。
- 型チェックとnode --checkが成功した。gateway実装テスト9件、既存モデル/隣接workspaceテスト、
  拡張の従来33件＋local read 5件、関連MCP/IPC/identity/shieldテストが成功した。
  production/packaged/別sender/iframeからのdebug IPC拒否も検証した。
- `npm run verify` を実行した。最初の全体結果は530ファイル中507成功・4失敗・19skip、
  テストは12,742成功・4失敗・194skipだった。新IPCの大文字error codeによるi18n失敗1件は
  既存規約のsnake_case codeへ修正し、i18n/IPC 262件と型チェックを再実行して成功した。
- 残る3件は `extension-i18n.test.ts`（先頭ISOLATED script）、`extension-popup.test.ts`（manifest名）、
  `firefox-extension-package.test.ts`（既存venice-panel.jsのinnerHTML）。失敗対象のmanifest/panelと当該testは
  HEADから無変更であることを確認した。今回のread接続では変更しない。
- 生ログ・Console結果・再現用scriptはGit除外の `outputs/venice-read-live/` に保存した。
  実行したのはConsoleのlocal toolだけで、runTask/sendViaUiは呼んでいない。モデルへの送信・pushはしない。
  根拠は実装テストと上記のConsole/台帳。新しいVenice推論通信のrecord番号はない。

### 不明なこと

- 全体verifyは残る既存3件のためgreenではなく、後続のcomputer/mcp-shutdown単独phaseは実行されていない。
- debug grantとパネルのStop/完了の自動連動、正式な承認UI、provider sessionの全面統合、画像/書込/shell/Desktopは未実装。
  現段階の失効は明示revoke・Disconnect・app終了。別documentは以前のrun設定を継承しない。
- 既知のprivate endpointの403、規約解釈、認証/attestation、provider側の履歴保持、Content-Typeは未解明のまま引き継ぐ。

### 次に確認したいこと

- read接続の確認は完了。使用手順・一時IPC・sender指定・失効と現在の制限は統合計画§10を参照する。
- 全体verifyの既存3件を解消する作業は別途扱う。今回のcommitにはread接続と関連テスト・文書だけを含める。

## 2026-11-24 — モデル経由のcore/read E2E

### 分かったこと

- `/Users/atsu/chat-on-venice` でpwdと直近3 commitを確認した。開始HEADは `dc684ae0`、
  続く履歴は `13f9929a` / `00ce8fb2`。8766の既存開発アプリを再起動せずに使った。
- `/tmp/venice-e2e/note.txt` を新規作成し、UTF-8で「青い傘と赤い椅子」と改行を保存した（25 bytes）。
  アプリの既存フォルダー承認UIからこのディレクトリだけを追加した。
  macOSのcanonical pathは `/private/tmp/venice-e2e`、named rootは `/venice-e2e`。
- 通常ChromeのVeniceタブは最初は旧拡張で、localIdentity/core/readが未ロードだった。
  ユーザーが開発拡張を再読み込みし、対象タブの更新後に両関数の存在を確認した。
  Electron DevToolsの貼り付け保護もユーザーが解除した。
- Chrome MessageSenderの実browser/tab/documentをlocalIdentityから取得し、Electron Consoleの
  `api.debugVeniceGrant` で上記rootだけ・core/readだけのgrantを発行した。
  appが返したrunIdを同じタブのsetLocalRunに設定した。認証情報・run/session/document IDはcommitしない。
- VeniceタブのConsoleからrunTaskを1回だけ呼んだ。指示は
  「/tmp/venice-e2e/note.txt を read して、書かれている内容だけを報告してください。」、maxStepsは5。
  本文や期待する回答は指示に含めず、ツールの代行呼び出しや合成モデル応答は使わなかった。
- 2026-11-24 01:46:56–01:47:02 JSTに成功した。返り値は次のとおり。

  ```json
  {"summary":"青い傘と赤い椅子","steps":[{"name":"core/read","ok":true},{"name":"done","ok":true}]}
  ```

- 根拠の通信recordは、このタブの今回のrecon記録 #1 / #2。どちらもUI自身が送ったPOSTでHTTP 200、
  response.completedまで取得した。#1のモデル応答はcore/readと `paths:["/tmp/venice-e2e/note.txt"]`、
  #2は上記done。SSE内model_idは `deepseek-v4-1-flash-uncensored`。
  private endpointへのfetch再現・認証ヘッダ追加・追加のモデル試行は行っていない。
- gatewayの永続台帳 `outputs/venice-read-live/runtime/state/venice-tools.json` は全体6→7レコード。
  今回runのレコードは1件で、core/read、指定path、state:completed、本文の一致を確認した。
  対応するローカルsessionのtool_callも1件で、attribution:host_admitted、outcome:ok、durationMs:23だった。
- app.logの該当行は `tool read (1 target(s), 0 failed)` と `tool read ok in 23 ms`。
  後者は同時刻に2行ある。kernelと既存read handlerのguardがそれぞれ出すログで、
  read回数は上記のgateway台帳1件とsession記録1件で照合した。
- 検証後にdebug IPCのrevokeが `{"ok":true,"data":{"revoked":true}}` を返した。
  reconの記録も停止した。開発アプリは8766で稼働を維持し、helloはbridge:15 / paired:true。
  テスト用rootとファイルは残した。
- Console結果・gateway台帳の該当行・画面はGit除外の `outputs/venice-read-live/model-e2e-*` と
  `model-e2e.jpg` に保存した。変更は文書だけで、src/・拡張のコード変更はない。

### 不明なこと

- 今回確認したのは既存Veniceタブでの単発readだけ。grantとパネルStopの自動連動、正式承認UI、
  shell・書込・Desktopの未実装状態は変わらない。既存verifyの3件も今回の実測では再実行していない。
- private endpoint直叩きの403原因、規約解釈、認証/attestation、provider側の履歴保持、
  既知のContent-Type問題は未解明のまま引き継ぐ。

### 次に確認したいこと

- モデル→拡張→gateway→kernel/read→モデルの1往復は確認完了。次の機能追加は別タスクとする。
  今回はこの事実をローカルcommitし、pushしない。


## 2026-11-24 — grant要求・承認UIとrun失効

### 分かったこと

- pwdと直近3 commitを確認した。開始HEADは `26188ebf`、続く履歴は `dc684ae0` / `13f9929a`。
  AGENTS.mdのElectron統合範囲と統合計画に従った。
- POST `/venice/grant/request`、`/venice/grant/revoke`、`/venice/grant/document` を既存認証の内側に追加した。
  readだけを受理し、senderはbackgroundの実Chrome情報、session/projectはapp情報で確定する。
  gatewayが保留一覧・期限・許可・取消を所有し、固定IPCがrendererへ通知する。
- 見出しと本文は計画§9の指定をそのまま使った。既存plugin-dialogのmodal・配色・ボタンを再利用し、
  拒否に初期focus、未選択の許可はdisabled、Escapeは拒否とした。HTML様の指示やpathもtextContentで表示する。
- フォルダはネイティブpickerから選択し、既存sandboxでcanonical化する。選択したRoot snapshotはrunだけの権限で、
  configの承認rootへは追加しない。grantをvenice-grants.jsonに保存してからrunIdを返し、再起動時の権限として復元しない。
- パネルは承認前にモデルへ送信しない。拒否理由をステップ欄に表示し、実行中/完了後もrunIdを保持する。
  Stop、脳documentの変更/再読み込み、app終了で失効する。Stopは保留HTTPの待ちqueueに入れない。
- 稼働中のelectron-vite devはmain/preloadを自動更新しなかったため、ユーザーの追加承認を得て開発アプリだけを1回再起動した。
  同じ検証用profile・CLF_BRIDGE_PORTS=8766を維持した。通常アプリは起動していない。
  Chromeの開発拡張はユーザーが再読み込みし、対象Veniceタブを更新した。
- 実測用に `outputs/venice-read-live/grant-ui-root/note.txt` へ「青い傘と赤い椅子」と改行を保存した。
  このrootは全体configに存在しない。パネルから絶対pathのread指示、maxSteps:5で実行した。
- 承認ダイアログと未選択時のdisabledを実画面で確認した。操作ツールのnativeクリックがタイムアウトしたため、
  ユーザーにフォルダ選択と許可を依頼した。その後、実台帳とパネルで許可・成功を確認した。
  途中で「時間切れ」と報告した判断は誤りで、実際には同じrunが成功していた。モデル実行を再試行していない。
- 02:09 JSTの結果は `core/read / ok:true`、`done / ok:true`、summary「青い傘と赤い椅子」。
  今回reconの通信record #1 / #2はどちらもHTTP 200、complete:true。
  gatewayのcompleted記録1件とhost_admittedのsession tool_call 1件を照合した。
- 完了後にパネルの停止を実行し、「失効済み」でもrunIdが保持されることを確認した。
  同じrunIdを保持したまま新しいcallIdでreadすると `ok:false / RUN_REVOKED`。
  保存grantはactive:false、configured:falseで、configに当該rootが追加されていないことも確認した。
- 追加の表示確認用requestはrunTaskを起動せず、承認ダイアログの画面だけを保存して取消した。
  reconを停止し、保留画面も閉じた。開発アプリは8766で稼働中。既知の2.1.54 / bridge:15 / paired:trueを維持する。
- 型チェック、build、拡張4ファイルのnode --checkが成功した。
  gateway14件、renderer承認UI2件、IPC252件、i18n11件と、拡張の関連53件が成功した。
  未選択拒否・保存完了前のID非公開・別sender拒否・遅延保存中のreload・shutdown・選択rootの実kernel readを含む。
- 生IDを含むConsole結果、台帳の該当行、画面、build/testログはGit除外の `outputs/venice-read-live/grant-*` に保存した。
  src/rendererの日本語文言は指定どおり。shellの許可やdesktopUnattributedの有効化は行っていない。

### 不明なこと

- 他言語での新ダイアログ文言は当時未対応だったが、下記の回帰修正で対応済み。shell・書込・Desktop、画像、provider sessionの全面統合はこの実装の対象外。
- この時点では全体verifyを再実行していなかった。extension-i18n / extension-popup / FirefoxのinnerHTMLは、下記の回帰修正でVenice追加箇所の問題と確認し、解消した。
- private endpointの403原因、規約解釈、認証/attestation、provider側の履歴保持、Content-Typeは未解明のまま引き継ぐ。

### 次に確認したいこと

- パネルの承認→read→Stop→同じrunIdで拒否、まで確認完了。現行手順と期限・保存/失効の意味は統合計画§11を参照。
  今回のコード・関連テスト・文書をローカルcommitする。pushしない。


## 2026-11-24 — Node 22でのVenice追加ハンクの回帰修正

### 分かったこと

- 作業先は `/Users/atsu/chat-on-venice`。開始HEADは `e127d93b`、作業ツリーはcleanだった。
  Volta経由の実行値はNode `22.23.5` / npm `10.9.9`。Node固定設定は変更していない。
- 指定8ファイルの初回実行は7ファイル失敗、22テスト失敗 / 839成功、未処理エラー112件だった。
  `renderer-timeline.part1` のassertは通ったが、初期承認一覧のnullを `pending[0]` として読むエラーが出ていた。
- ブラウザ入力保守の同じ14件とtimelineの同じnull参照エラー112件を、最初の3回の指定8本で連続確認した。
  その3回が終わるまで、この2つの挙動は変更しなかった。フレークとして扱わず、追加ハンクを修正した。
- manifestのnameを `__MSG_extension_name__` に戻し、13言語の拡張カタログの値を
  `Chat On Venice (dev)` にした。既存ChatGPTのcontent_scriptsを先に保ち、i18n helperの順序を復元した。
  Venice bridgeは既存の専用ISOLATED登録を維持し、不要なresource登録は追加していない。
- パネルのstyleと全要素を `createElement` / `append` / `replaceChildren` で組み立てるようにした。
  CSS、ID、属性、入力値、実行・停止・折り畳みの契約は維持した。
- backgroundの新しいトップレベルイベント登録が、既存診断コードの抽出範囲と、最初のtab更新listenerの境界を変えていた。
  Veniceの登録は既存listenerの後に同期bootstrapし、独立したbridge入口からも同じ一度限りの登録を使う。
  上流の診断・ブラウザ入力処理の本体は変更していない。MV3中断後の失効を含む既存bridgeテストも成功した。
- ネイティブpickerは既存の `dialogLabel('Choose folders')` に統一し、titleとmacOSのmessageを両方設定する。
  MAIN_TEXTSとrendererの既存publisherにも同じキーを追加した。
- 承認画面の14種類の文言を12言語の全アプリカタログへ登録した。
  HTMLの既存日本語と独立したdialog入口の契約を保ちつつ、`data-i18n` の英語sourceを既存 `t()` / `ui()` で翻訳する。
  カタログには英語sourceと保持した日本語fallbackの両方を登録し、既存のキー・値は変更していない。
  日本語の見出し・本文・ボタン・エラー値は元の文言どおり。shellの許可は追加していない。
- 初期承認一覧は配列の応答だけをpaintし、一覧が提供されないnullで既存rendererを壊さないようにした。
  不明な応答から許可を作ったり、toolを実行したりはしない。
- 最終ソースで指定8ファイルは **8 passed / 861 tests passed / 失敗0**。
  追加の既存Venice bridge・grant・read・panelテスト38件、独立dialogテスト2件、型チェックも成功した。
- 指定8本が成功してから、全体の `npm test` を**1回だけ**実行した。終了コード0、390.61秒。
  **513ファイル成功 / 20スキップ、12,762テスト成功 / 218スキップ、失敗0**。
  テストの削除、skip追加、assert変更、その他test配下の変更はない。
- インストール済みChromeのheadless描画で、パネルを1280px/light・390px/darkで確認した。
  MAIN/ISOLATEDを分け、合成の実行・step・完了・停止・折り畳み、安全な文字列表示、CSS隔離、axe違反0件を確認した。
  承認画面も実ソースから描画し、日本語の指定文言、ドイツ語、フォルダ未選択拒否、選択後の許可、Escape拒否を確認した。
  全通信はローカル応答またはabortで、Veniceへの実送信は0回。通信record numberはない。
- 各回のログと画面はGit除外の `outputs/venice-test-repairs-20261124/` に保存した。
  ソース修正は `6557070c` / `a4c75e3a` / `8e262b3a` に分けてローカルcommitした。pushはしていない。

### 不明なこと

- 今回の画面確認は合成応答で行った。稼働中の開発アプリ・拡張の再起動や再読み込み、
  実Veniceでのモデル送信、ネイティブpickerの再操作、build、verify一式は実施していない。
- private endpointの403原因、規約解釈、認証/attestation、provider側の履歴保持、Content-Typeは未解明のまま引き継ぐ。

### 次に確認したいこと

- 今回の指定8本と全体テストの回帰修正は完了。progressのタスクには進んでいない。


## 2026-11-24 — core/apply_patchと独立write scope

### 分かったこと

- `/Users/atsu/chat-on-venice` でNode `22.23.5` を確認してから、`d548d00e` を基点に
  `codex/venice-apply-patch` を作成した。キューは `venice-progress.md` に0〜11の順で保存した。
- read grantの値と既定は維持した。appの承認画面で「書き込みも許可する」を明示チェックした場合だけ、
  mainが `write:true` と `core/apply_patch` のallowlistを保存する。ページからwriteを自己申告する入口は追加していない。
  チェックは未選択が既定で、別の承認要求へ持ち越さない。shell・Desktopの権限は含めない。
- `/venice/tools` → host-admitted kernel → 既存apply_patch handlerの接続を追加した。
  callIdの受付前予約・永続化・重複join・結果cache・unknownの再実行拒否は既存のまま。
  実ファイルの成功と、sessionへのhost_admitted記録1件、同一要求の再取得、失効後の新規拒否を確認した。
- パッチの基準はgrantの最初のroot。全対象とmove先を同じsandboxでcanonical化し、
  global configにあってもgrant外のroot、native/virtual path、traversal、外向きsymlinkを拒否した。
  root内の作成・更新・移動・削除、同じpathの連続操作も既存patch engineで成功した。
  native picker相当で選んだglobal config外のrun専用rootでも成功し、全体rootsは変更されなかった。
- read-onlyと個別create/edit/move/delete capabilityを保った。
  checkpointを待っている間の失効・Read-only化も、本適用直前の再検証で拒否され、ファイルは作られなかった。
- プレビューは同じgatewayの `{preview:true}` で受け、同じgrant・sender・root・schemaの検証を通す。
  write/remove/mkdirをメモリoverlayに向けた既存patch engineからunified diffを生成する。
  プレビュー時に実ファイル・checkpoint・canonical実行記録は作らず、read capabilityとshieldも適用する。
  プレビュー取得後の本適用は同一callId・tool・argsで送り、そこで既存の受付ledgerを使う。
- パネルは差分をtextContentで実行ステップ欄へ挿入し、自動の表示通知後に本適用する。
  長い差分は先頭8行・最大1,200文字と未展開の全文detailsに分けた。適用ごとの確認ボタンは増やしていない。
  展開、横スクロール、キーボードfocusを確認し、最初のaxe確認で見つかったスクロール領域のfocus不足を修正した。
- writeの2つの文言を全12アプリカタログに、差分の2つのラベルを全13拡張カタログに追加した。
  既存の翻訳キー・値と、read承認の日本語文言は維持した。
- 追加テストは3ファイル・15件で、指定の未許可拒否、root外拒否、root内成功、同一callId、失効、差分の生成・折り畳み、
  全カタログ登録を含む。既存テストの変更・削除・skip追加・assert変更はない。
- 関連6ファイルの295テスト、既存agent/bridge/panel/read/grantの53テストが成功した。
  headless Chromeで既存MAIN/ISOLATED bridge、承認の既定readと明示write、日本語・ドイツ語、
  適用前のsafe text表示、全文の折り畳み、1280px/light・390px/dark、axe違反0件を確認した。
  モデル応答は合成で、全リクエストをローカル応答またはabortにし、実Venice送信は0回。通信record numberはない。
- 全体 `npm test` は**1回だけ**実行し、終了コード1、690.03秒。
  **515ファイル成功 / 1失敗 / 20スキップ、12,776テスト成功 / 1失敗 / 218スキップ**だった。
  追加15テストは全件成功。失敗は既存 `codex-runtime-parity.test.ts:571` のPTYケースのみ。
  terminateProcess自体のassertは通り、最初のexec応答がprocessId:nullでなくPIDだったため、子プロセス終了のassert前に失敗した。
- そのファイルだけを単独再実行すると、終了コード0、**19成功 / 3スキップ**だった。
  当該テストと、それが直接使うunified-exec / shellの実装はこのブランチで変更していない。
- 最終の `npm run typecheck` と `npm run build` はともに終了コード0。
  ソース実装は `c3137481`、承認UI・パネル・i18n・画面チェックは `063e6cb9` にローカルcommitした。
  ログ・画面はGit除外の `outputs/venice-apply-patch/` に保存した。push・実Venice送信・アプリ再起動操作はしていない。

### 不明なこと

- 全体実行時だけ出たPTYの応答差の原因は未確定。並列負荷下のタイミング依存が疑われるが、全体グリーンは確認できていない。
- 差分は表示時点のsnapshotで、別プロセスへの編集lockは取らない。本適用時に既存patch検証をやり直す。
  プレビューのUTF-8上限は1,000,000 bytesで、超過は明示拒否する。全文を黙って切り詰めて適用しない。
- この段階では実Veniceモデルによるwrite E2Eは実施していない。ユーザー指定の合成・headless検証まで。

### 次に確認したいこと

- 実装と個別検証は済んだが、必須の全体テストに1失敗があるためprogressの3は**保留**にした。
  ユーザーによる追加全体実行の許可、または当該失敗の扱いの判断が必要。既存exec処理をこのタスクで変更して埋め合わせない。
  4以降には着手していない。


## 2026-11-24 — apply_patch 完了とPTYフレークの切り分け

### 分かったこと

- 全体テスト1回目で既存PTYテスト1件が失敗し、そのファイルの単独実行では成功した。
- 追試結果（ユーザー確認済み）：全体をもう1回実行して **516 passed / 20 skipped / 0 failed**。
  該当ファイルの単独実行も成功し、`test/unified-exec-output-stream.test.ts` の単独実行も成功している。
- 全体再実行と単独実行で再現せず、フレークと判断した。
- apply_patchの追加15テスト・型チェック・build・headless画面確認は成功済み。
  実装とテストは変更していない。
- `venice-progress.md` の3を完了に更新した。根拠commitは `c3137481`, `063e6cb9`。

### 不明なこと

- 実Venice送信は未実施。

### 次に確認したいこと

- 次は4のexec_command。今回は着手していない。


## 2026-11-24 — exec_commandのrun所有・独立shell同意・分離出力

### 分かったこと

- Node `v22.23.5`を確認し、クリーンな`158d68c1`から`codex/venice-exec`を作成した。
  実装の根拠commitは`eba8035a`（gateway / kernel / managerの任意observerとrun所有）、
  `969752ce`（独立同意 / i18n / パネル出力）、`ab7dd7a8`（観測のshieldとmask後の上限）、
  `0c3fb4fd`（既存のドイツ語du表記に統一）。
- read・write・shellは独立し、shellは明示同意がなければ省略される既定OFFのフラグ。
  チェックなしの既存read応答・write応答の引数/payloadを維持した。
  日本語の項目名は「コマンドの実行も許可する」。警告は
  「あなたの権限でコマンドを実行できます。選択したフォルダー内に隔離されず、その外のファイルやネットワークにもアクセスできます。」。
- 実execは既存handlerのcwd解決、canonical / symlink検証、command policy、shell正規化を通す。
  cwdの既定はgrant先頭root。read/writeの承認だけではexec不可、shell承認だけではpatch不可。
  stdout/stderrの分離のため単一cmdのpipeモードを使い、Veniceではtty:trueとcmdsを拒否する。
  通常CoSのTTY・batch・出力仕様は変えない。
- spawn待ちを含めrunごと3本まで。既存managerの生存期間をrunの所有者に登録し、
  revoke・Stop・app終了でそのrunの生存プロセスツリーを終了する。
  一時フォルダー内の実プロセスで子プロセスkillと別runの生存を確認した。
  元のcallIdの再取得は再実行せず、失効後も元の認証済み所有者に限って確定済み応答を返す。
- waitはyield_time_msで既定10,000ms・最大30,000ms。時間切れでkillせずprocessIdを返す。
  戻り値はprocessId・exitCode・stdout / stderrとoutput、running、truncated、omittedBytesを含む。
  同一要求の観測は同じgatewayのoutput:true分岐でsender / run / callId / tool / argsを検証する。
  追加のtool実行やstdin送信はしない。
- 出力はプロセスごとに合計64KiBの先頭を保持し、末尾を省略する。観測と確定応答の両方に
  既存の全体/プロジェクト設定のsecrets shieldを適用し、maskで増えた表示も64KiBへ収める。
  パネルはtextContentを使い、stdout / stderrを分け、改行・横スクロール・省略表示を保つ。
  yield後・モデルdone後も観測を続け、Stopまたは新runで止める。
- 追加テストは20件成功。最終の対象実行は103成功 / 0失敗
  （`outputs/venice-exec/final-targeted.log`、追加20件 + renderer-i18n 83件）。
  関連gateway / patch / secrets-shieldも112件成功（`output-shield-final.log`）。
- 全体テストは1回実行し、ファイル517成功 / 2失敗 / 20スキップ、
  テスト12,794成功 / 3失敗 / 218スキップ（`full-test.log`）。
  ドイツ語敬称は単独でも再現したため今回の翻訳を修正し、既存テスト83件の成功で確認した。
  execのshield / 上限2件は単独で再現せず、該当15件が全て成功した（`full-failures-isolated.log` / `final-targeted.log`）。
  全体実行中にその実装を補修しており、旧変換キャッシュや読込時点が影響した可能性はあるが原因は未特定。
  ユーザー指定の単独切り分けに従い非再現失敗として記録し、全体の追加再実行はしていない。
  全体0 failedと読み替えない。
- 既存の補助CJSは68成功 / 2失敗（`browser-regression.log`）。
  `venice-input.test.cjs`のactivate検査は初期localDocument通知を先頭のactivateと期待して失敗し、
  CONTRACT検査は既存core/readのスラッシュを正規表現が許容せず失敗する。
  `158d68c1`の該当ソースをoutputs内に展開して同じ2件の失敗を確認した（`baseline-input.log`）。
  今回の差分に起因するものではなく、既存テストは変更・skip・緩和していない。
- 最終`npm run typecheck`・`npm run build`は終了コード0。
  headlessは`node test/venice-exec.visual.cjs`で成功。既存CSS / i18nとMAIN / ISOLATEDを実行し、
  独立したshellチェック、日本語警告、ja/de、PC/モバイル、stream表示、改行、横スクロール、
  HTMLを解釈しない出力、省略、yield後の観測継続、Stopを確認した。axe違反0・pageerror 0。
  画像は`outputs/venice-exec/`。全てのブラウザ通信はローカル合成応答またはabortであり、実Venice送信recordはない。

### 不明なこと

- 実Veniceへの送信・モデル選択・実モデルがexecを選んだ場合の動作は未検証（今回の指定どおり未送信）。
- 全体実行でのexec 2件の非再現失敗について、変換キャッシュ/読込時点を含む正確な原因は未特定。
  単独実行の成功を全体実行の成功とは扱わない。
- 既存のprivate endpoint 403・attestation・規約解釈・サーバ履歴保持等は未解明のまま引き継ぐ。
  認証回避調査やprivate endpointの再送は実施していない。

### 次に確認したいこと

- 5のwrite_stdin。今回のrun所有者とprocessIdを再利用してpoll / stdinを接続し、別run・失効後の継続を拒否する。
  現行pipeは既存managerのstdin-closed契約を保つ。非空入力と空入力pollを区別して実装・検証する。
- 補助CJSの既存2件は、初期通知とcore名前空間を含む現行契約に対するテスト更新が別途必要。
  今回は既存テスト変更禁止のため、そのまま記録した。


## 2026-11-24 — ja/enを必須にし、他言語の不足キーを英語へフォールバック

### 分かったこと

- `codex/venice-exec`の`e4800747`から作業し、Node `v22.23.5`をVolta経由で使用した。
- rendererには英語sourceへ戻す経路があったが、明示的なenカタログはなかった。
  `src/renderer/locales/en.json`を追加し、英語source・既存の日本語キー18件の英訳・英語単数形84件を含む4,110件を登録した。
  ja.jsonの既存日本語キーは全て登録済みで、既存の他言語カタログは変更・削除していない。
- rendererの`t()` / `ui()`は選択言語 → en → sourceキーの順で解決する。
  `tn()`の未翻訳分には英語の複数形規則を使い、Russian 21 / Japanese 1でも英語fallbackの数を誤らない。
- 拡張は従来、アプリ指定言語でキーが欠けるとChromeの別言語へ戻ることがあった。
  既存i18nヘルパーで英語カタログを保持し、キー単位・カタログ全体の欠落とも英語へ戻すようにした。
  英語も無ければキーを返す。既存の明示的な英語fallback引数、placeholder、アプリ未指定時のChrome言語は維持した。
- mainのtray / 通知 / native dialogは既存どおりrendererから訳を受け取り、未受信・未登録時は英語sourceを使う。
  enカタログがMAIN_TEXTSの英語sourceと一致することもテストで確認した。
- カタログの必須対象をja / enに変更した。renderer / extension / main-textsの完全性検査と、
  同じ全言語必須方針を使っていたVenice承認・tool title・pet・Goal・Scheduled・Linux警告の検査を揃えた。
  テスト宣言は削除せず、既存の他言語の表示・言語選択・動的UI保持の回帰検査も残した。
- 追加8テストは、選択言語優先、英語fallback、双方にないキー、引数・draft・既存値の保持、
  日本語キーの英語source対応、欠落時の英語複数形、拡張page / content scriptでの欠落を確認した。
- 全体`npm test`は実装とテストを固定して1回実行し、終了コード0。
  **520 passed / 0 failed / 20 skipped**（ファイル）、**12,806 passed / 0 failed / 218 skipped**（テスト）。
  根拠: `outputs/venice-i18n/full-test.log` / `full-test.exit`。
- `npm run typecheck`も終了コード0（`outputs/venice-i18n/typecheck.log`）。
  headless Chromeでは既存のrenderer / i18n / CSSを実行し、日本語・英語・不足キーのある合成ロシア語カタログを確認した。
  既存ロシア語訳は残り、不足したshellラベル・警告だけが英語になる。checkboxとdraftを保持し、PC / モバイルでも表示できた。
  根拠: `outputs/venice-i18n/headless.log`と同フォルダーの画像。外部通信は全てローカル応答またはabortで、実Venice送信はない。

### 不明なこと

- 次の2.1.55取り込み時に、上流のi18n経路へどの差分が入るかは未確認。
  今回は上流取得・マージを実行していない。

### 次に確認したいこと

- 5のwrite_stdinに進む前に、2.1.55が出ていれば先にマージする。
  言語方針は今回決定済みで、以後の必須カタログはja / en。`docs/venice-i18n-decision.md`を参照する。


## 2026-11-24 — attestation輸送の保留と独立した入力修正

### 分かったこと

- `ec2fc746`から`codex/venice-attestation`を作成し、Node `v22.23.5`をVoltaで確認した。
- 指定のPROTOCOL.md §1・§2を読んだ。同文書は未公開エンドポイントのreverse engineeringによる実装を説明している。
  参考: https://github.com/CanArslanDev/opencode-venice-web/blob/main/docs/PROTOCOL.md
- ユーザーはADRの旧停止判断を上書きする追加輸送を要求した。
  サービスによるプログラム利用拒否の403記録に対し、認証・attestationを再現して通す実装と、
  401/403後の別経路への自動再送は実装していない。4.5は保留とし、採用済み・完了とは扱わない。
- 独立した要求7・8は`1ee5c67a`で実装した。tool resultの文字列値はJSON化前にNULを空白へ置換し、
  指示も同様に処理する。元のtool resultや文字列としてのバックスラッシュ表記は保持する。
  tool / done以外の応答は、元の指示とtool resultを保持して1回だけ実行・JSON形式を促し、2回連続なら終了する。
- 追加7件と既存パネル5件が成功（`outputs/venice-agent-input/tests.log`）。
  既存agentのCJS15件も成功（`agent-regression.log`）。型チェックも成功（`typecheck.log`）。
  既存テストは変更・削除・skip・assert緩和していない。
- 新しいfetch輸送、トークン取得、attestation mint、認証失敗からの自動再送は追加していない。
  read / write / exec等の実装と許可は変更していない。実Venice送信はなく、通信record番号もない。
  Console手順は送信しない入力整形の確認だけを`docs/venice-attestation-status.md`に記載した。

### 不明なこと

- 既存403の原因や、参考実装の方式がVeniceから自動利用を許可されているかは未確認。
  稼働報告を利用許可とは扱わない。認証情報の取得やprivate endpointの再送による確認は実施していない。

### 次に確認したいこと

- 輸送追加は正式に利用できる連携経路を使う設計として扱う。公開APIへの変更は別途の実装範囲とする。
- 4.5の保留は輸送追加に限る。5のwrite_stdinは未着手のまま維持する。


## 2026-11-24 — core/findのread権限接続と結果表示

### 分かったこと

- `795216fb`を基点に`codex/venice-find`で実装した。NodeはVoltaの`v22.23.5`。
  根拠commitは`72b6daea`（gateway / kernel / 検索結果）と`78d02537`（承認・パネル・追加検証）。
- 新しいパネルは`tools: ['core/read', 'core/find']`を要求し、appに読み取りと検索を明示する。
  旧`['core/read']`の要求・grantは引き続き受け付け、旧grantへfindを自動追加しない。
  findの実行にはreadとfindの両方が必要。write / shellの同意は不要で、既定OFFを保つ。
- Veniceのregistrarだけfindを明示的に登録し、既存find handlerのschema / search guardから既存search engineを呼ぶ。
  通常CoSでのfind / execの排他、name / 50件の既定、既存read / write / execの契約は変えていない。
  検索engine本体の`search.ts`も変更していない。
- Veniceのcontent検索はripgrepを使う。query / path等は既存の引数を使い、既定content / 200件、最大500件。
  path省略時はgrantの全root、相対pathは先頭rootを使い、全てのpathを既存resolverで検証する。
  別のglobally approved root、native path、traversal、外向きsymlinkは拒否し、配下の外向きlinkも走査しない。
- 上限+1件まで取得してから返す件数を制限する。実ファイルで200件ちょうどならtruncated:false、
  201件なら200件 / truncated:trueとなることを確認した。
  結果はmatches内のpath / line / text、count / limit / truncated / stoppedBecause / binaryPolicy。
  contentの抜粋は既存searchの最大300文字。明示nameモードはpathだけを返す。
- 明示binaryファイルにripgrepを使うと、NUL直前までの部分的なmatchが返る場合があることを実測した。
  Veniceの明示ファイル検索では既存の先頭8KiBのbinary判定を併用し、binaryを検索対象から除外する。
  UTF-16 BOM付きテキストはbinary扱いにせず、行番号とdecoded textを返す。
  nameモードではbinaryファイルの名前も対象にするためbinaryPolicyはnames-onlyとする。
- 出力NULは空白へ置換する。結果は既存のsecrets shield・host_admitted記録・callId台帳を通す。
  失効後の新規検索は拒否し、処理中に失効した結果も渡さない。再取得で検索を実行し直さない。
- パネルは結果をtextContentでまとめて描画する。改行・横スクロール・キーボード操作を保ち、0件と打ち切りを表示する。
  新しい承認scopeと出力ラベルは現在の方針どおりja / enへ登録した。
- 追加16件が全て成功（`outputs/venice-find/added-tests.log`）。実kernel / gateway / 認証HTTP、
  一時フォルダーと実ripgrepで権限拒否、root外、通常ヒット、0件、上限、NUL / binary / UTF-16、
  read-onlyでcommand無効、callId再取得、revoke、secrets shieldを確認した。既存テストは変更・削除・skip・緩和していない。
  既存ブラウザのCJS53件も成功（`browser-regression.log`）。
- 全体`npm test`は実装とテストを固定して1回実行し、終了コード0。
  **523 passed / 0 failed / 20 skipped**（ファイル）、**12,829 passed / 0 failed / 218 skipped**（テスト）。
  `npm run typecheck` / `npm run build`も終了コード0。根拠は同フォルダーの`full-test.log` / `full-test.exit` / `typecheck.log` / `build.log`。
- `node test/venice-find.visual.cjs`はheadless Chromeで成功。既存の承認UIとMAIN / ISOLATEDを実行し、
  read+findの明示、write / shell OFF、ja/enの表示、path / 行 / 抜粋、安全な文字列、NUL除去、打ち切り、
  横スクロール、PC / モバイル、axe違反0・pageerror 0を確認した。画像は`outputs/venice-find/`。
  ブラウザ通信はローカル合成応答またはabortで、実Venice送信recordはない。

### 不明なこと

- 実Veniceモデルがcore/findを選んで検索結果を利用する動作は未検証。モデル応答は合成値を使用した。
- private endpoint 403やattestation等の未解明事項は今回調査しておらず、4.5の保留を変更しない。

### 次に確認したいこと

- 残キューの5：write_stdin。execのrun所有者とprocessIdを使って継続を接続する。
  2.1.55が出ていれば先にマージする。7の履歴UIは引き続き未着手。

## 2026-11-24 — 開発用拡張の自動注入をVenice専用にする

### 分かったこと

- 通常CoSとの二重フックでChatGPTが固まるというユーザー報告を受け、開発用manifestの
  `content_scripts`から`https://chatgpt.com/*` / `https://chat.openai.com/*`だけを対象にした3登録を削除した。
  対象ホストがなくなる登録自体を外し、無効な空の`matches`は残していない。
  ChatGPT側は通常のChat On Steroidsが担い、開発用拡張の自動注入先はVeniceだけにする。
- VeniceのMAIN / document_start登録（`usage.js`を含む）とISOLATEDのbridge / panel登録は変更していない。
  `usage.js`のVenice分岐もそのまま残す。`background.js`と各スクリプト本体は変更していない。
  比較元`134a22e7`との構造比較で、`content_scripts`以外のmanifest全項目とVeniceの3登録が同一であることを確認した。
  name / version / host_permissionsも変更していない。
- ChatGPT自動注入を前提にした既存4テストファイルを開発用manifestの期待値へ合わせた。
  テストの削除やskipは行わず、palette本体やpopupのi18n読込順の検証も維持した。
- NodeはVoltaの`v22.23.5`。旧・新登録に含まれる12スクリプトの`node --check`が全て成功。
  manifest関連の既存5ファイル435テストと、Veniceの送信・bridge・panelの合成50テストは全て成功した。
  ログは`outputs/dev-extension-venice-only/targeted-test.log`と`venice-regression.log`。
- 全体`npm test`は1回実行し、終了コード0。
  **523 passed / 0 failed / 20 skipped**（ファイル）、**12,829 passed / 0 failed / 218 skipped**（テスト）。
  既存のskip数は変えていない。根拠は同フォルダーの`full-test.log`と`full-test.exit`。

### 不明なこと

- 実Chromeで通常CoSと併用した際のフリーズ解消は未検証。今回はmanifestと合成テストで検証した。
  programmatic injection等のbackground処理は、指示どおり変更していない。

### 次に確認したいこと

- Chromeで開発用拡張を再読み込みし、既に開いているChatGPTタブも再読み込みして旧注入を取り除く。
  通常CoSのChatGPT動作と、開発用拡張のVenice動作を確認する。

## 2026-11-24 — 開発版の表示名とferroアイコン

### 分かったこと

- Venice専用拡張の`81003931`を`codex/venice-exec`へno-ffでマージし、`5543094a`をpushした。
  その後`brand/dev-name`で表示上のブランドを変更した。
- メインウィンドウの初期タイトル、rendererのtitle、サイドバーとチャットヘッダの名前、
  トレイのツールチップ、ネイティブAboutのapplicationNameを`Chat On Venice (dev)`に統一した。
  rendererの既存t / ui経路とMAIN_TEXTSを使い、ja / enに同じ表示名を登録した。
  他言語は既存の英語フォールバックを使う。言語変更時はnative側のAboutとタイトルも更新する。
- `package.json` / lockfile / `electron-builder.yml`は変更していない。
  `productName`、`appId`、package名は内部の識別子として据え置き、app.setNameやuserDataの変更も行っていない。
  パッケージ版の既定保存先を動かさないためproductNameを維持する。devの保存先は別途
  `--user-data-dir`の明示パスで固定しており、productName据え置きとは独立した指定である。
  表示名で通常CoSとの見分けを付け、appIdは既存のnative識別を維持する。
- 新規の`artwork/app-icon-source.svg`は暗いティール`#123e42`の角丸四角と白いferroのオリジナルシルエット。
  六つの前歯・反対側の歯・上部の曲線を持つ形にした。rendererのi-markにも同じパスを使う。
  SVGからRGBA PNGを書き出し、既存の`npm run icon`でICO / PNG / BMPと拡張の4サイズを生成した。
  既存のPNG入力・mask / crop / resampleの流れと出力先は維持し、二色パレットだけを更新した。
  再生成手順は`artwork/README.md`に記載した。
- macOS開発起動時のDockには、チェックイン済みのsource PNGを設定する。
  無視対象のbuild画像の有無に起動を依存させない。packaged版のnativeアイコン選択や、トレイの状態ドットは変更していない。
- NodeはVoltaの`v22.23.5`。変更箇所のテスト5ファイル135件が成功し、最終変更後の追加6件も成功した。
  型チェックとbuild、変更したJSスクリプトの構文検査も成功した。
- 全体`npm test`は指定どおり1回実行し、**523 passed / 1 failed / 20 skipped**（ファイル）、
  **12,832 passed / 3 failed / 218 skipped**（テスト）。失敗は全て`window-lifecycle.test.ts`の
  darwin / win32 / linuxのconstructor切出し実行で、VMへ`mainText`が渡されていないReferenceErrorだった。
  同テストへ実際の`mainText`依存を渡し、既存assertは維持して新タイトルのassertも追加した。
  テストの削除・skip・assertの緩和は行っていない。全体実行のログは`outputs/dev-brand/full-test.log`。
  補完後は失敗ファイルを含む関連6ファイルを実行し、**152 passed / 0 failed**。
  根拠は`outputs/dev-brand/final-targeted-test.log`。
- headless Chromeで実rendererのHTML / CSS / i18nとローカルフォントを使い、英語・日本語、1280 / 800pxで検証した。
  表示名・折返し・検索ボタンの収まり・pageerror 0と、256 / 128 / 48 / 32 / 16pxアイコンを確認した。
  画面とログは`outputs/dev-brand/`。外部通信は遮断し、実Venice送信は行っていない。

### 不明なこと

- 起動中の開発アプリは再起動していないため、実nativeウィンドウ・About・トレイ・Dockの反映は未確認。
  native側は接続コード・翻訳契約のテストと型チェックで確認した。
- 全体実行は1回という指定を守り、VM依存補完後の全体再実行は行っていない。
  修正後は失敗ファイルと関連テストの対象実行で確認した。最終候補の全体0 failedという実行記録はない。

### 次に確認したいこと

- 次の開発アプリ再起動時に、ウィンドウ・About・トレイの表示名とDockアイコンを確認する。
  `productName` / `appId`を使うアプリメニューやインストール名などは、今回の表示名変更の対象外。

## 2026-11-24 — dev/prodの表示名分離と再検証

### 分かったこと

- 前commit`ba4ecfbe`は表示名が固定されており、パッケージ版にも`(dev)`が出る実装だった。
  `src/main/app-brand.ts`の1箇所で`app.isPackaged`を判定するよう変更した。
  開発版は`Chat On Venice (dev)`、パッケージ版は`Chat On Venice`。
  nativeのタイトル・About・トレイは同じmain所有のキーを使う。
- mainの既存AppState IPCに表示キーを追加し、rendererは渡されたキーをt / uiで反映するだけにした。
  index.htmlのtitleと両ヘッダは動的な空の表示先とし、dev名をHTMLへ埋め込まない。
  旧stateと既存呼出しの互換性のためフィールドは追加のoptionalとし、rendererでdev判定や別の名前推測はしない。
  ja / en両方にdev / prodキーとdev Aboutメニューのキーを登録した。
- `package.json` / lockfile / `electron-builder.yml`は変更していない。
  package名`chat-on-steroids`、productName`Chat On Steroids`、appId`com.chatonsteroids.app`を固定する回帰テストを追加した。
  app.nameやuserDataを変える処理は追加していない。

#### 前回の3件はVMへ新しい依存を渡し忘れた失敗

`ba4ecfbe`で行ったテスト環境修正の主要差分は次のとおり。

```diff
+import { mainText } from '../src/main/main-texts.js';
-      layout: {}, icon: null, process: { platform },
+      layout: {}, icon: null, process: { platform }, mainText,
+    expect(options?.title).toBe('Chat On Venice (dev)');
```

- 既存のdarwin / win32 / linuxの3ケースとfullscreen / sandbox等のassertは維持されている。
  テストの削除・skipやassertの緩和はなく、タイトルのassertを追加した。
  今回はconstructorがmain所有のキーを参照するため、同じVMへ`appBrand`も渡した。
- 前回commitの同じconstructor断片を使い、mainTextの有無だけを変える比較を実行した。
  3環境とも依存なしでは`ReferenceError: mainText is not defined`、実際のmainText関数を渡すと
  devタイトルと既存fullscreen条件が成功した。OS / Nodeのフレークではなく、テストハーネスの依存不足だった。
  根拠は`outputs/dev-brand-review/test-environment-fix.patch`と`test-environment-proof.json`。

#### アイコンの小サイズと出力を確認した

- `npm run icon`に16 / 22 / 32 / 48 / 128 / 256 / 512pxの全出力を追加した。
  `build/icons/icon*.png`と白単色透過の`ferro-template*.png`を生成する。
  既存のICO 6サイズ、1024px / preview / runtime PNG、installer BMP、拡張4サイズの出力も維持した。
- 16pxの角丸タイル版はferroの歯が詰まって見えたため、白いferroだけを大きく配置したトレイ専用版を追加した。
  mask外の透明画素も縮小時の面積へ数え、歯と隙間をアンチエイリアスする。
  16 / 32pxの`artwork/trayTemplate.png` / `trayTemplate@2x.png`をチェックインし、macOS devのtemplate imageに使う。
  devの接続状態はツールチップと既存メニューへ表示し、prodの既存状態ドットは変えていない。
- `test/dev-icon.test.ts`は一時フォルダーで実際のicon scriptを動かし、全出力・寸法・ICO収録数・透過白の画素を確認する。
  SVG source、既存script経路、依存パッケージは維持した。手順は`artwork/README.md`。
- headlessの実HTML / CSS / i18nでdev / prod、英語 / 日本語、1280 / 800pxを検証した。
  タイトル・ヘッダ・折返し・検索ボタンの収まり・pageerror 0を確認し、全サイズを目視した。
  根拠は`outputs/dev-brand-review/visual.log`と`outputs/dev-brand/icon-sizes.png`等。

#### macOSで確認したこととアプリメニューの判断

- 開始時点で開発アプリと8766 listenerは停止していた。既存の専用runtimeを使い、8766固定で起動・終了・再起動した。
  通常CoSは起動していない。実Venice送信は行っていない。
- 再起動後のnativeウィンドウ名と実rendererのヘッダは`Chat On Venice (dev)`。
  Aboutには同じ表示名とアプリ版`2.1.54`を確認した（括弧内のElectron runtimeは`44.3.0`）。
  根拠は`native-window-final.png` / `native-about-final.png`等、同reviewフォルダー内のローカル観測。
- 実機のmacOSアプリメニューの先頭名は、本番名ではなく開発用runtimeの`Electron`だった。
  カスタムの先頭ラベルを渡してもmacOSはruntime名を表示したため、先頭名は許容すると決めた。
  app.setNameを使ってprofileの識別を変えず、devのAbout項目だけ`Chat On Venice (dev)について`に差し替えた。
  残りの既存メニュー・role・shortcutはそのまま使い、prodのメニューは変更しない。
- macOSの標準Aboutパネルのアイコンは開発runtimeのElectronマークが残ることを実測した。
  iconPath指定による差し替えはこの環境の標準パネルへ反映されなかった。表示名と版は反映されている。
- トレイの白いferroは実メニューバーで確認できた（`native-menubar-strip.png`）。
  ツールチップとDock画像の確認中にはポインターが他の位置へ移動し、hoverを維持できなかった。
  agent-desktopのdelivery表示だけでは成功とせず、OSの実ポインター座標と画面を確認した。
  操作競合を避けるため、ユーザーへ短時間のマウス操作停止を依頼し、この2点の実機確認は保留した。

#### 最終候補の検証結果

- NodeはVoltaの`v22.23.5`。`npm test`を全体で1回実行し、終了コード0。
  **525 passed / 0 failed / 20 skipped**（ファイル）、**12,838 passed / 0 failed / 218 skipped**（テスト）。
  skip数は前回から変えていない。今回のコードとテストを固定して実行した。
  根拠は`outputs/dev-brand-review/full-test.log` / `full-test.exit`。
- `npm run typecheck`と`npm run build`も成功した（同フォルダーの`typecheck.log` / `build.log`）。
  関連6ファイル440件、最終候補のbranding / icon / lifecycle 26件も成功した。
  本番名 / dev名・ja / en・native About / window・メニューの保持・内部識別子・icon全出力に回帰テストを追加した。

### 不明なこと

- パッケージ版を実際に作成して起動する確認は行っていない。packaged=trueのmain分岐、native設定、
  renderer表示、ja / enカタログは回帰テストとheadless画面で確認した。
- トレイのツールチップが実際に表示された状態と、Dockのferro画像は未確認。
  開発アプリは8766固定・既存の専用runtimeで起動したままにしている。

### 次に確認したいこと

- 将来パッケージ版を配布する際に、実bundleの表示名とアイコンを確認する。
- マウス操作が競合しない時間に、起動中の開発アプリのツールチップとDock画像を確認する。
  短い操作停止の可否はユーザーへ確認中。この2点の記録が揃ったら実機確認を完了扱いにする。

## 2026-11-24 — brand/dev-nameを2.1.55へrebase

### 分かったこと

- 対象は`brand/dev-name`だけ。開始時はcleanで、元tipは`21fb547f`。
  upstreamは`https://github.com/totec448-spec/chat-on-steroids.git`が登録済みだった。
  fetchでは既存`canary`タグの移動だけが拒否され、v2.1.55とupstream/mainは取得できた。
  無関係なタグは強制更新していない。当たり判定の生ログは`outputs/brand-rebase-2155/impact.log`。
- `git rebase --rebase-merges v2.1.55`は完了した。v2.1.55のcommitは`a6936f41`。
  衝突は初期manifestのname / version周辺と、12ロケール末尾の追加キーだった。
  manifestは2.1.55とVenice登録を保持し、ロケールはupstream側とVenice側のキーを両方残した。
  機能単位で片側を捨てる解消はしていない。
- rendererのupstream 12カタログと追加en.jsonを維持した。各upstreamカタログについて
  v2.1.55の全キーが残ることを照合した。dev / prod名の追加はja / enだけ。
  enには2.1.55のsourceキー12件と、`Restored {0} of {1} files|one`の単数形を補った。
  単数形の値は既存`turn-changes.ts`のtn呼出しと同じ`Restored {0} of {1} file`。
- `src/main/version.ts`、package / lockfile、拡張の版は2.1.55。
  `scripts/verify-whats-new.cjs`はv2.1.55と差分がなく、2.1.55のleadを期待する版を採用した。
  `codex/venice-exec`は元の`5543094a`のままで、rebaseもpushもしていない。

#### テスト環境修正の棚卸し

- 元`ba4ecfbe`（rebase後`30d37073`）をgit showで確認した。
  `window-lifecycle.test.ts`へ実mainTextのimportとVM注入、タイトルassertを追加した差分は維持する。
  後続のmain所有キーに必要なappBrand注入も維持する。初回3件のReferenceErrorは、この依存注入で説明できる。
  主要差分は前節に掲載済み。元diffは`kept-test-environment.patch`、rebased diffは`rebased-test-environment.patch`に保存した。
- #2261の`cdcaa8fc` / merge `f4c63cdd`は、rebase前から共通祖先だった。
  timelineテストはv2.1.55と同一で、同じ修正がブランチ差分に重複していなかった。
  したがって削除した重複ハンクは0件。#2261のimmediate / deferred両ケースとUI待機のassertをそのまま採用した。
  根拠は差分なしの`timeline-vs-upstream.diff`。テストの削除・skip追加・assert緩和は行っていない。
- 関連8ファイルの確認では#2261の2ケースだけが並列時に待機期限で失敗した。
  同じ2ケースの単独実行は両方成功し、その後の全体実行でもこの2ケースは成功した。
  テストは変更せず、並列時のフレーク候補として記録する。原因は確定していない。

#### dev判定・識別子・macOSメニューの判断

- 判定は`src/main/app-brand.ts`の`!app.isPackaged`の1箇所に集約したまま。
  devは`Chat On Venice (dev)`、prodは`Chat On Venice`をmainが選び、既存AppState IPCでrendererへ渡す。
  index.htmlのtitleとヘッダは動的表示で、ja / enカタログを直接検証する回帰テストを維持した。
  productName`Chat On Steroids`はパッケージ版の既定userDataを動かさないため、
  appId`com.chatonsteroids.app`は既存native識別を維持するため据え置く。
  devのuserDataは`--user-data-dir`で固定しており、このproductName判断とは分ける。
  macOSの開発起動の先頭メニューは本番名ではなく`Electron`と実測したため、このruntime名を許容する。
  app.setNameで識別を変えず、devのAbout項目だけを識別可能な文言にする方針も維持した。
- npm ci後にElectron runtimeが未展開だったため、インストール済み公式electronパッケージのinstall.jsで展開した。
  設定や依存versionは変えていない。`npm ci`は成功し、既存依存のaudit表示は15件（8 moderate / 7 high）だった。
  audit fixや無関係な依存更新は行っていない。
- 8766固定、既存の専用runtimeで再起動した。実ウィンドウ名・ヘッダは`Chat On Venice (dev)`、
  Aboutは同じ名前と`2.1.55`（runtime `44.3.0`）。Dockには新しいティール / 白のferroを実機で確認した。
  根拠は`native-window.png` / `about.png` / `dock-live.png`。
  /helloもversion 2.1.55 / bridge 15 / paired:trueだった。実Venice送信は行っていない。

#### アイコンとインストーラ画像

- `npm run icon`で16 / 22 / 32 / 48 / 128 / 256 / 512pxを再生成し、各サイズを目視した。
  16pxタイル版は歯が詰まるが、22 / 32 / 48では輪郭が明確になり、128 / 256 / 512では歯と曲線が明瞭。
  既存の白単色透過トレイ専用版を維持し、devのmacOSではこのtemplateを使う。
  legacy ICO / PNG / BMPと拡張4サイズを含む生成一式も、実scriptを動かす回帰テストで確認した。
- artworkには別の古いインストーラ用ヘッダ / サイドバー原画はない。
  同じsource PNGから生成する`build/installerHeader.bmp`（150×57）と`installerSidebar.bmp`（164×314）は、
  どちらも現在のferroへ更新されていることを目視した。寸法・teal画素の回帰テストも追加した。
  根拠は`installer-branding.png`と`test/dev-icon.test.ts`。

#### 検証結果と実行回数

- `npm ci`、最終カタログでの`npm run typecheck` / `npm run build`は成功。
  icon / headless画面確認も成功した。ログは`outputs/brand-rebase-2155/`に保存した。
- 最初の全体実行は英語の`Restored {0} of {1} files|one`不足で1件失敗した。
  診断には同じ`full-test.log`を使い、テストやassertは変えず英語カタログを補完した。
  該当の既存source監査とbranding / iconの21テストは全て成功した。
- 指定の「全体1回」に対して、初回が失敗したため、0 failedの受入を確認する最終候補でもう1回実行した。
  合計2回の全体実行で、最終結果は**525 passed / 0 failed / 20 skipped**（ファイル）、
  **12,853 passed / 0 failed / 218 skipped**（テスト）、終了コード0。
  `final-full-test.log` / `final-full-test.exit`が根拠。#2261の2ケースも最終全体で成功した。
- カタログの最終照合では、upstream 12ロケールの全キーと、2.1.55で追加された各41〜44キーの値を保持していた。
  ja / enのdev / prod名はfallbackでなく直接登録を確認した（`catalog-audit.log`）。
  git diffでテストファイルの削除・skip追加がないことも確認した。

### 不明なこと・残る確認

- この時点で残したトレイのツールチップ目視は、下記の追加確認で解消した。
  外部ディスプレイで実際の表示を確認し、証跡を保存した。

### 次に確認したいこと

- トレイの追加確認結果は次節に記録する。

## 2026-11-24 — userData・トレイ・パッケージ版の追加確認

### 分かったこと

#### 1. userDataの実値とreadyの順序

- `app.getPath('userData')`で取得した実値を、表示名の適用前後にログへ出した。
  devでは前後とも`/Users/atsu/chat-on-venice/outputs/venice-read-live/runtime`で、
  `ready=true; packaged=false; unchanged=true`。従来の起動引数で指定していた専用runtimeと一致する。
  devの保存先が固定される直接の理由は`--user-data-dir`の明示指定であり、productName据え置きではない。
  根拠は`outputs/venice-read-live/runtime/app.log`の`branding:`行。
- パッケージ版も隔離した検証用profileを使い、前後とも
  `/Users/atsu/chat-on-venice/outputs/brand-native-validation/packaged-runtime`、
  `ready=true; packaged=true; unchanged=true`を記録した。通常版の保存先は検証に使っていない。
  この検証用パッケージ版も明示パス指定である。productNameを据え置く理由は、明示指定なしで
  パッケージ版を起動した場合の既定userDataを動かさないためであり、両者を区別する。
- `src/main/index.ts`と`src/main/app-brand.ts`に`app.setName()`、`app.name =`、
  `app.setPath()`による識別子変更はない。`!app.isPackaged`の判定自体はmodule読込時だが、
  nativeの表示名適用は`app.whenReady()`後。ready前の名前変更でprofileを動かす経路は追加していない。
  このログは同じ起動内の適用前後の比較であり、過去の未記録のgetPath値を再現したものではない。

#### 2. トレイの設定値と実表示

- 使用中のElectron 44.3.0は`Tray.setToolTip()`を提供するが、`Tray.getToolTip()`は提供しない。
  installedの`electron.d.ts`と[Electron 44のAPI実装](https://github.com/electron/electron/blob/v44.3.0/shell/browser/api/electron_api_tray.cc)を照合した。
  存在しないgetterの戻り値は作らず、実行時に
  `branding: tray.getToolTip=unavailable; configured="Chat On Venice (dev)"`と記録する。
- tooltipは接続状態の接尾辞を外し、正確に`Chat On Venice (dev)`へ揃えた。
  接続状態は既存のトレイメニューに残る。
- 外部ディスプレイの可視領域にある白いferroを実際にhoverし、
  `Chat On Venice (dev)`のネイティブtooltipを目視した。
  根拠は`outputs/brand-native-validation/tooltip-verified.png`。
  メニューを開いた実表示も`tray-menu-external.png`に保存した。
  確認中に一時的に隠した他アプリとOSのメニューバー項目、時計の日付・曜日はすべて元へ戻した。

#### 3. 小サイズの実ファイル

- `build/icons/icon16.png` / `icon22.png` / `icon32.png` / `icon48.png`を生成して実ファイルを目視した。
  16pxのタイル版は歯が詰まりferroの細部が読みにくい。22pxは小さいが輪郭が分かり、32/48pxは塗り潰れず歯と曲線を識別できる。
- トレイ専用の単色透過版は16pxの画素に合わせて調整し、6本の歯の間に1pxの隙間を確保した。
  当初は白だったRGBを、後述のtemplate形式確認で黒へ変更した。
  `artwork/trayTemplate.png`は16px、`trayTemplate@2x.png`は同じ形を2倍にした32px。
  小サイズのcrest・後方の刃・足の輪郭を保ち、実メニューバーでもferroとして読めることを確認した。
- 既存の`npm run icon`の起動方法、ICO/PNG/BMP・拡張アイコンの出力は維持した。
  回帰テストは16/22/32/48/128/256/512pxとlegacy出力を列挙し、16pxの歯と隙間のalphaも検証する。

#### 4. macOSのメニュー名を2種類の実行形で確認

- checkoutからのdev実行は`Electron`、このブランチをローカルでパッケージしたappは`Chat On Steroids`だった。
  両方を各プロセスの実メニューバーから読み取った。根拠は`outputs/brand-native-validation/menu-names.txt`。
  **両方とも許容する**。devの保存先は明示パスで固定する。
  パッケージ版の既定保存先と既存native識別子を守るため、productNameとappIdを維持し、表示名のために`app.setName()`を使わない。
- dev判定はmainの`!app.isPackaged`の1箇所。パッケージ版は開発ブランチからのローカルbuildでも
  `app.isPackaged=true`なので、ウィンドウ・About・tooltipにはprod側の`Chat On Venice`を使う。
  productNameは`Chat On Steroids`、appIdは`com.chatonsteroids.app`のまま。
- 既存の`scripts/package.mjs --platform darwin --arch arm64 --dir`で生成し、
  `release/mac-arm64/Chat On Steroids.app`のad-hoc封印とnative runtime smoke確認が成功した。
  根拠は`outputs/brand-native-validation/package.log`。生成時のホスト別ライセンス一覧はartifact側に含め、
  今回と無関係な依存inventoryの差分はソースへコミットしない。

#### 5. 英語キー不足の原因

- 英語キー不足は**実装側のen.jsonカタログの欠落**だった。テストのfixture不足ではない。
  `fa39d852`の実diffには2.1.55で増えた12キーと、全体監査で見つかった単数形キー
  `Restored {0} of {1} files|one`の追加がある。
  `src/renderer/turn-changes.ts`の既存`tn()`呼出しに対応する値は`Restored {0} of {1} file`。
- それ以前の初回3件の`window-lifecycle`失敗は別件で、VM環境に新しい`mainText`依存を渡していなかったため。
  `30d37073`のimportとVM注入のdiffで説明できる。英語カタログの欠落と混同しない。
  今回、既存テストの削除・skip追加・assertの緩和は行っていない。

#### 6. 最終候補のテスト

- Node 22.23.5で全体`npm test`を今回1回実行し、終了コード0。
  ファイルは**525 passed / 0 failed / 20 skipped**、
  テストは**12,854 passed / 0 failed / 218 skipped**だった。
  根拠は`outputs/brand-native-validation/full-test.log` / `full-test.exit`。
- branding・icon・window lifecycleの対象テストも**28 passed / 0 failed / 0 skipped**。
  `npm run typecheck` / `npm run build`も成功した。既存テストの削除・skip追加はdiffにない。
- 最終buildでdev/prod・ja/en・1280/800pxのheadless表示確認も成功。
  devを従来の8766 / 専用runtimeで起動し直し、最終ログでもパス不変とtooltipの設定値を確認した。
  `/hello`はversion 2.1.55 / bridge 15 / paired:trueだった。実Venice送信は行っていない。

#### 7–8. 識別子の回帰テストとWhat's New

- productName/appIdは以前から設定行のリテラルをregexで比較していた。今回さらにYAMLをparseし、
  `.toBe('Chat On Steroids')` / `.toBe('com.chatonsteroids.app')`で値を直接固定した。
  ja/enのdev/prodキーもfallbackを使わず直接参照するテストを維持した。
- 2.1.55のWhat's Newはdevビルドにも含まれ、通常版と同じ更新時の一度だけ表示する条件で出る（devを除外する分岐はない）。

### 不明なこと

- `tray.getToolTip()`の戻り値はAPIが存在しないため取得できない。設定値のログと実際のtooltip表示は両方確認済み。

### 次に確認したいこと

- 次の機能作業は既存のprogressキューで管理する。この追加確認では着手していない。

## 2026-11-24 — トレイの実配線・template形式・上流skip件数

### 分かったこと

- `scripts/make-icon.mjs`は`artwork/trayTemplate.png`（16×16）と
  `artwork/trayTemplate@2x.png`（32×32）を生成する。
  mainの`trayIcon()`はmacOSかつdevの場合に
  `path.join(app.getAppPath(), 'artwork', 'trayTemplate.png')`を読み、
  そのNativeImageを`new Tray()`と`tray.setImage()`の両方へ渡す。
  実行時ログは`image="/Users/atsu/chat-on-venice/artwork/trayTemplate.png"; template=true; size={"width":16,"height":16}`。
  汎用の`build/icon.png`へは接続されておらず、読込先の修正は不要だった。
- ファイル名の`Template`接尾辞と`setTemplateImage(true)`は既に有効だった。
  RGBは白だったため、今回、黒（RGB 0/0/0）＋アルファへ統一した。
  16pxとRetinaの32pxの両方について、全可視画素のRGB・透明画素・6本の歯の隙間をテストで固定した。
  Retinaファイルと既存のICO/PNG/BMP・拡張用出力を生成する流れは維持している。
- 外部ディスプレイの**ライトのメニューバーでは黒いferro**、**ダークでは白いferro**を目視した。
  壁紙色の影響を分けるため、確認中だけメニューバーの背景表示と「透明度を下げる」をonにした。
  根拠は`outputs/tray-template-validation/light-opaque-screen.png` / `dark-opaque-screen.png`。
  いずれも実macOSの表示で、画像上の色反転による合成ではない。
  終了時に外観は元のダーク、背景表示と透明度設定は元のoffへ戻した。
- 今回のサイズ判定は**汎用タイルではなく、実際に使うトレイ専用のferro**を対象にした。
  **16px：読める**。6本の歯の間隔、上端の曲がり、後ろの刃と足が残る。
  **22px：黒い本体の塗りと歯の隙間を保持し、潰れていない**。
  **32px：2倍の画素グリッドで塗りと隙間を保持し、潰れていない**。
  **48px：曲面・本体の塗り・歯の隙間を保持し、潰れていない**。
  この判定では追加の形状変更は不要だった。実ファイルは
  `build/icons/ferro-template{16,22,32,48}.png`。nativeサイズで並べた確認画像は`outputs/dev-brand/icon-sizes.png`。
- userDataの理由をdevとパッケージ版で分けて、既存の該当節も修正した。
  devの保存先は`--user-data-dir=/Users/atsu/chat-on-venice/outputs/venice-read-live/runtime`で明示固定。
  productNameを`Chat On Steroids`のままにする理由は、**明示パス指定なしのパッケージ版の既定userDataを動かさないため**。
  前回のパッケージ版検証も隔離profileを明示指定したもので、既定保存先の実測とは区別する。

#### v2.1.55とのskip比較

- 素のタグ`v2.1.55`（`a6936f41`）を`outputs/tray-template-validation/upstream-v2155`に
  detached worktreeとして展開し、変更なし・Node 22.23.5・同じlockfileの`npm ci`後に全体テストを1回実行した。
  218は**skippedテスト数**、20は**全テストがskipされたファイル数**であり、passed数ではない。

| 実行範囲 | テスト passed / failed / skipped | ファイル passed / failed / skipped |
| --- | --- | --- |
| 素のv2.1.55、今回の全体実行 | 12,749 / 1 / 218 | 509 / 1 / 20 |
| このブランチ`0e6007cf`、前回の全体実行 | 12,854 / 0 / 218 | 525 / 0 / 20 |
| 今回の最終候補、skipを含む41ファイルの実行 | 659 / 0 / 218 | 21 / 0 / 20 |

- 今回の最終候補では、上流でskipを含んだ41ファイルを再実行した。
  JSONレポートの**218件のケース名と20件の全skipファイル名は完全一致**し、追加・消失は各0件。
  40ファイルは上流と同一、残る`linux-screenshot-consent.test.ts`の差分は既存のja/enカタログassertだけで、
  skip条件とケース名は同じだった。今回の編集にもskipの追加やテスト削除はない。
- 上流全体の1失敗は`renderer-timeline.part1.test.ts`の
  `keeps the prior transcript inert until the selected detail arrives and fences A to B to A (immediate traces)`。
  現在の回答が待機期限内に表示されなかった。同じ素のworktreeで該当ファイルを単独実行すると
  **111 passed / 0 failed / 0 skipped**で再現しなかった。テストは変更していない。
- 根拠は`upstream-tests.log` / `upstream-tests.json` / `upstream-timeline-isolated.log`、
  `current-skip-audit.log` / `current-skip-audit.json`、`skip-comparison.json`（すべて`outputs/tray-template-validation/`）。
  前回のブランチ全体結果は`outputs/brand-native-validation/full-test.log`。
- 変更対象のbranding・icon・tray imageのテストは**19 passed / 0 failed / 0 skipped**。
  typecheck、build、JS構文検査、headless表示確認も成功した。
  今回はskip比較を必要な41ファイルで行い、ブランチ全体の再実行はしていない。

### 不明なこと

- 上流のtimeline失敗は単独では再現せず、原因の確定はしていない。skip件数・対象の一致は確認できた。

### 次に確認したいこと

- 次の機能作業は既存のprogressキューに従う。今回の変更はトレイ・回帰テスト・確認記録に限定した。

## 2026-11-24 — パッケージのトレイ資産を統合（実機表示は後続の追試で完了）

### 分かったこと

#### 1–2. 収録対象と正・派生

- 元の`electron-builder.yml`の`files`は`out/**`と`package.json`等で、
  `artwork/trayTemplate.png` / `trayTemplate@2x.png`は含まれていなかった。
  実読込用の正を`build/icons/trayTemplate.png` / `trayTemplate@2x.png`へ移し、
  読まれない`artwork`側の2ファイルと、そのディレクトリへの生成を削除した。
- native画像は`extraResources`で実ファイルとして収録する。
  `build/icons`から2ファイルだけを`Contents/Resources/icons`へコピーし、
  Dock/Aboutの`build/runtime-icon.png`は`Contents/Resources/runtime-icon.png`へコピーする。
  Linuxが既に使っていたruntime-iconの収録先も維持した。
- `appBrandAssetPath()`が、checkoutでは`<appRoot>/build`、パッケージ版では
  `process.resourcesPath`を選ぶ。トレイはその`icons/trayTemplate.png`と`icons/trayTemplate@2x.png`を読み、
  1x/2xのPNG表現を明示して`setTemplateImage(true)`を設定する。
  final artifactの`app.asar`内にはartwork版やbuild/icons版の重複はない。
- `ferro-template*.png`は確認専用の派生。16/32pxは実読込用と同じエンコード済みバイトから生成し、
  その他のサイズも同じmask関数から生成する。回帰テストは正と派生のバイト一致と、artwork版を生成しないことを確認する。
  `npm run dev` / `npm run build`には`predev` / `prebuild: npm run icon`を追加し、既存の起動・build方法だけで資産が揃うようにした。
  packageスクリプトも同じgeneratorを使う。
- final artifactの実収録を確認した。`trayTemplate.png`は16×16、`trayTemplate@2x.png`は32×32、
  runtime-iconは256×256。根拠は`outputs/packaged-ferro-validation/effective-assets.json`。

#### 3. パッケージ実行の確認と未達（当時の記録）

- `scripts/package.mjs --platform darwin --arch arm64 --dir`で実物を生成し、
  `release/mac-arm64/Chat On Steroids.app`を隔離profileで起動した。
  最終packageの内部build、ad-hoc封印、既存native runtime smokeは成功した。
  根拠は`outputs/packaged-ferro-validation/package-delivery.log` / `package-delivery.exit`。
- mainのdev判定を`!app.isPackaged || process.env.COS_DEV_BRAND === '1'`へ拡張した。
  通常パッケージはprodのまま。今回のパッケージ確認は`COS_DEV_BRAND=1`を明示した。
  productName / appId / userDataの識別子は変更していない。
- 実パッケージのログで`packaged=true`、userDataの前後一致、
  `Contents/Resources/icons/trayTemplate.png`の読込、`template=true`、16×16を確認した。
  tooltipのsetterへ渡した文字列は正確に`Chat On Venice (dev)`だった。
  NativeImageの実デコードでも非透明画素73個を確認し、空画像ではなかった。
  ウィンドウのAXタイトルとrenderer URLも、この実パッケージの`Chat On Venice (dev)`だった。
- **この時点ではferroとtooltipの目視が未達で、項目3を保留とした。後続の「トレイの実行時診断と実表示」で保留を解除した。**
  ライト・ダーク両方で確認したが、アイコンを可視表示できなかった。
  メニューバー項目の一時非表示、表示許可の再確認、通常版の一時終了、
  ユーザー承認済みのSystemUIServer / ControlCenter再起動後にも確認した。
  パッケージ内で同じPNGを使って作った診断用の最小Trayでも表示を確認できず、
  画像の収録漏れや空画像とは別の問題が残る。原因は未特定で、OS不具合とは断定していない。
  GUIDを変える切り分けでも改善せず、その変更は採用していない。
- 診断用Trayと検証用パッケージのプロセスは終了した。
  ユーザー指定どおり通常版を再起動し、8765の`/hello`でversion 2.1.55 / bridge 15 / paired:trueを確認した。
  開発アプリも従来の8766 / 専用runtimeへ戻し、paired:trueを確認した。
  一時変更した13個のメニューバー項目、背景表示、透明度設定、外観は元へ戻した。
  Mac全体の再起動は行っていない。

#### 4. 全体テスト1回

- アセット配線・dev判定・native画像読込を反映したソースで、Node 22.23.5の全体`npm test`を1回実行し、終了コード0。
  **テスト：12,858 passed / 0 failed / 218 skipped。ファイル：525 passed / 0 failed / 20 skipped。**
  根拠は`outputs/packaged-ferro-validation/full-test.log` / `full-test.exit`。
  最終typecheckも成功した。既存テストの削除・skip追加はない。
  その後、通常のbuild入口にも資産生成を補完し、対象テストと`npm run build`で確認した。

#### 5. 素のv2.1.55で確認した既知のflake

- 素の`v2.1.55`の全体実行で`renderer-timeline.part1.test.ts`の
  `keeps the prior transcript inert until the selected detail arrives and fences A to B to A (immediate traces)`
  が1 failedになった。該当ファイルの単独実行は111 passed / 0 failed / 0 skippedで再現しなかったため、
  **既知のflakeとして記録する**。テストとassertは変更していない。
  根拠は前節の`outputs/tray-template-validation/upstream-tests.log` / `upstream-timeline-isolated.log`。

### 不明なこと・残作業

- この時点の残作業は項目3の目視確認だった。後続の追試でライト・ダークのferroとtooltipの実表示を確認した。

### 次に確認したいこと

- 当時はCodexが目視確認を引き継いだ。追試の結果と再利用できる観測手順は次節に記録する。

## 2026-11-24 — トレイの実行時診断と実表示

### 分かったこと

#### 1. 成果物の配置

再ビルドした`.app`に対する`find`の結果は次の2ファイル。`ferro-template*.png`は確認用派生なので収録せず、
`app.asar`のエントリ一覧にも`ferro` / `trayTemplate`を含むファイルはなかった。

```text
/Users/atsu/chat-on-venice/release/mac-arm64/Chat On Steroids.app/Contents/Resources/icons/trayTemplate@2x.png
/Users/atsu/chat-on-venice/release/mac-arm64/Chat On Steroids.app/Contents/Resources/icons/trayTemplate.png
```

根拠: `outputs/tray-runtime-diagnosis/find-packaged-assets.log`。実読込用ファイルは`extraResources`側だけにある。

#### 2. 実行時の画像・Tray・readyを記録

`src/main/index.ts`の既存Tray初期化にdev/macOS限定の構造化ログを追加した。
この時点ではdevで既定出力だったが、現行の出力条件は後続「ブランディングのクローズ前確認」の明示フラグ方式に変更した。
実パッケージの実行ファイルをターミナルから`COS_DEV_BRAND=1`、8767、隔離profileで起動した結果は次のとおり。

| フィールド | 実測値 |
| --- | --- |
| imagePath | `/Users/atsu/chat-on-venice/release/mac-arm64/Chat On Steroids.app/Contents/Resources/icons/trayTemplate.png` |
| exists | `true` |
| fromPathEmpty（`createFromPath(...).isEmpty()`） | `false` |
| imageEmpty（実際に渡したPNG buffer由来の画像） | `false` |
| template / imageSize | `true` / 16×16 |
| trayCreated / trayDestroyed | `true` / `false` |
| ready / packaged | `true` / `true` |
| resourcesPath | `/Users/atsu/chat-on-venice/release/mac-arm64/Chat On Steroids.app/Contents/Resources` |
| appPath | `/Users/atsu/chat-on-venice/release/mac-arm64/Chat On Steroids.app/Contents/Resources/app.asar` |

根拠: `outputs/tray-runtime-diagnosis/runtime/app.log`、ターミナルの起動記録は`packaged-terminal*.log`。
`new Tray(...)`は既存の`app.whenReady().then(...)`内で実行される。
`isPackaged`でTray生成を省く分岐はない。`appBrand.development && darwin`は画像選択と診断ログだけの分岐。
secondary instance / 終了中のbootstrapを止める既存ガードと、終了時の`tray.destroy()`は維持した。

初期化直後の`getBounds()`はlayout前で高さ0だったが、描画後の当該PIDのAX status itemは34×24だった。
最終パッケージ実行のPIDと実座標は`outputs/tray-runtime-diagnosis/packaged-visible-state.json`に保存した。

#### 3. 切り分け結果と観測手順の修正

- 空画像、未生成、ready前の生成、破棄済みのいずれでもなかった。
  パッケージの解決先は既に`process.resourcesPath/icons/...`で正しく、asarとの混在もなかった。
  パスや画像、GUID、Tray生成条件は変更していない。
- 今回は通常版とdevを一時終了して実パッケージのPIDを特定し、そのウィンドウを外部ディスプレイへ移して確認した。
  外部画面の座標は`x=1512, y=-98`から始まる。主画面だけの観測や非アクティブなメニューバーではなく、
  対象PIDのAX status itemの位置を取得し、対象画面のアプリをアクティブにして、そのアイコンをクリック／hoverした。
- 同じ成果物でferroの描画とメニュー操作、ツールチップの実表示まで確認できた。
  前回の「表示なし」はこの有効な実機観測で訂正し、**項目3の保留を解除する**。
  OS再起動やOS不具合を前提にした製品側の回避策は不要だった。

#### 4. パッケージ版の実表示

- `npm run build`と`scripts/package.mjs --platform darwin --arch arm64 --dir`を再実行し、内部build・ad-hoc封印・native smokeが成功した。
  根拠: `outputs/tray-runtime-diagnosis/build.log` / `build.exit`、`package.log` / `package.exit`。
- ライトの明るいメニューバーでは黒いferro、ダークでは白いferroを確認した。
  16pxで6本の歯と隙間を識別でき、同じTemplate PNGがテーマに追従した。
  ライトでのhover表示は正確に`Chat On Venice (dev)`だった。
- 根拠: `packaged-light-tooltip.png`（黒いferroとtooltip）、`packaged-dark-final.png`（白いferro）、
  `packaged-click-final.png`（当該トレイのメニュー）。いずれも`outputs/tray-runtime-diagnosis/`内。
  明暗を明確に比較する間だけメニューバー背景と「透明度を下げる」を有効にし、検証後は元のoffへ戻した。外観も元のダークへ戻した。

#### 5. devを犠牲にしていないことと回帰確認

- devは従来どおり`CLF_BRIDGE_PORTS=8766 npm run dev -- -- --user-data-dir=/Users/atsu/chat-on-venice/outputs/venice-read-live/runtime`で起動した。
  devの解決先は`/Users/atsu/chat-on-venice/build/icons/trayTemplate.png`。
  `exists=true`、`fromPathEmpty=false`、`imageEmpty=false`、`trayDestroyed=false`、`ready=true`、`packaged=false`だった。
  packageだけは`resourcesPath`、checkoutだけは`app.getAppPath()/build`を使う既存の単一resolverを維持している。
- devの実メニューバーにも同じferroと`Chat On Venice (dev)`のtooltipを確認した。
  根拠: `outputs/tray-runtime-diagnosis/dev-dark-tooltip.png`、devの既存runtime内`app.log`。
- 診断ログが実際の`isEmpty()` / `isDestroyed()`を記録する2ケースを追加し、対象5ファイルは
  **73 passed / 0 failed / 0 skipped**。型チェックも終了コード0。既存テストの削除、skip、assertの緩和はない。
  根拠: `outputs/tray-runtime-diagnosis/targeted.log` / `targeted.exit`、`typecheck.log` / `typecheck.exit`。

### 不明なこと

- 前回の各未表示場面の具体的な要因は、当該PID・画面・アクティブ状態を対応付けた記録がなく遡及できない。
  今回はこれらを揃え、画像パスを変えずに描画とtooltipを確認した。

### 次に確認したいこと

- 同様の確認では、成果物の配置と実行時ログに加え、対象PID・ディスプレイのグローバル座標・アクティブ状態を揃える。
  setter値だけでtooltipの目視確認を代用しない。

## 2026-11-24 — ブランディングのクローズ前確認

### 分かったこと

#### 1. 診断はdevの明示フラグで1行だけ

- 起動時のuserData、画像、存在しないtooltip getterについて分散していた診断を、1行の構造化ログへ統合した。
  出力条件は`appBrand.development && COS_TRAY_DIAGNOSTICS === '1' && darwin`。
  通常のprodではフラグを指定しても出ず、devも既定は出さない。パスの追加probeも同じ条件内だけで実行する。
- mainのフラグ定義に、native描画の切り分け用に残す理由を1行コメントで記載した。
  再現する場合だけ、dev起動へ`COS_TRAY_DIAGNOSTICS=1`を付ける。
  パッケージのdev確認は従来の`COS_DEV_BRAND=1`に加えてこの診断フラグも必要。
  `configuredTooltip`はsetterへ渡す値であり、nativeのgetter値と混同しない。
- prodとdevの既定OFF、prodでのフラグ拒否、devの明示ON、1行だけの出力、OFF時に追加画像probeを実行しないことを回帰テストで固定した。

#### 2. outputsは非管理・既存ignoreで除外

- `git ls-files -- outputs/`は0件。
  `.gitignore`のルート規則`/outputs/`（48行）が`tray-runtime-diagnosis/`、そのJSONとuserData、今回の`brand-closeout/`も除外する。
  既存規則で十分なので重複するignoreは追加していない。
- 古いパネルvisual scriptが再実行のたびに追跡済みのdocs画像を上書きする経路も、`outputs/venice-panel/`へ変更した。
  既存の合成docs画像は保存資料として維持し、今回生成した画像と診断ファイルはコミットしない。

#### 3. 全体テスト1回と追加の検証

- 診断ガードと回帰テストを反映したNode 22.23.5の全体`npm test`は1回だけ実行し、終了コード0。
  **テスト：12,865 passed / 0 failed / 218 skipped。ファイル：525 passed / 0 failed / 20 skipped。**
  根拠: `outputs/brand-closeout/full-test.log` / `full-test.exit`。
- 型チェックとbuildも成功した。同ディレクトリの`typecheck.log` / `typecheck.exit`、`build.log` / `build.exit`が根拠。
- 以下のレビューで修正した3ファイルはVitest対象外のCJSだけで、全体実行後の製品コードとVitestテストは変更していない。
  既存の関連CJS 6ファイルは**100 passed / 0 failed / 0 skipped**。
  パネルのheadless検証も完了・停止・折り畳み・MAIN/ISOLATED分離・明暗desktop/mobile・axe・外部送信ゼロが成功し、生成画像も確認した。
  根拠: `cjs-regression.log` / `cjs-regression.exit`、`panel-visual.log` / `panel-visual.exit`。

#### 4. v2.1.55との差分棚卸し

- 対象は133ファイル。既存Venice基盤116ファイルは読み取り専用Goose（codex-acp/current）、
  後続brandingとクローズ前の修正は親Codexで分担した。
  保存文書は来歴とコピー元との差分、英語のキー＝値エントリはデータ照合で確認し、同一本文の再精読とは区別した。
  根拠: `outputs/brand-closeout/diff-review.json`、`venice-base-review.log`。
- 英語12キーの不足という基盤レビューの指摘は、最終候補では既に2.1.55取り込み時に補完済みだった。
  現行のカタログを巻き戻さず、履歴整理では非brandingの英語補完を基盤側へ収める。
- 修正した追随漏れは、旧CJSのChatGPT登録期待、初期`localDocument`通知の欠落、`core/read`等を拒む名前の正規表現、
  パネルvisual scriptのgrant接続不足だった。前者3件は修正前に35件中3失敗を実測した。
  契約に合わせた厳密な通知列・登録ツール名・通信列のassertと、既存worker harnessへの接続で修正した。
  検証の削除やskip、製品機能の巻き戻しはしていない。
- 一時Tray、仮GUID、常時診断、無関係な整形、生成されたライセンス一覧の混入は残していない。
  `git diff --check`も成功した。既存Veniceのread/write/exec/findと英語fallbackは意図した差分として保持する。

#### 5. 当時の2コミット分割（単独適用の主張は後続検証で撤回）

- `--no-ff`マージを含む作業履歴は、v2.1.55上の「既存Venice基盤」「devブランディング」の2コミットへsquashする。
  基盤には上記CJSの追随修正と非brandingの英語補完も含め、後者を表示名・アイコン・その回帰確認へ限定する。
  この時点ではbrandingだけを取り出しやすいと判断したが、単独適用を検証していなかった。
  後続の検証で旧brandingコミットの衝突・検証依存が判明したため、その主張を撤回してbranding先行の順序へ分割し直した。
- 旧履歴はローカル`refs/backup/brand-dev-name-before-closeout`に保存する。
  旧commit番号を記した過去の記録は、この保存履歴を参照できる。
  `codex/venice-exec`の既存履歴は書き換えない。PR作成、mainへの切替、次のAPI疎通には着手しない。

### 不明なこと

- 上流へ提案するかどうかは未決定。このブランチ全体にはVenice基盤も含むため、表示名だけのPRとしてそのまま提出はしない。

### 次に確認したいこと

- step 0は完了。次の最小疎通とツール成功率の計測は、別途その作業が指示された範囲で実施する。

## 2026-11-24 — brandingの単独適用を実証し、ブランチ範囲を訂正

### 分かったこと

#### 1. 旧基盤コミットはブランド変更ではない

- 旧`b8688e12`の116ファイルを全件分類した。ブランド専用0、ブランド＋基盤14、基盤102。
  内訳は実行環境2、資料／fixture保護14、検証44、混在14、製品動作25、基盤i18n17。
  全ファイル名・分類・動作変更の有無は`docs/venice-branch-scope.md`に掲載した。
- 基盤はVenice専用拡張、送信・SSE・DOM agent、承認と`/venice/tools`、read/write/exec/find、プロセス失効、英語fallback等の製品動作を変更する。
  ブランチの説明を「ブランド変更」から「Venice基盤＋devブランディング」へ訂正し、ブランチ名を
  `codex/venice-foundation-and-branding`へ変更する。既存PRは0件で、上流PRは作成しない。

#### 2. 旧56ebe1b2はそのまま取り出せなかった

- v2.1.55から`codex/brand-isolation-check`と専用worktreeを作り、旧`56ebe1b2`だけをcherry-pickした。
  `docs/venice-findings.md`、`src/renderer/locales/en.json`がmodify/delete、main/indexとmain/ipcの先頭importがcontent conflictになった。
  この時点ではコンパイル可能な適用結果にならず、旧コミットを単独で取り出せるという主張を撤回した。
- 衝突するimport文脈はVeniceの行を含んでいた。runtimeのbranding処理自体にgatewayは不要だが、旧差分と文書・カタログ・検証の境界は基盤から独立していなかった。
  文脈を解消した候補の型チェックは成功した一方、i18n監査を含む対象7ファイルは93 passed / 4 failed。
  失敗は新規3キーに既存の全12言語catalog契約を一律適用したことによるものだった。
- brandingをv2.1.55直上へ置き直した。英語は表示名3キーだけの独立したcatalog、文書は`docs/development-branding.md`にする。
  既存UIキーの12言語のassertは維持し、新規3キーだけja/enという既定仕様を検証へ明示した。
  その3キーの実行時fallbackは全13 UI言語で検証した。基盤の完全なen catalogを前提とする既存の統合テスト1件は、assertを維持して基盤のfallbackテスト側へ移した。
- 新しいbranding元コミット`c4931465`を、別の素のv2.1.55 worktreeへcherry-pickした結果は衝突0、終了コード0。
  **typecheck成功、build成功、対象8ファイル190 passed / 0 failed / 0 skipped。**
  対象にはmain-texts、renderer-i18n-source、renderer-i18nを含めた。
  `package-lock.json`はupstreamと同一なので、既存のインストール済み依存だけをsymlinkで再利用し、sourceと生成先は専用worktreeで検証した。
- 証跡は`outputs/brand-isolation/`の`original-cherry-pick.log`、`candidate-tests-before.log`、
  `proof-cherry-pick.log`、`proof-node.log`、`proof-typecheck.log`、`proof-build.log`、`proof-tests.log`と各exit記録。
  履歴の順序は「単独branding → Venice基盤＋今回の分類・証跡」とし、最終の製品コードは変更しない。
  確認用の2つのworktreeと一時ブランチは、コミットを正式履歴へ取り込んだ後に削除する。

#### 3. 旧履歴は名前付きタグで保存

- `archive/brand-dev-name-pre-squash-20261124`は`56a76537`を指し、旧no-ffマージを含む全作業履歴を保持する。
- `archive/brand-dev-name-before-isolation-20261124`は旧公開tipの`56ebe1b2`を指す。
- 従来の`refs/backup/brand-dev-name-before-closeout`も`56a76537`を保持しており、reflogだけの保存ではなかった。

#### 4. recon CJSはnpm testの外

- `npm test`は`vitest run`、収集対象は`test/**/*.test.ts`。
  `docs/venice-recon.test.cjs`は収集されない。前回の関連100テストは次の明示コマンドで別実行した。

```sh
node --test test/venice-agent.test.cjs test/venice-bridge.test.cjs test/venice-input.test.cjs test/venice-panel.test.cjs test/venice-ui-send.test.cjs docs/venice-recon.test.cjs
```

#### 5. ロケール変更とupstream同期の代償

- rendererのupstream由来12カタログすべてに製品名を追加したわけではない。表示名3キーはja/enだけ。
  基盤のVenice用UI文言と英語fallbackの変更とは分けて扱う。
- 拡張は英語を含め13言語で、旧基盤は全13ファイルの`extension_name`を`Chat On Venice (dev)`へ変更していた。
  今後upstreamを取り込むたびに、この13ファイルで製品名の維持を照合するコストがある。
  同じキーや近接箇所のupstream更新では衝突する可能性があり、rendererのVenice追加キーの末尾競合も別途確認が必要。
  全12／13ファイルが毎回必ず衝突するという意味ではない。

### 不明なこと

- 上流提案の可否は未決定。単独適用の証跡はアプリのbrandingコミットについてであり、Venice基盤全体の上流受入を意味しない。

### 次に確認したいこと

- API最小疎通は未着手。別途指示された範囲で、今回の表示確認とは分けてツール成功率を計測する。

## 再配置後HEADの全体検証とVenice基盤の保守先一本化

### 分かったこと

- Node 22.23.5で、再配置後のclean HEAD `1253e3ef150329f2f435bf6c2af6efc5681b58ef`を検証した。
  `npm test`は全体1回で、ファイル525 passed / 0 failed / 20 skipped（計545）、
  テスト12875 passed / 0 failed / 218 skipped（計13093）。失敗はなく、原因調査のための再実行はしていない。
  既存の218テスト／20ファイルのskipをそのまま保持し、削除・skip追加・assert変更はしていない。
- 同じHEADのCJS6ファイルは100 passed / 0 failed / 0 skipped。
  typecheck、build、darwin-arm64のunpackedパッケージ生成も全て終了コード0。
  パッケージ後のresource／native runtime smokeも成功した。GUIの再起動・Venice実送信は今回行っていない。
- `package.json`に、相対パス6本の`test:venice`を追加した。
  通常の`npm test`の先頭で必ず実行し、失敗時は後続のVitestを止める。
  CIはVitestを直接shard実行するため、Linux `checks` jobにも同じscriptを必須stepとして追加した。
  入口変更後に実際の`npm test -- test/venice-integration.test.ts test/packaging.test.ts`を実行し、
  CJS100件→Vitest2ファイル40件が全成功した。workflowのactionlintも成功した。
- 旧`codex/venice-exec`のtipは`5543094aee1ca147b24d810bcb103152f93ca6d4`。
  v2.1.55との共通祖先からの変更116ファイルは、`c4931465..1253e3ef`の117ファイルと116件重複し、
  旧側だけのファイルは0。重複のうち88件が完全一致、28件が異なる。
  差分には上流2.1.55、branding、検証修正・記録が含まれ、gateway／exec／find本体は一致する。
  2ブランチを並行保守せず、`codex/venice-foundation-and-branding`だけを正にする。
  旧tipは`archive/venice-exec-retired-20261124`へ保存し、旧ブランチはローカル／originとも退役させる。
- `git ls-remote`のpeeled targetで旧archive2本を照合した。
  `archive/brand-dev-name-pre-squash-20261124` → `56a765378da5746866e6cc447b108b5e7c7fe33f`、
  `archive/brand-dev-name-before-isolation-20261124` → `56ebe1b217afc7dab9f69903d310f9685b7a2619`。
  いずれもリモートに存在し、報告済みのcommitと一致した。
- 「基盤102」には利用者可視の動作変更もある。権限は未承認／root未選択から始め、承認の既定はreadのみ
  （検索要求時はread＋find）、write／shellは独立したOFF。一般のcapability設定は変更していない。
  UI senderは選択中モデルを維持し、既定ポート15本もupstreamのまま。
  起動時はcall台帳を読み込むだけで、grant復元・実行・送信は始めない。
  一方、Venice専用の拡張登録、Run→承認→開始、ステップ既定10／上限40は明確な製品動作の追加である。
  scope文書とブランチ説明を「Veniceツール・権限・拡張の動作変更＋独立devブランディング」へ具体化した。
- 上流向けは`c4931465`単体だけと決定した。このSHAは変更せず、基盤と今回の検証入口は自分のリポジトリに残す。
  brandingキーは第1コミットに閉じるが、基盤側のロケール競合リスクは別に残る。

証跡: `outputs/venice-head-verification/`の各log／exit、`tested-head.txt`、`branch-overlap.json`。
パッケージは`release/mac-arm64/Chat On Steroids.app`。分類・保守先・検証入口の地図は`docs/venice-branch-scope.md`。

### 不明なこと

- 追加したCI stepのGitHub runner上での結果は未実測。ローカルの同じcommandとworkflow静的検証は成功した。
- API最小疎通とツール成功率は引き続き未計測。

### 次に確認したいこと

- 上流PRを作成する際は`c4931465`だけを対象にし、Venice基盤を混ぜない。
- API最小疎通は別途承認された範囲で行う。今回の検証は実送信を含まない。

## 2026-11-25 — 退役差分の全件監査とChatGPT再注入の残存

### 分かったこと

- archive `5543094a`と監査開始HEAD `590868eb`を比較し、相違28ファイルを全件確認した。
  全ファイルの分類・理由は`docs/venice-branch-scope.md`の「退役ブランチとの相違28ファイルを全件確認」に掲載した。
  28件とも「こちらが新しい（rebase由来／以降の作業）」で、旧側だけの未移植作業は0件、今回の取り込み0件。
  戻さなかったのは、現行に上流更新・branding・検証修正があり、旧内容に戻すとそれらを後退させるため。
  旧findingsは全文がbyte単位で残り、カタログ13ファイルも旧キー削除0／旧値変更0だった。
  AGENTS／preload／chatの差分は上流更新と完全一致し、main/index／renderer HTMLの差分は単独brandingと完全一致した。
  IPCの削除側も確認し、旧checkpoint確認処理は同じ条件を保ってhelperへ移されたものだった。
- `gh run list`で当該ブランチのCIは0件、`590868eb`のcheck-runsも0件、PRも0件。
  push条件がmain限定なので、今回のブランチpushはトリガー対象外である。
  Actions permissionsはenabled:trueだが、workflow一覧APIは0件、ci.ymlのworkflow取得APIは404だった。
  mainにworkflowファイルがあることは別途確認した。**GitHub runner上のCIは未検証**とする。
  actionlintとローカル実行の成功をCI実行結果として扱わない。
- 「Venice専用」の保証が不完全だった。manifestはChatGPTの静的注入を外しただけで、
  backgroundのrestoreChatgptTab／restoreOpenChatgptTabs／restoreSilentRecordersは残っている。
  service worker起動時、onInstalled、pairing、maintenanceからChatGPTへ動的に
  i18n／DOM adapter／palette／usage／fiber／contentとCSSを再注入できる。
  現物のrestoreChatgptTab関数をVMで実行し、6スクリプトの注入要求を確認した。
  ChatGPT機能は完全撤去されていない一方、従来の初期注入タイミングは失われている。
  通常CoSのファイルは変更していないが、同じChromeで両拡張を使う場合の二重フック経路は残る。
  **通常CoSとの非干渉は未達**としてscopeの既存記述も訂正した。実ページでの再フリーズは起こしていない。
- `git ls-remote`で`archive/venice-exec-retired-20261124^{}`が
  `5543094aee1ca147b24d810bcb103152f93ca6d4`を指すことを再確認した。リモートから旧作業を復元できる。

### 上流PRの表示名：接尾辞だけの案を採用する

- 案A：現行のまま、devを`Chat On Venice (dev)`、prodを`Chat On Venice`、ferroアイコンで提案する。
  fork内では通常CoSとの区別に役立つが、上流CoS自体の製品名・ブランドを変える提案になる。
- 案B：上流はdevだけ`Chat On Steroids (dev)`にし、prodの`Chat On Steroids`とCoSアイコンを維持する。
  「開発版を通常版と取り違えない」という目的を、上流の製品名を変えずに満たせる。
- **案Bを採用する。** このforkのVenice表示は維持する。上流候補の元は`c4931465`だけだが、
  現コミットはVenice名とferroを含むため、そのままの差分ではPRを出さない。
  PR準備時は上流直上にc4931465だけを適用し、接尾辞の変更へ絞り込む。基盤コミットは含めない。
  今回は表示実装・c4931465・PR自体を変更していない。

### 検証件数の再確認

- 今回の変更はscope／findingsだけで、runtime・test・lockfileは全体検証済み`1253e3ef`と同一。
  全体テストは再実行せず、終了コード0の完全ログと現在の545テストファイルを照合した。
  Vitestはファイル525 passed / 0 failed / 20 skipped（計545）、
  テスト12875 passed / 0 failed / 218 skipped（計13093）。CJSは6ファイル100 passed / 0 failed / 0 skipped。

証跡: `outputs/venice-retirement-audit/`の28 patch、locale-retention.json、origin-checks.txt、
chatgpt-reinjection.json、runs.json、actions-permissions.json、workflows.json、remote-archive.txt、counts-confirmed.json。

### 不明なこと・次に必要なこと

- CIのrunner実行結果はない。CIを受入根拠にするには、GitHub側のworkflow登録状態を確認して実行結果を取得する必要がある。
- 通常CoSと同時使用するには、開発拡張の動的ChatGPT注入も止める対応が必要。backgroundの修正は今回行っていない。
- 上流PRはc4931465由来のdev接尾辞案へ絞ってから作成する。API最小疎通は引き続き別作業。

## 2026-11-25 — 手動CIの復旧・ChatGPT注入遮断・上流用ブランチ分離

### 分かったこと

- 28件のうち追加＋削除行数が大きい5件を、archive `5543094a`→監査開始HEAD `9c684b69`で再確認した。
  findings +786/-0、ipc +36/-20、main/index +34/-3、AGENTS +18/-3、panel.visual +16/-5。
  同数はファイル名順。実際の全diffは`outputs/venice-dispatch-and-pr/top-1.patch`～`top-5.patch`へ保存した。
  各削除側も読み、findingsの全文保持、checkpoint確認条件の保持、branding差分一致、上流文書差分一致、
  UI／a11y／通信禁止assertの保持を確認した。再分類0件、旧側だけの作業0件、取り込み0件。
  根拠と再現コマンドはscope文書の「大きい上位5件の実際の差分」に掲載した。
- workflow_dispatchは当初からあった。mainに実ファイルがあるのにGitHubのworkflow APIが404で、Actions画面もNo workflows foundだった。
  既定ブランチを作業ブランチへ一時切替したところworkflowが登録され、CI IDは429223434になった。
  直ちにmainへ戻し、push条件のmain限定・Actions権限は変えていない。
  [GitHubの手動実行手順](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)のCLI経路でdispatchできる状態になった。
  登録確認用run 45426591854は旧HEADなので中止し、最終コード9dd2aa89をrun 45428690299で手動実行した。
- ChatGPT回復注入は「警告だけで許容」せず、`be53004d`で遮断した。
  manifestがVeniceのみならrestoreChatgptTabとreplaceUsageObserverの両方を止め、
  ChatGPT検出時にworkerごとに1回だけja/en catalog経由で1行警告を出す。
  consoleだけでなくactionのbadgeを!、tooltipを同じ警告にして、拡張UIでも気付けるようにした。
  通常CoSにChatGPTを任せるため、この開発拡張で二重フックを維持する利点がないことが理由。
  既存ページに残る旧フックはreloadが必要で、その案内も警告に含める。
  通常のChatGPT登録manifestは従来動作のまま。6回帰テストと関連3ファイル407テストが成功した。
  既存usage observerテストは新しいguard依存をVMへ渡しただけで、assertは変更していない。
- 上流用`codex/upstream-dev-suffix`をv2.1.55から作り、c4931465をno-commitでcherry-pickした。
  Venice名・ferro・診断・icon生成変更を取り除き、表示名実装を`70589d99`へまとめた。後述の906666f2と合わせて上流用は2コミット。
  devはChat On Steroids (dev)、prod名とCoSアイコンは据え置き。
  productNameはChat On Steroids、appIdはcom.chatonsteroids.appのリテラル比較を保持した。
  カタログのChat On Steroidsは元から12言語にあるため、新規ja/en限定の例外はdev名とAboutの2キーだけ。
  旧キーの12言語検査は保持した。typecheck・build、対象7ファイル178 passed / 0 failed / 0 skipped、
  headlessでen/ja・1280/800pxのdev/prod表示、文字切れなし、pageerror 0を確認した。
  macOSのアプリメニューはcheckoutではElectron、packageではproductNameのまま残す。
- フォークはca0a2b2dで同じ70589d99を祖先へ取り込み、Venice機能・旧カタログ・ferro・診断gateを保持した。
  続く`9dd2aa89`はsrc/shared/app-brand-name.tsの定数だけをCoS→Veniceへ変える1ファイル1行の追従コミット。
  productNameから表示名を導かない。上流用ブランチは新規pushのみで上書きせず、PRは作成していない。
- フォークの追従後HEAD 9dd2aa89で、全体npm testを1回実行した。
  CJS6ファイル100 passed / 0 failed / 0 skippedに続き、Vitestは527 passed / 0 failed / 20 skipped（ファイル、計547）、
  12900 passed / 0 failed / 218 skipped（テスト、計13118）。typecheckとbuildも終了コード0。
  フォークの実rendererもheadlessでen/ja・1280/800pxを確認し、Veniceのdev/prod名、文字切れなし、pageerror 0を確認した。
  上流とforkの既存テストを削除・skip追加していない。新規6件の回復注入テストと19件の共有表示名テストを追加した。
- runner実行で初めてWindowsのfixture不整合が見つかった。app-display-name／dev-brandのパス期待値がUnix固定、
  findのnul.txtがWindows予約名、execのprintf／sleep／awk／shがWindowsの既定PowerShellでは無効だった。
  製品側のpath解決・予約名拒否・shell既定は正しく、変更していない。
  36f5dd56で期待パスをpath.joinへ変え、予約名を避け、同じ出力・待機・子processをNode fixtureで生成するようにした。
  native shell経由の実行、stdout/stderr分離、64KiB、callId再取得、失効、descendant killのassertを保持した。
  子processはstdoutのPID receiptで開始を確認し、固定sleepやPID-file pollingを加えていない。
- Mac UIチェックも2件失敗した。verify-setup-guideは英語をcatalog数と別枠の両方で数えていたため、
  言語IDの集合で英語を1回だけ数えるよう直した。同じ906666f2を上流用ブランチへ追記し、37a34a4aでforkにも取り込んだ。
  What's Newはferroに旧CoS folder mark用translateが残り、ink左右15/13pxだった。既存ferroの形・色を維持し、古い光学補正だけを除いた。
  flag判定・pixel許容閾値は変更していない。修正後は対象5ファイル82テスト＋CJS100件と、実Electronの両UIチェックが成功した。
- CI run 45428690299のLinux両shardとCJS100件／typecheck／privacyは成功した。
  修正前の残りjobを止め、最終コード37a34a4aをrun 45431889881で再実行した。
  [修正後run 45431889881](https://github.com/atsu6/chat-on-venice/actions/runs/45431889881)のattempt 2時点では13 job中11 success／2 cancelled、全体の結論はfailureだった。
  Windows全6 job・Linux全3 job・macOSの2 jobが成功し、CJS100件／typecheck／privacyも実runnerで成功した。
  残るUI checks (macOS 2/2)とVerify macOS arm64 (1/2)はrunner未割当・steps 0で、GitHubがhosted runner取得失敗とarm64容量不足を注記していた。
  `gh run rerun 45431889881 --repo atsu6/chat-on-venice --failed`で未実行の2 jobだけを1回再実行した。
  attempt 2も2026-11-25 01:24～01:39 JSTの待機後に同じ理由で開始前キャンセルとなった。成功済み11 jobは再実行していない。
  この時点では実行されたテストに失敗はなかったが、2 jobは未実行でありCI全体は緑ではなかった。
  runner構成やarchを変えず、テストの削除・skip追加・assertの緩和も行っていない。
  証跡はoutputs/venice-dispatch-and-prのci-final-state.jsonとci-macos-*-retry-{job,annotations}.json。
  fcf8a3cfまでは文書だけの更新で、実装・テスト・workflow・依存関係はCI対象37a34a4aから変更していなかった。

### 残る条件

- この時点ではmacOS arm64 runnerの容量回復後の2 job確認が残った。後述のattempt 3では開始できた。
- 旧フックが既に残るChatGPTページは再読み込みが必要。現在のページ操作を中断するreloadは今回行っていない。
- backgroundの全ChatGPT関連機能を撤去したわけではなく、Veniceへの移行自体は継続中。API最小疎通は別作業。

## 2026-11-25 — CI再開とferro前景の中央揃え修正

### 分かったこと

- 旧run 45431889881を`--failed`で再開したattempt 3は、容量不足だった2 jobを実runnerで開始できた。
  macOS arm64の単体テスト・専有テスト・実plugin検証が成功し、全体は12 success／1 failureになった。
  UI checks (macOS 2/2)は37/38成功で、唯一の失敗はWhat's Newの明色アイコン中央揃えだった。
- ローカルの既存`verify-whats-new.cjs --force-device-scale-factor=1`で同じ左右23px／21px、上下18px／17pxの失敗を再現した。
  白いferroの元座標は横23～45、縦約12～54で、中心は34,約33。ティールの台座の中心32,32からずれていた。
  以前のfolder用CSS補正除去は必要だったが、これだけでは前景自体のずれを直せていなかった。
- `5a3fc432`でSVG原本とrenderer spriteの同じpathにtranslate(-2 -1)を設定した。
  pathの形・白とティールの色・台座の位置は変更していない。themeやDPRごとの条件分岐や測定閾値変更も加えていない。
  既存のheadless Chrome手順で原本PNGを更新し、make-iconで追跡対象の拡張アイコン4サイズも再生成した。
  生成script自体とトレイ16/32pxのpixel hintは変更していない。
- SVG原本とspriteのtransform一致、補正値を既存テストへ追加assertで固定した。既存assertの削除・緩和・skip追加はない。
  CJS6ファイル100 passedと関連3ファイル50 passed、typecheck・buildが成功した。
  実ElectronのWhat's New検証はDPR 1/2とdark/lightで成功し、短い画面・ドイツ語・閉じる操作も既存の検証を通った。
  実rendererのen/ja・dev/prod・1280/800pxに文字切れ・pageerrorがないことと、生成アイコンの全レビューサイズも確認した。
  16pxのトレイ用ferroは歯と隙間が残り、22/32/48pxも塗り・輪郭を保持していた。
- 修正はフォーク側だけ。上流候補906666f2は元のCoSマークを維持し、今回更新していない。
  [修正版run 45531914064](https://github.com/atsu6/chat-on-venice/actions/runs/45531914064)で5a3fc432の全CIを実行した。
  attempt 1で13/13 job success、全体の結論もsuccess。Windows／Linux／macOSの全検証とCJS・typecheck・privacyが成功した。
  問題のmacOS UI shard 2は38/38成功・0 skippedで、What's Newも初回成功した。

証跡: outputs/venice-dispatch-and-prのci-attempt3-state.json、ci-attempt3-failed.log、whats-new-dpr1-before.log、
whats-new-dpr{1,2}-fixed.log、ferro-{targeted,typecheck,build,visual}.logとferro-dpr1/、ci-ferro-fixed-state.json、ci-ferro-fixed-ui.log。
生成画像一覧はoutputs/dev-brand/icon-sizes.png。

### 結論と次

- CIのrunner待ちと実際のアイコン中央揃え失敗は解消した。結果の追記だけなので、実装・テスト・workflow・依存関係はCI対象5a3fc432と同じ。
- 次のAPI最小疎通は別作業のまま。上流PRはまだ作成していない。

## 2026-11-25 — 名前の静的ソース確認とコミット対称性の未達

### 名前は定数1箇所で選択する

- 表示名の選択元は`src/shared/app-brand-name.ts:2`のAPP_DISPLAY_NAMEだけ。
  mainの`src/main/app-brand.ts:9,12`がdev判定と接尾辞を決め、同:21,32がnative表示へ使う。
  `src/main/ipc.ts:700`からAppStateへ渡し、`src/renderer/main.ts:1673`と`src/renderer/app-brand.ts:5-7`が既存のt/uiで表示する。
  カタログ・MainTextの型／一覧にある名前は翻訳用の静的データで、別の表示名選択ロジックではない。
- `artwork/app-icon-source.svg:2`のVenice名は非描画のtitleメタデータ。SVGは静的原本で、表示名定数からの生成物ではない。
  `src/renderer/index.html:5,36`のtitle／ヘッダは空bindingで、Venice名の直書きはない。同ファイルに残るCoS本文は別の既存UI文言。
  `electron.vite.config.ts:51`はこのHTMLをビルド入力としている。
- SVGからPNGを描画するのは`test/dev-brand.visual.cjs:13-16`、そのPNGからICO／PNGを出すのは`scripts/make-icon.mjs:26,363-364`。
  ICNSは`electron-builder.yml:117`のPNG入力からbuilderが変換する。SVG／srcのHTMLを定数で生成する手順は無い。
  上流候補906666f2にはSVG原本がなく、元のCoSマークを維持する。ferro関連の差分はフォーク固有であり、上流PR本文へ含めない。
- 「埋め込み2箇所」は確認された事実ではない。両ブランチの全出現・分類・根拠は`outputs/dev-name-source-audit/inventory.md`と同JSONに保存した。

### 追従とCI修正の取り違えを訂正する

- 実際の追従は`9dd2aa895fc487059726dbe4a1a7e175940e657a`。定数ファイル1件、+1/-1だけで、名前以外を変更していない。
- ユーザーが参照した「5ファイル +63/-10」はCI修正側の差分だったとの訂正を受けた。これを追従コミットのstatと結び付けない。
  現履歴のCI修正36f5dd56の`git show --stat`は6ファイル +35/-21であり、前記の比較範囲自体は特定していない。
  fcf8a3cfも追従ではなく、文書2ファイル +21/-1の記録コミットである。

### コミット対称性の検証結果

- 上流側で定数ファイルに触るコミットは`70589d99fb477b17616a46cfa65bb0b956e43cdc`だけ。
  `git show --stat`は17ファイル +180/-11で、定数ファイルは親に無く、このコミットで新規作成されている。
  これは独立したVenice→CoSのrenameではなく、dev表示機能の導入コミットである。
- 70589d99と9dd2aa89のファイル集合は不一致。`git show -R 9dd2aa89`との比較でも完全な逆写像は成立しない。
  HTMLの変更は空bindingの導入であり、余分なrenameとして戻せるものではない。SVGは70589d99に含まれない。
- 現在の定数ファイルと各コミット後の内容は一致する。9dd2aa89の逆差分を現在のフォーク側の内容へ適用した結果も、上流側の現在の内容と一致する。
  名前1行の内容比較は成功したが、これをコミット対称性の合格とは読み替えない。
- コードは増減せず、上流への不要な往復renameや履歴上書きも行わない。
  70589d99を機能導入とrenameへ履歴分割するには、既存上流ブランチのfast-forward限定方針とは別の判断が必要。
  揃わないまま進めない指定に従い、必須の記録訂正とPR本文案の整理だけを行い、受け入れ未達として停止する。

検証資料: `outputs/dev-name-symmetry/verification.json`、`upstream-candidate.patch`、`fork-follow.patch`、`fork-follow-reversed.patch`。

### PR本文案と検証の状態

- 本文案は`docs/upstream-dev-suffix-pr.md`。dev接尾辞、productName/appId据え置きによるパッケージ版のidentity／userData維持、
  macOSメニューがcheckoutではElectron・packageでは本番名のまま残る点だけを記載した。アイコン変更は含めず、PRは作成していない。
- 名前・その他の製品コード、CI workflow、push条件は変更していない。
  手順1の停止条件に当たったため、今回指定された両ブランチのテスト・typecheck・buildは未実行。過去の成功を今回の再実行として報告しない。


## 2026-11-25 — 名前の状態比較を完了し、履歴再構成を不要と確定

### 受け入れ方針と結果

- 以前の「コミット対称性が未成立で停止」という記録は、当時の条件と判断の経緯として残す。70589d99は機能導入と定数ファイル新規作成を兼ねるので、独立renameの逆対が無いことは欠陥ではない。
  今回は利用者の承認により、履歴再構成をせず現在の状態を比較する基準へ切り替えた。既存の共有ファイルの差分を名前だけに縮めることも要求しない。
- 上流の基底名は`Chat On Steroids`、フォークは`Chat On Venice`。両定数にdev接尾辞はなく、定数ファイルの差分は1ファイル+1/-1だけ。
- app-brand.tsの上流8-12行／フォーク9-13行にあるdev判定と接尾辞合成ブロックは、空白を含めて文字単位で同一。画像パス・About設定の既存差分は別扱いとした。
- 全追跡ファイルの`Chat On Venice` grepは上流0件。フォークは32ファイル64行（79出現）で、(a)名前選択の定数1行、(b)説明できるフォーク固有データ63行、(c)説明不能0行。
  (b)には共有ファイル内のカタログ／型／native翻訳キー、拡張の静的UI、合成fixture、文書を含む。デスクトップ表示名の選択ロジックとは区別した。

### 全ヒットのファイル別分類

全ハンク、ヒット行、原文は`outputs/dev-name-state-verification/verification.json`と同Markdown、`patches/`へ保存した。共有は同じパスが上流にもあることを示す。

| ファイル | 分類 | 共有 | 正常扱いの理由 |
| --- | --- | --- | --- |
| `artwork/app-icon-source.svg` | b | forkのみ | SVG原本の非描画titleメタデータ。デスクトップ表示名の選択には使わない。 |
| `docs/development-branding.md` | b | 共有 | フォーク用表示名・資産・確認方法の利用文書。PR本文とは別管理。 |
| `docs/venice-adapter-contract.md` | b | forkのみ | フォーク専用の拡張パネルの操作説明。 |
| `docs/venice-branch-scope.md` | b | forkのみ | フォークのブランチ範囲と過去の製品名変更の記録。 |
| `docs/venice-findings.md` | b | forkのみ | 過去の実測・判断と今回の検証結果の記録。表示名ロジックではない。 |
| `extension/_locales/de/messages.json` | b | 共有 | フォーク専用拡張のextension_name翻訳データ。manifestのロケール置換で使用し、Electron名の定数とは別surface。 |
| `extension/_locales/en/messages.json` | b | 共有 | フォーク専用拡張のextension_name翻訳データ。manifestのロケール置換で使用し、Electron名の定数とは別surface。 |
| `extension/_locales/es/messages.json` | b | 共有 | フォーク専用拡張のextension_name翻訳データ。manifestのロケール置換で使用し、Electron名の定数とは別surface。 |
| `extension/_locales/fr/messages.json` | b | 共有 | フォーク専用拡張のextension_name翻訳データ。manifestのロケール置換で使用し、Electron名の定数とは別surface。 |
| `extension/_locales/ja/messages.json` | b | 共有 | フォーク専用拡張のextension_name翻訳データ。manifestのロケール置換で使用し、Electron名の定数とは別surface。 |
| `extension/_locales/ko/messages.json` | b | 共有 | フォーク専用拡張のextension_name翻訳データ。manifestのロケール置換で使用し、Electron名の定数とは別surface。 |
| `extension/_locales/pt_BR/messages.json` | b | 共有 | フォーク専用拡張のextension_name翻訳データ。manifestのロケール置換で使用し、Electron名の定数とは別surface。 |
| `extension/_locales/pt_PT/messages.json` | b | 共有 | フォーク専用拡張のextension_name翻訳データ。manifestのロケール置換で使用し、Electron名の定数とは別surface。 |
| `extension/_locales/ru/messages.json` | b | 共有 | フォーク専用拡張のextension_name翻訳データ。manifestのロケール置換で使用し、Electron名の定数とは別surface。 |
| `extension/_locales/tr/messages.json` | b | 共有 | フォーク専用拡張のextension_name翻訳データ。manifestのロケール置換で使用し、Electron名の定数とは別surface。 |
| `extension/_locales/vi/messages.json` | b | 共有 | フォーク専用拡張のextension_name翻訳データ。manifestのロケール置換で使用し、Electron名の定数とは別surface。 |
| `extension/_locales/zh_CN/messages.json` | b | 共有 | フォーク専用拡張のextension_name翻訳データ。manifestのロケール置換で使用し、Electron名の定数とは別surface。 |
| `extension/_locales/zh_TW/messages.json` | b | 共有 | フォーク専用拡張のextension_name翻訳データ。manifestのロケール置換で使用し、Electron名の定数とは別surface。 |
| `extension/venice-panel.js` | b | forkのみ | Venice専用パネルの見出し・aria-labelという静的UIデータ。Electronの表示名選択とは別surface。 |
| `src/renderer/locales/en.json` | b | 共有 | フォーク表示名・Aboutの英語3項目と既存の完全英語fallbackデータ。大きい単一ハンクはJSONキー単位でも比較し、既存upstream3キーは同値保持。 |
| `src/renderer/locales/ja.json` | b | 共有 | フォーク用表示名・Aboutの日本語カタログ3項目。読み書き・実行許可の既存翻訳とは別ハンク。 |
| `src/renderer/main-texts.ts` | b | 共有 | 既存t()経路でnativeへ公開するフォーク用翻訳キー。別の名前選択はしない。 |
| `src/shared/app-brand-name.ts` | a | 共有 | デスクトップ表示名を選択する唯一の基底名定数。 |
| `src/shared/main-texts.ts` | b | 共有 | native翻訳公開を許可するフォーク用キー一覧。別の名前選択はしない。 |
| `src/shared/types.ts` | b | 共有 | mainから届くフォーク表示名も許容するAppStateの型。実行時の選択処理ではない。 |
| `test/dev-brand.visual.cjs` | b | forkのみ | フォークのdev/prod表示を検証する合成入力・期待値。 |
| `test/i18n-english-fallback.test.ts` | b | forkのみ | フォーク用表示名の翻訳・fallback検証の入力と期待値。 |
| `test/venice-apply-patch.visual.cjs` | b | forkのみ | フォーク専用の画面検証に使う合成ページの見出し。 |
| `test/venice-exec.visual.cjs` | b | forkのみ | フォーク専用の画面検証に使う合成ページの見出し。 |
| `test/venice-find.visual.cjs` | b | forkのみ | フォーク専用の画面検証に使う合成ページの見出し。 |
| `test/venice-panel.visual.cjs` | b | forkのみ | フォーク専用の画面検証に使う合成ページの見出し。 |
| `test/window-lifecycle.test.ts` | b | 共有 | 既存windowタイトル更新のフォーク名mockと期待値。 |

### 共有ファイルの名前ハンクと非名前の既存差分

| ファイル／ハンク | 内容と保持する理由 |
| --- | --- |
| app-brand.tsのimport追加と`@@ -11,9 +12,15 @@` | checkout／packageのnative画像パス解決とdev Aboutアイコン。表示名のdev判定／合成とは別で、追従9dd2aa89の親から同じ内容 |
| ja.jsonの`@@ -1,6 +1,9 @@` | 名前・Aboutの3キーだけの追加 |
| ja.jsonの`@@ -4002,5 +4005,43 @@` | 既存のread/write/shell/find承認文言。名前ハンクと分離して保持。上流4004キーを同値で残し、追加41キーのうち名前は3キー |
| en.jsonの`@@ -1,5 +1,4132 @@` | 追従前からある包括的英語fallbackカタログ。上流の既存3キーは同値、追加4127キーのうち名前3キー。単一大ハンクのためJSONキー単位でも比較した |
| renderer/main-texts.tsとshared/main-texts.tsの後方ハンク | 既存のChoose foldersというnativeフォルダー選択ラベル。名前3キーの追加ハンクとは分離して保持 |
| extension/_localesの13ファイルの末尾ハンク | extension_name変更とは別の、既存のツール承認・検索・隔離警告文言。全13カタログは追従の親から同じ内容 |

これらの製品コード／カタログは今回は変更しない。sharedHunkReviewには共有ファイルごとの全ハンクと、追従の親との内容比較、JSONキー追加／変更／削除を残した。
rendererの既存上流カタログキーは削除・値変更とも0。拡張13カタログの既存キーで値が違うのは名前差分のextension_nameだけで、キー削除は0。

### 実行時と検証

- フォークの実Electron BrowserWindowで、nativeタイトル・rendererのdocument.title・可視ヘッダが`Chat On Venice (dev)`になったことを確認。実mainの合成モジュール、今回ビルドしたpreload／rendererを使用した。
  userDataと他のstateは検証用に隔離し、外部ネットワークを遮断した。画面画像は`electron-title.png`、実行値と条件は`electron-title.json`に保存。通常のdevアプリやbridgeの二重起動ではない。
- フォーク: branding対象9ファイル210 passed / 0 failed / 0 skipped。npm test入口のCJS6ファイルも100 passed / 0 failed / 0 skipped。typecheck・buildは終了コード0。
- 上流906666f2: 対象7ファイル178 passed / 0 failed / 0 skipped。typecheck・buildは終了コード0。上流worktreeは未変更で、pushしない。
- PR本文案はVenice製品名・アイコン記述0件。dev接尾辞、productName/appId据え置きの理由、native macOSメニュー名の3点だけを保持する。PRは作成しない。
- 検証時HEADはフォークab96dbbd、上流906666f2。今回の変更は文書の追記と現在方針の明確化だけで、履歴・CI・push条件・非名前の既存差分・テスト判定は変更しない。

証跡: `outputs/dev-name-state-verification/`のverification.json／verification.md、constant.patch、app-brand-existing-non-name.patch、fork／upstreamのtests・typecheck・buildログとchecks.exit、electron-title.json／png。

## 2026-11-25 — PR本文・保守コスト・画面確認の再現手順を確定

### PR本文案の確認結果

- `docs/upstream-dev-suffix-pr.md`を全文確認し、`Chat On Venice`は0件、英語のicon／iconsと日本語のアイコン記述も0件だった。
  内容はdev接尾辞、パッケージ版のproductName/appId維持によるidentity／userData保持、macOSアプリメニュー名の3点だけ。
- 上流906666f2の全追跡ファイルでもVenice製品名0件を再確認した。PRは作成せず、上流へpushしない。

### 許容する上流同期コスト

f8a37860時点の分類は32ファイル64行で、そのうち名前選択以外のフォーク固有データが63行だった。
この件数は競合件数ではない。共有ファイルの同じキー・近傍を上流も更新したときにテキスト競合や意味の再確認が発生し得るため、次の維持コストを許容する。
32ファイル全部が毎回必ず競合するわけではなく、フォーク専用の資料・fixture・資産が名前の出現を持つことだけで競合にはならない。

| 共有面 | 許容する維持作業 |
| --- | --- |
| 基底名定数 | 上流同期後もフォークの1行差を維持する。dev判定と接尾辞合成式は共通のままにする |
| app-brand.ts | 上流の表示処理更新を取り込みつつ、既存のnative画像パスとAboutアイコンを誤って落とさない |
| rendererのja/enカタログ、MainText一覧、AppState型 | 上流キーを保持し、名前用のフォーク追加データと既存ツール文言を区別して解消する。enの包括的fallbackデータを縮めない |
| 拡張の13カタログ | 上流の新キーを取り込み、フォークのextension_nameを維持する。これはElectronの基底名定数とは別surfaceの翻訳データ |
| 共有のwindow-lifecycle fixture | フォーク表示名を渡すmockと期待値を対で維持する。productName/appIdの検証までフォーク表示名に変えない |

名前の出現数を減らすための巻き戻しや、上流用ブランチへのフォーク資産追加はしない。取り込み時は、競合箇所の意味と既存の名前・識別子テストで判断する。

### テストfixtureの分類を再点検した

- f8a37860の分類一覧のうち、テスト内の7ファイル9ヒット行を原文で確認した。文字列snapshotファイルへのヒットは0件。
- 共有ファイルは`test/window-lifecycle.test.ts:25,30`の2行だけで、appBrand mockとwindow title期待値を同じフォーク名にしている。
  これは渡された表示名をウィンドウへ反映する検証であり、パッケージの製品識別子がSteroidsであることを検証するケースではない。
- フォーク専用の`test/dev-brand.visual.cjs`と`test/i18n-english-fallback.test.ts`は表示名・翻訳仕様の入力と期待値。
  `test/venice-apply-patch.visual.cjs`、`test/venice-exec.visual.cjs`、`test/venice-find.visual.cjs`、`test/venice-panel.visual.cjs`は外部通信を遮断した合成ページの見出しだった。
- Steroidsであるべきものを誤ってVeniceと分類したケースは0件。`test/app-display-name.test.ts:89-90`と`test/dev-brand.test.ts:195-199`のpackage名・productName・appIdは引き続き既存のリテラルを直接比較している。

### 実Electron画面確認を再実行する

手動harnessはnpm test／CIの収集対象外。作業ルート、Node 22.23.5、導入済みのlockfile依存関係、macOSのGUIセッションを前提とする。
通常のCoSや開発アプリを終了・再起動する必要はなく、検証用userDataと合成stateを使う。外部HTTP(S)を遮断し、Veniceへ送信しない。

```sh
cd /Users/atsu/chat-on-venice
volta run --node 22.23.5 npm run build
# harnessが無いcheckoutでは、下記の再現文書の復元ブロックを先に実行する。
env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron outputs/dev-name-state-verification/electron-title.cjs
```

`outputs/`はGit対象外のため、コマンドだけでは別checkoutにharnessが残らない。
`docs/development-branding-runtime-check.md`へ、前提・復元を含む一連のコマンド・成功条件・検証済みharnessのソースそのものを保存した。
文書から復元できる内容が実行済みのharnessと同一であることを確認した。実行コードは変更していない。
結果は同じ出力先のelectron-title.json／pngで確認でき、成功後約20秒で検証ウィンドウだけが閉じる。

今回は文書だけの更新なので、前回のテスト・typecheck・build・実画面の成功証跡を再利用した。実行したものとして新しいテスト件数を計上しない。
今回の追記と再現文書内の名称は(b)文書データに分類し、既存の表示名選択やテストfixtureは変更しない。

## 2026-11-25 — harnessの正を一本化し、PR本文を確認待ちにする

- 実行するharnessの正は`outputs/dev-name-state-verification/electron-title.cjs`。再現文書からソース全文と復元ブロックを削除し、必要なNode／Electron、ビルド済み成果物、実行ディレクトリ、3面の期待値と実行コマンドだけを残した。実行コードは変更していない。
- 53df4580から`/tmp/runtime-check`へ新規worktreeを作り、修正後の文書の実行ブロックをそのルートで実行した。未追跡の正ファイルが存在せず、Missing canonical harnessで終了コード1。3面確認は未実行で、worktreeは削除した。
  53df4580時点で全文を文書へ保存したことは上記の経緯として残すが、現在の文書の主張は「前提とコマンドを記録」に限定する。別checkoutでは正ファイルを別途用意する必要がある。
- 上流906666f2は2コミット・18ファイル +182/-12。17ファイル +180/-11は70589d99単体であり、もう1件は英語カタログの二重計数を直すsetup検証修正。履歴や候補コードを変更せず、この実数で提出前チェックを行った。
- 候補差分のdocsはdevelopment-branding.mdの9行だけで、workflow・outputsの変更は0件。Venice固有機能やCI基盤の説明は含まれない。
- PR本文は指定の3点を維持し、上流候補のtypecheck・build成功と対象178 passed / 0 failedの検証行だけを追加した。フォークの件数・アイコン・Venice固有機能は含めない。既存の上流検証ログを再利用し、新しいテスト実行とは扱わない。
- PR本文全文と候補のdevelopment-branding.mdの+9ハンクを提示する段階で停止する。push・PR作成は行わない。

## 2026-11-25 — write_stdinをrun所有のgatewayへ接続

### 分かったこと

- 実装commitは`1d1eb1bd`。作業は`/Users/atsu/chat-on-venice`の`codex/venice-foundation-and-branding`で行い、Node `v22.23.5`を確認した。
  先に必要だった2.1.55の取込は完了済み。上流候補`codex/upstream-dev-suffix`は`906666f2`のまま変更していない。
- 新しいshell grantに`core/write_stdin`を追加し、gateway・kernel・拡張service worker・MAINの許可リストを接続した。
  初回の合成結合確認でservice worker側の未接続を検出して修正した。ローカルkernel単体の成功だけではパネルの経路を証明できない。
- 通常のUnifiedExecProcessManagerのpipeはstdinを閉じて起動する。これを一律に開くと既存の終了条件が変わるため、
  Veniceのgateway引数`stdin_open: true`を明示した場合だけ開く内部opt-inを追加した。通常CoSのschema・既定は変更していない。
  stdout / stderrは分離したまま。閉じたstdinへの非空入力は拒否し、空pollは許可する。
- 継続呼び出しはrunのleaseと既存managerの所有者を二重に照合する。別run・別document・未知のIDは入力も出力も拒否する。
  interaction lock待ちで権限が変わる場合に備え、lock取得後にもlive grant / command permissionを検証する。
  同じcallIdは台帳の応答を再取得するだけで入力を二度送らない。失効後の新規呼び出しと確定済み応答の再取得は区別する。
- pipeにはTTYの制御文字処理がないため、Ctrl-Cは文字列として送らず既存のプロセスツリー割り込みを使う。
  Stop / revoke / app終了のkillを引き継ぐ。終了済みプロセスへの非空入力は拒否し、出力が保持されている間は空pollで再取得できる。
- 空pollは出力到着で早く返るため、最後のstdout / stderrと終了イベントが別の応答になることがある。
  固定回数のpollで終了したと仮定せず、必要なら新しいcallIdでrunning:falseまで確認する。
  既定10秒・最大30秒、空pollの最小待機枠5秒は既存managerに合わせた。
- 戻り値のsnapshotは元のexec callIdを保持し、パネルの同じプロセス行へ累積出力を反映する。
  継続のwire callIdとは別物である。既存secrets shield・64KiB上限・textContent・改行・横スクロールを再利用し、UIラベルは追加していない。

### 検証結果

- 追加は`test/venice-write-stdin.test.ts`の13件と`test/venice-write-stdin-panel.test.ts`の2件。
  実kernel・一時フォルダー・実Nodeプロセス・認証HTTPでpoll / input / Ctrl-C / Stopを確認し、
  shell同意、所有権、失効、二重送信防止、Read-only、待機中の権限変更、秘密値mask、出力上限も検証した。
- 既存`test/venice-exec.test.ts`はshell grantのtool配列の期待値2箇所へ新しいtoolを追加しただけ。
  テストの削除・skip追加・assert緩和はない。
- 実装を固定して全体`npm test`を1回実行した。Vitestは**529 passed / 0 failed / 20 skipped（549ファイル）**、
  **12,915 passed / 0 failed / 218 skipped（13,133テスト）**。通常経路のCJS6ファイルも**100 passed / 0 failed / 0 skipped**。
- 最終コードで`npm run typecheck`と`npm run build`成功。`node --check extension/background.js` / `extension/venice-agent.js`も成功。
- `volta run --node 22.23.5 node test/venice-write-stdin.visual.cjs`で実MAIN / ISOLATEDの描画を確認した。
  前提はrepoルート、lockfile依存関係、macOSのChrome。ビルドは不要。全通信をローカル応答/abortにし、実コマンド・実Venice送信は行わない。
  合成モデル4ターンでexec → poll → input → doneが通り、PC / モバイルで同じプロセス行の更新、改行、安全な文字列表示、横スクロールを確認。
  画像も目視し、モバイルのパネルが画面内に収まることとページ例外0を確認した。
- ログ・画像はGit対象外の`outputs/venice-write-stdin/`。再実行できるvisual harnessの正は追跡対象の`test/venice-write-stdin.visual.cjs`。

### 不明なこと・次

- 実Veniceモデルが`stdin_open`と継続操作を選ぶE2E、Windows / Linux実機での今回の入力経路は未確認。
  実Veniceへの送信は行わず、attestation輸送の保留も継続する。
- 第5段階を完了とし、次は第7段階の履歴UI。上流PRの提出保留を維持し、この作業ではpush・PR作成を行わない。

## 2026-11-25 — 現在地と残りのロードマップ

- 分かったこと: HEAD `199bf453`の進捗・計画・検証ログを確認し、`venice-progress.md`をロードマップの正として拡充した。
  0〜6（4.5除く）の実装完了と、実Veniceでの複数ツール作業の成功率が未測定であることを分けて記載した。
  最新の12,915成功とCJS100成功は前段階の有効な証跡を参照し、今回はテストを再実行していない。
- 次の順序: 7履歴UI → 8通知 → 文字作業MVPの実測確認 → 9AX観測 → 10画像 / vision → 11総回帰。
  既存キューの番号順は変えず、Desktopへ広げる前の確認点を明記した。履歴UIを先に作るのは失敗箇所を追えるようにするため。
- 不明なこと: 実モデルでの連続作業の成功率、画像添付の受付とvision対応、対象OSごとの実機受け入れ。
  attestation輸送は既存どおり保留。上流PR提出も開発の前提にはせず、保留を維持する。
- 次に確認すること: 第7段階で既存のsession / recorderとタイムラインを再利用する接続点を調べる。
  今回は文書のみの更新で、実送信・コード変更・push・PR作成は行わない。

## 2026-11-25 — 第7段階: Veniceのタスク履歴UI

### 分かったこと

- 実装commitは`4aae9145`。既存session / recorder / timelineを再利用し、ブラウザのパネルで承認したrunの指示、DOM等のステップ、完了・失敗・停止・再起動中断を表示する。
  見た目は既存の折り畳み行と色・文字・余白に合わせた。新しい履歴DBや別の実行ボタンは作っていない。
- Coreの実記録にはrunIdとwire callIdを添えた。成功したCore呼び出しをページ報告として重複保存せず、
  DOMステップやgatewayでの拒否は「Veniceページからの報告」として区別する。表示データでprovider IDや呼び出し権限を作らない。
- `/venice/run/event`は既存bridge認証に加え、app発行runとChrome由来のsender / documentを照合する。
  step / completed / failedだけを受け付け、クライアントはsessionやgrantを指定できない。
  失効後の新規報告は拒否する。未終了runではステップの重複と内容の変わった同一indexを区別し、最初の終了を保持する。
- 保存ACK後に次のmodel turnへ進み、ACKを失ったときは同じ履歴だけを再取得する。
  保存不能はパネルに明示し、次のステップを実行しない。Stopが終了報告を追い越しても、想定内の失効を実行エラーとして表示しない。
- 起動時は保存済みgrantを履歴照合だけに使い、開始だけ残ったrunを中断にする。grant・stdin所有権・処理は復元しない。
  実装はローカルのタスク履歴であり、Veniceサーバの過去チャットを取り込む機能ではない。
- 長文は既存のStoredText / asset経路を使い、NULと既知の秘密値パターンを保存前に処理する。
  ページ報告の64,000文字上限は切り詰め表示を伴う。2.1.55の記録常時ON仕様も保ち、旧record:falseを有効なOFF設定として扱わない。

### 実画面で見つけた不整合を修正した

初回の全体テストは**12,928 passed / 0 failed / 218 skipped**だったが、実Electronの画面では、
中断したrunにも既存の「最近ツールが動いた」推定が働き、作業中 / Thinkingが残った。
`SessionSummary.veniceRuns`へ未終了タスクを投影し、ローカルVenice sessionの表示に使うよう修正した。
複数runの完了・停止は独立に更新し、通常のconversation付きsessionの従来判定は変更しない。
この一覧はタスクの表示状態であり、生存shellプロセスの一覧・実行権限・同時実行枠とは別である。

### 検証結果

- 追加はbackend 9件、renderer 3件、MAIN / ISOLATED panel 4件の**16件**。
  実store・実kernel・認証HTTP、永続化、ACK再取得、別run / documentの拒否、保存失敗、長文の秘密値除去、
  複数run、中断復元、ja / en、文字列表示、表示時に再実行しないこと、Stop競合を確認した。
- 既存assert・skip指定は変更していない。CJS harnessに履歴専用transport mockと観測を追加し、実backendへの接続は別の追加テストで確認した。
- 表示状態の修正後に全体を再実行し、**532 passed / 0 failed / 20 skipped（552ファイル）**、
  **12,931 passed / 0 failed / 218 skipped（13,149テスト）**。通常経路のCJS6ファイルも**100 passed / 0 failed / 0 skipped**。
  typecheck・buildと変更した拡張JS3ファイルのnode --checkも成功した。
- `test/venice-history.visual.cjs --seed`と`--restore`を別の実Electronプロセスで実行した。
  実store・ビルド済みpreload / rendererと専用userDataを使い、英語5履歴行・6イベントを保存し、
  別プロセスで日本語6履歴行・7イベントとして読み出した。増えた1件は未終了runの中断記録。
  作業中の誤表示なし、入力送信0、ページエラー0を確認し、両方の実描画も目視した。
  通常のCoS / 開発サーバは再起動していない。外部HTTP(S)は遮断し、実Venice送信は行っていない。
- 正のharnessは追跡対象の`test/venice-history.visual.cjs`。前提とコマンドは計画§16、ログと画像はGit除外の`outputs/venice-history/`。

### 不明なこと・次

- 実Veniceモデルによるタスク履歴E2Eと、サーバ側の履歴保持・過去チャット取り込みは未確認。
  attestation輸送は保留を継続する。
- 第7段階を完了とし、次は第8段階の通知。既存通知経路へ、正しいsessionを開く完了・失敗・承認待ち通知を接続する。
  上流用ブランチ・CI・PR提出には触れず、pushも行っていない。

## 2026-11-25 — Venice通知の接続と、OS受付・実表示の切り分け

### 分かったこと

- 実装`848e554c`で、gatewayの保存済み完了・失敗報告とapp所有の承認待ちを既存通知経路へ接続した。
  履歴からは通知を再生せず、通知側の例外で保存済み結果を取り消さない。同一run / 承認要求の通知は一度だけ。
- 完了は既存のturnNotifications設定、失敗・承認待ちは既存needs-you通知と同じ独立扱い。
  フォーカス中のデスクトップ通知を抑え、サウンド・スマホの同意とquiet hours・頻度制限は既存実装を使う。
- クリックは全OSでローカルsessionへ向ける。既存のChatGPT用クリック経路ではSettingsから会話画面へ切り替わらないため、
  Venice専用の固定IPCと既存の一覧ページ外session取得経路を組み合わせた。ChatGPT側の既存経路は変更していない。
  承認IDを指定し、既に失効した通知を他の要求へ振り替えない。クリックは許可・送信を行わない。
- スマホは既定で状態のみ、既存の詳細表示がONならタイトルだけを追加する。生の回答・指示・エラーは送らない。
  Venice通知へChatGPT URLやTelegram返信先・Deny操作を付けると別providerの操作になるため、新しいprovider属性で除外した。
  通常のChatGPTイベントは従来どおり。今回、スマホ・Telegramへ実メッセージは送っていない。

### 検証結果

- 追加は通知制御14件・gateway5件・承認UI / IPC6件・スマホ5件の30件。既存関連を含む13ファイル・104件成功。
  typecheck・build、visual harnessのnode --checkが成功。既存テストは変更していない。
- 実装固定後の全体npm testは1回。**534 passed / 2 failed / 20 skipped（556ファイル）**、
  **12,958 passed / 3 failed / 218 skipped（13,179テスト）**。先行する通常経路のCJS6ファイルは**100 passed / 0 failed / 0 skipped**。
- 失敗は既存の以下3件。元の同じ実行ログで失敗箇所を確認した。
  - `renderer-timeline.part1.test.ts`: `keeps the prior transcript inert until the selected detail arrives and fences A to B to A` のimmediate / deferred traces。
    待機内にCURRENT A ANSWERが出ず、以前のA ANSWERが残った（619行）。
  - `session-list-refresh.test.ts`: `retries via catalog catch-up when a full-size incremental drain read fails and cancels pending drain on hide`。
    待機内にRecovered trailing drain rowが出なかった（995行）。
- 該当2ファイルを単独のVitest実行で確認すると、**145 passed / 0 failed / 0 skipped**で全件成功した。
  フレークとして記録する。非再現の失敗を消すために既存のタイムライン処理・テスト・timeoutは変更せず、全体0 failedとは記録しない。
- 実store / gateway / ビルド済みpreload / rendererを専用userDataで使い、合成clickからSettings→対象session、2件目の承認選択、
  ja / en、失効済みクリック無視、入力送信0・自動承認0・ページエラー0を確認し、実描画を目視した。
  最初はDOM更新直後のcaptureに前フレームが残ったため、描画完了を待ってから画像を保存するようharnessを修正した。

### OS通知の切り分けと残作業

- npm同梱のElectron 44.3.0は、通知を一時ONにしても4件とも`UNErrorDomain 1`で拒否された。
  codesignの実値はlinker署名のみ、Info.plist未束縛・Sealed Resourcesなしだった。
- [Electron公式のmacOS通知仕様](https://www.electronjs.org/docs/latest/tutorial/notifications#macos)を確認し、
  検証用コピーへ既存の`afterpack-macos-adhoc-seal.mjs`を適用した。通常パッケージと同じbundle整備で、
  **4件すべてがshow、failed 0件**になった。元のElectron・通常アプリ・appId・署名方針は変更していない。
- OS受付は確認できたが、バナーの目視とネイティブな実クリックは未確認。
  通知センターのAutomationはClockセレクタを取得できず、CUA / agent-desktopのFn入力も非対応だった。
  このGUI操作依存を残し、受け入れ済みとはしない。利用者に承認されたElectron通知の一時ONは、検証後に元のOFFへ戻した。
- 正のharnessは`test/venice-notifications.visual.cjs`、再実行手順は計画§17。
  ログは`outputs/venice-notification-full-test.log`、`outputs/venice-notification-failure-isolation.log`、
  OS受付は`outputs/venice-notifications-sealed-runtime.log`と`outputs/venice-notifications/native-result.json`。いずれもGit除外。

### 不明なこと・次

- 第8段階は実装済み・実表示受け入れ待ちとして保留。担当はCodex。再開条件は、通知センターを操作できるGUI経路、または利用者による実クリックの補助。
  計画§17の署名整備済みコピーと`--native --inspect`で、OS通知から正しいsessionへ戻ることを実操作で確認したら完了にする。
- その後は既存Web UI経路で文字作業MVPの成功率を測り、それから9のDesktop AXへ進む。
  実Venice・スマホ送信、attestation再送、push・PR作成は今回行っていない。

## 2026-11-25 — 上流PR規約対応とpackaged-runtime smokeでの停止

- 分かったこと: 上流CONTRIBUTING / PRテンプレートの現行内容をAPIで確認した。公開規約にDCO / CLA / Signed-off-by必須や特別なコミット件名・ブランチ名規則は見当たらず、履歴の書き換えはしていない。
  全12翻訳カタログ、契約説明、エッジケース・プラットフォーム・live proof等の必須項目、maintainer編集許可、main追従・検証が必要だった。
- 利用者の追加承認により18ファイル固定を解除し、上流候補だけ全12言語登録と元のlocale監査の復元を行った。
  上流の英語はソース文字列を使うため、未使用の部分en.jsonと専用カウント修正を撤去。AppStateの任意表示名と旧snapshotのfallbackをAGENTS.mdへ記載した。
  21件先行していたmainを通常mergeで取り込み、候補HEADは`4f3e6b5e`。最新main `8721bb1b`基準では27ファイル / +250 / -6。通知・outputs・workflow・findingsはPR差分へ含めていない。
- 元のoriginはGitHubのforkではなかったため、提出用の`atsu6/chat-on-steroids-upstream`を作り、`pr-fork` remoteへ登録した。候補ブランチはまだpushしていない。PRは未作成で、Phase Bには着手していない。
- 上流のtypecheck・buildと通常のnpm run verifyは成功。2つの規定Vitest実行の合計は**511 passed / 0 failed / 20 skippedファイル、12,795 passed / 0 failed / 218 skippedテスト**。
  同じログ内のbranding関連7ファイルは合計178件成功。フォーク側のテスト数とは分けている。
- 停止理由: macOS arm64パッケージの組み立て・ad-hoc seal検証までは成功したが、packaged-runtime smokeが`Cannot find module 'detect-libc'`で失敗した。
  electron-builderには多数の推移依存の解決失敗があり、上流worktreeのnode_modulesは主checkoutへのsymlinkだった。環境・依存収集の問題と表示名実装の不具合は未確定のまま分ける。
- 実Electron用の新しいverify-app-display-nameはPASSを返したが、before.pngのみでafter.png / result.jsonが未生成だった。成功判定を撤回し、harnessの完走と実画面の受け入れを未確認として残す。
  未完了の検証コードは上流候補のローカルcheckpointに保存した。packagingが生成した無関係なTHIRD-PARTY-NOTICESの差分だけを除外し、両worktreeはcleanにした。
- 不明なこと・次: Codexが停止解除後に、上流worktreeだけ独立したlockfile依存関係へ切り替えてnpm ciを行い、UI verifierの途中終了とpackage smokeを直す。
  その後、本文・差分を再提示してPRを作成し、上流ブランチを凍結してから通知へ戻る。詳細な規約a〜d、word-diff、両基準のdiffstat、未提出本文は`outputs/pr-preflight/report.md`。
  今回は上流候補もフォーク側もpushしていない。通常アプリ・主checkoutのnode_modules・通知設定には手を加えていない。


## 2026-11-25 — 件数収支、worktree依存分離、成果物を条件にした表示名検証

### 全体件数の差は削除ではなく、比較対象の違い

- 通知を含むフォーク `b67dad4d` の12,958成功＋3失敗と、上流候補 `4f3e6b5e` の12,795成功を比較していた。
  成功だけの差は163、実行ケースの差は166。`12,961 − 189 − 3 ＋ 26 ＝ 12,795`で説明不能0件。
- フォーク専用25ファイル189件、共有ファイル内のフォーク専用3件、上流mainで増えた9ファイル26件を全数照合した。
  同じ上流ブランチ内でのテストファイル削除・改名・統合は0本。locale監査の例外撤去は既存assert内の対象拡大で、ケース数増減0件。
  ファイル別件数・増減・条件は `docs/venice-test-counts.md`。CJS100件とElectron画面確認はVitest件数に加算しない。
- 前回の3失敗はrenderer-timeline.part1のimmediate / deferred tracesとsession-list-refreshのcatch-up待ち。
  元ログのエラー概要は直前の通知節に残し、テスト・assert・timeoutを緩めない。

### worktreeごとの独立インストール

- 上流worktreeのnode_modulesリンクだけをGit除外のoutputs/dependency-bootstrapへ移動し、上流内でNode 22.23.5の `npm ci` を実行した。
  主checkoutの依存・通常アプリは操作していない。各実体は非symlink、同一device 16777233上でinodeは以下の別値。
  主checkout=102815150、v2.1.55検証worktree=105647304、上流worktree=107103526。
- npm ciは既存の依存インストールを置換する。別checkoutのnode_modules共有は禁止し、それぞれでnpm ciする手順とrealpath確認を上流のdevelopment-branding.mdへ記載した。
  通常のnpm checkout向けの説明であり、上流のNix管理下symlink運用を置き換えるものではない。

### detect-libcとパッケージの検査範囲

- sharp 0.35.4はproduction依存としてdetect-libc ^2.1.2を持ち、dist/sharp.cjsで無条件にrequireする。
  Linux専用として除去できない。元の失敗asarにはsharpはあったがdetect-libcが無かった。
- 独立npm ci後、既存 `npm run dist:dir:mac:arm64` だけで再構築し、asar内のdetect-libc/lib/detect-libc.jsとpackage.jsonの実在を確認した。
  梱包設定・依存宣言・asarUnpackは変更していない。今回観測した失敗は再インストールで直った。
  外部共有リンクによる依存収集不整合と整合するが、過去のnpm ciが主checkout実体を消したことまでは証明していない。
  他の依存配置でのcollector不具合・梱包漏れの可能性も、この1回で解消済みとはしない。
- 同梱Electronで行う既存smokeは終了コードだけでなくJSON値をassertする。
  version=2.1.55、Electron=44.3.0、MCP=true、sharp=0.35.4、vips=8.18.6、生成PNG=95 bytes、PTY=true、tree=program、desktop=trueが成功。
  このsmokeはELECTRON_RUN_AS_NODEによるnative stackの証拠であり、GUI mainの起動とは区別する。ログはoutputs/pr-preflight/package-isolated.log。
- package.mjsが生成したTHIRD-PARTY-NOTICESの473追加／296削除は、上流mainと同一の生成スクリプト・lockfileによるhost依存の出力だった。
  上流の既存Atkinsonフォント告知と当該hostのnative licenseが再生成され、パッケージには生成後の内容が入る。
  本PRへ無関係な生成物を混ぜないため追跡ファイルだけ元の上流状態へ戻し、生成後の実値はoutputs/pr-preflight/packaged-third-party-notices.txtへ保持した。

### 途中終了を成功と誤認しないharness

- `scripts/verify-app-display-name.cjs` のNode親が実行ごとに新しいディレクトリを作り、Electron子の終了後に成果物を検査する。
  Electron側は両状態を撮り終えるまで同じウィンドウを保持する。以前は最初のウィンドウを閉じた時点で終了していた。
- before.png・after.png・result.jsonの実在と通常ファイルを先にassertし、PNGの非空・シグネチャ・異なるbytesを確認する。
  JSON内の旧AppState／devの両状態についてnativeタイトル・rendererタイトル・可視ヘッダとエラー0を確認し、最後にだけPASSを出す。
  以前の成果物やElectronの終了コード0だけでは成功にならない。
- 追加15テストで欠落3種、空画像、同一画像、非PNG、JSON破損・部分結果、誤ラベル、renderer error、古い成果物、早期正常終了を拒否し、PASS最終出力も確認した。
  追加テスト・branding・UI runnerの計3ファイル39件が成功した。既存の削除・skip・assert緩和はない。
- 修復後の実Electron確認は `npm run verify:ui -- app-display-name` で成功し、画像2枚を目視した。
  正の成果物は上流worktreeの outputs/app-display-name/before.png=327,290 bytes、after.png=330,352 bytes、result.json=341 bytes。
  legacyはChat On Steroids、devはChat On Steroids (dev)で、3面すべて一致、errors=[]。
  3成果物を親側検査で確認してから表示名チェックのPASSを復活させた。外部HTTP・ユーザーの実データは使っていない。


### GUI起動と上流の最終候補

- 同じパッケージを実GUIとしても起動した。既存smoke-macos-gui.mjsの検査は維持し、Git除外のコピーで専用userData・CLF_BRIDGE_PORTS=0・COS_DEV_BRAND=1だけを指定した。
  `app started` / `window loaded` / `renderer state ready`の3イベントと10秒の生存を検査し、成功後にこの子プロセスだけを終了した。
  ログはoutputs/pr-preflight/package-gui-isolated.log、最後は `macos-gui-startup-ok arch=arm64 exit=0 signal=null`。
  通常アプリ・開発サーバ・ユーザーのprofileには触れていない。
- 上流の新HEADは `d4c0500b`。全体npm run verifyは**512 passed / 0 failed / 20 skipped（532ファイル）、12,810 passed / 0 failed / 218 skipped（13,028テスト）**。
  前回12,795からの増分15は、今回追加したharness自己検証1ファイルだけである。branding関連7ファイル178件は従来どおり成功。
  typecheckとbuildも成功。画面確認は前記のapp-display-name限定実行で、UI全件をローカル再実行したという意味にはしない。
- DCO / CLA / Signed-off-by必須は現行公開規約に見当たらず、コミットの署名追記・内容書き換えはしていない。したがってDCO range-diffの対象はない。
- `git diff v2.1.55 d4c0500b --stat` は **49ファイル / +949 / -61**。元の18 / +182 / -12から変わっている。
  うちmain取り込み自体が20ファイル / +526 / -55、実PRのmain基準は **30ファイル / +423 / -6**。共有のAGENTS.mdを除いて合計49ファイルになる。
  元の18ファイル固定は規約適合の追加承認で解除済み。最新PR差分の内訳は、表示名コード10ファイル(+62/-5)、カタログ12(+24)、契約・使い方2(+30)、UI proof3(+125)、テスト3(+182/-1)。
  4f3e6b5e後の修復は5ファイル(+224/-51)、追加はfixture・自己検証テスト・既存UI runnerへのNode親配線である。
- main基準の変更パスを全件確認し、Venice名0件、通知・workflow・outputs・findings・package設定・画像素材の混入0件。
  v2.1.55基準に見えるbridge等の変更はmain由来で、実PRには含まれない。


### フォーク全体の再実行で再停止（push・提出は未実施）

- フォークはアプリ／テストコードを変更せずにnpm testを全体1回再実行した。**533 passed / 3 failed / 20 skipped（556ファイル）、12,958 passed / 3 failed / 218 skipped（13,179テスト）**。
  同じ通常経路のCJS6ファイルは**100 passed / 0 failed / 0 skipped**。実行ログはoutputs/pr-preflight/fork-recheck.log。
- 今回の3失敗は前回と同じ集合ではない。同じ実行のログから確認した内容は以下。
  - `test/renderer-state.part1.test.ts:2291` — `offers all six bridge ports, saves numbers, and distinguishes saved choice from the override listener`。30秒timeout。
  - `test/renderer-timeline.part1.test.ts:619` — `keeps the prior transcript inert until the selected detail arrives and fences A to B to A (immediate traces)`。
    CURRENT A ANSWERが表示されず、旧A ANSWERのまま。これは前回の失敗1件と同じ再発。
  - `test/renderer-timeline.part4.test.ts:1132` — `scrolls forward through evicted history with wheel, keyboard and scrollbar, then resumes live deltas`。30秒timeout。
- 最新指示の「テスト赤で停止」に従い、原因を確定するための追加実行・修正へは進んでいない。
  この3件を今回も一括でフレークと判断したり、全体0 failedと記録したりはしない。既存テスト・assert・skip・timeoutは変更していない。
- 上流は全体0 failed、成果物3つ、native runtimeと実GUI smokeまで成立しているが、両ブランチが緑というpush条件は未達。
  **両ブランチともpushなし、PR作成なし**。上流の修復はローカルcommit d4c0500bに保存し、フォークはこの記録と件数比較だけをcommitする。
- 次の担当はCodex。再開は利用者の停止解除後とし、上記3件の原因調査を先に行う。PRの本文と差分の最終提示・fast-forward push・提出は、その後に緑を確認できた時点で行う。
  通知Phase Bは未着手であり、上流に通知や基盤を混ぜない。公開用の英語画像は未アップロードのまま、ローカルで保持している。


## 2026-11-25 — 停止解除後の3失敗の切り分けとrunnerの並列上限

### 単独実行と修正の判断

- 同じ3ファイルを、Node 22.23.5で1ファイルずつ独立実行した。state.part1は71件、timeline.part1は111件、timeline.part4は77件、計259件がすべて成功した。
  同じテスト・assert・timeoutのままであり、#2261で既に入った条件待ちを追加で変更していない。
- 問題のケースの比較（前回の全体 → 単独 → 修正後の全体、ms）:
  - bridge port設定: 32,907（timeout）→ 1,264 → 1,657。
  - A→B→A / immediate traces: 13,975（CURRENT A ANSWERなし）→ 1,148 → 1,461。
  - 双方向履歴スクロール: 30,324（timeout）→ 2,810 → 3,221。
- Vitest 5.0.5のrun時の既定はavailableParallelism−1。この10 logical CPUのMacでは9 workerになる。
  単独timeline workerのRSSは約1.7GBまで増え、当時swap使用も約9GBだった。個別のアプリ操作ではなく、多数のrendererを並列mountする全体実行時の負荷が主な差だった。
  これらの比較から過剰な並列実行を原因候補とし、製品のtimeline処理ではなくrunnerの資源上限を修正した。
- 変更はフォークのvitest.config.tsだけ。`maxWorkers = max(1, min(4, availableParallelism−1))`を既定とし、CLIによる明示上書きは既存どおり。
  低CPU環境で元より並列度を増やさず、大きいマシンでもrenderer-heavyなworkerを際限なく増やさない。
  testTimeout / hookTimeoutは30秒、harness waitForは10秒、retryの既定は0のまま。test / srcの差分は0で、削除・skip・assert緩和はない。

### 修正後の全体確認

- plain `npm test` が **12,961 passed / 0 failed / 218 skipped（13,179テスト）、536 passed / 0 failed / 20 skipped（556ファイル）**。
  先行する通常経路のCJS6ファイルも **100 passed / 0 failed / 0 skipped**。typecheck成功。実行中のscoped process観測でもworker上限4を確認した。
- ケース総数は13,179で不変。前回の失敗3件が成功へ移ったので、12,958＋3＝12,961となる。
  全体所要時間は482.43秒（前回449.23秒）で少し長くなるが、既存の判定期限内で完了するための並列上限として採用する。
  今回の全体成功は、このMacでの並列資源競合という説明を支持する。
- 根拠: outputs/pr-preflight/isolate-state-part1.log、isolate-timeline-part1.log、isolate-timeline-part4.log、fork-bounded-workers.log、fork-worker-samples.json。
  ログ・観測データはGit除外。修正と理由はこのcommitへ保存する。
- 上流候補d4c0500bは変更していない。既存の全体12,810成功／0失敗／218 skip、typecheck・build、成果物3つ、packaged native runtime・実GUI smokeの証拠を再利用する。
  上流mainは8721bb1bのままで候補の祖先。通知・基盤・このrunner上限変更は上流PRへ含めない。
- 両ブランチが緑という条件が成立したので、fast-forward pushとPR提出へ進む。提出先はtotec448-spec/chat-on-steroids、headはatsu6/chat-on-steroids-upstreamのcodex/upstream-dev-suffix。
  提出前に本文全文とmain基準diffstatを提示し、提出後は上流ブランチを凍結する。


### PR提出と上流ブランチの凍結

- runner上限の修正は `7aa17bcb`。フォークのoriginへ53df4580→7aa17bcb、上流候補のoriginへ906666f2→d4c0500bをfast-forwardでpushした。
  上流候補のorigin pushは最初に理由詳細のないremote rejected (failed)となった。branch ruleなし・protected=false・remoteが旧HEADのままと確認し、先行する別branchのpush完了後に直列で再実行すると成功した。forceや権限変更は使っていない。
- 実PRの提出元となるGitHub fork `atsu6/chat-on-steroids-upstream` へcodex/upstream-dev-suffixを新規pushした。
  本文全文とmain基準30ファイル / +423 / -6のdiffstatをチャットに提示してから、次のPRを作成した。
  **https://github.com/totec448-spec/chat-on-steroids/pull/2285** — Distinguish development builds without changing application identity。
- PRの実値はopen / draft=false / mergeable=true、head=d4c0500b、base=main、maintainer_can_modify=true、30ファイル / +423 / -6。
  GitHub上で英語Before / Afterの2画像がどちらも2360×1576で読み込まれることを確認した。実画像・本文は公開用の合成データだけ。
- 上流の自動CIとPR checklistは起動を確認し、記録時点では実行中／runner待ち。ローカル成功とリモートCI完了は分ける。
  本文のローカル事前checkはproblems=[]。提出済み本文はoutputs/pr-preflight/pr-body.final.md、CI観測はsubmitted-pr-checks.json（どちらもGit除外）。
- **上流ブランチはd4c0500bで凍結する。** 以後の通知Phase Bはフォーク側だけで行う。通知の実バナー・クリック受け入れは引き続き未完了で、今回のPR成立を通知検証の完了にはしない。

## 2026-11-25 — Venice通知の判断層とnative配信の分離

### 分かったこと

- 実装commitは`5f5b7fbc`。`desktop-notification.ts`へOSに触らない判断を分離し、nativeコンストラクタ・時計・重複キャッシュ・ログを注入可能にした。
  設定OFF、フォーカス中、非対応、重複の判断を固定した。非対応は無音のno-op、その他の抑制は理由だけをログへ出す。
  完了設定OFFで失敗・承認待ちまで消す変更はしていない。サウンド・スマホの既存同意もそのまま。
- フォーカス判定は破棄済みを除く全`BrowserWindow`を対象にした。クリックはrestore（最小化時）→ show → focus → 対象転送。
  転送前のsession・承認要求の失効確認、終了処理中は表示しない条件、送信や自動承認をしない既存の条件は維持する。
- 5分キャッシュは同じsession・通知種別・承認要求の同一タイトルに適用する。
  タイトルだけの全体共通キーでは、同名の別session、完了直後の失敗、同じチャットの別承認要求まで隠すため、この単位にした。
  読み書き不能はfail-open。nativeの`failed`と同期例外はログへ出し、該当配信の予約を解除する。
  ログ例（注入したOS拒否の単体テスト）は`OS delivery failed`、mainでは`Venice notification: OS delivery failed (operation failed)`となる。
  ログへタイトル・指示・session IDを含めない。
- Windowsは起動直後・single-instance lockと`whenReady`より前に`setAppUserModelId('com.chatonsteroids.app')`を呼ぶ。
  インストーラのappIdとのリテラル一致と起動順をテストで固定した。macOS / LinuxにはこのAPIを呼ばない。
- 新規`desktop-notification.test.ts`の23件が成功。既存の通知・gateway・スマホ・保持・接続通知を含む7ファイル69件も成功。
  typecheck・build・変更CJSの`node --check`が成功。既存Vitestテストの削除・skip追加・assert / timeoutの緩和はない。
- 最初の全体は12,984成功だった。その後の差分確認で終了処理中のウィンドウ再表示を防ぐ既存条件を明示的に維持し、
  関連テスト・typecheck・buildを再確認したうえで最終commit `5f5b7fbc`の全体を取り直した。
  最終結果は**12,984 passed / 0 failed / 218 skipped（13,202テスト）、537 passed / 0 failed / 20 skipped（557ファイル）**。
  通常経路のCJS6ファイルは**100 passed / 0 failed / 0 skipped**。前回12,961＋新規23＝12,984で、既存件数の減少はない。
  最終ログは`outputs/venice-notification-policy/full-test-final.log`、`targeted-final.log`、`typecheck-final.log`、`build-final.log`。
- `test/venice-notifications.visual.cjs`は同じpresenterとクリック用helperを通すよう更新した。
  専用userData・実store / gateway / preload / rendererで、合成clickからのsession / 要求ID選択、失効click無視、ja / en、
  入力送信0・クリックによる承認0・ページエラー0が成功。完了・英語承認・日本語承認の実画像3枚を目視した。
  最初の完了画像は入場アニメーションの途中だったため、有限アニメーション終了と可視の完了行を待つ条件を足した。
  追加時の誤ったphase属性・同一runの先頭開始行を選ぶ条件は、実DOM診断から正しい完了行の照合に直した。製品コードの修正は不要だった。
  外部HTTP(S)を遮断し、スマホ・サウンドはstub。実Venice送信・スマホへの実送信はしていない。
- 署名設定は既存の`mac.identity: null`＋`afterpack-macos-adhoc-seal.mjs`であり、Developer IDは使わない。
  確認できた証明書にDeveloper IDはなく、既存の専用コピー`outputs/venice-notifications/sealed-runtime/Electron.app`を使った。
  `codesign --verify --deep --strict`成功、`Signature=adhoc`、`Sealed Resources version=2`、`TeamIdentifier=not set`。
  これは弱い検証であり、製品パッケージのmain通知経路を実行したことにはしない。

### 不明なことと受け入れ状況

- `--native`は合成確認後にウィンドウを隠し、OSへ別の通知を1件出す。その通知には合成clickを使わない。
  今回は実クリックを90秒以内に確認できず、終了コード1、`No real OS notification click within 90 seconds`となった。
  GUIツールでNotificationCenter / ControlCenterのAX取得はタイムアウトし、バナーの目視も成立していない。
  過去のOS `show`成功と今回の合成遷移成功を、実バナー・実クリックの成功へ読み替えない。
- harnessは実クリック、可視・フォーカス、対象session、送信0・自動承認0、成果物を検査して初めて実クリックのPASSを出す。
  native失敗も専用JSONへ保存し、非0で終了する。合成結果とnative結果を別フィールドで残す。
  Electron通知の一時ONは以前の利用者承認の範囲で実施し、確認後にOFFへの復元をGUIで確認した。
  復元後の負の対照ではOSの`show`が届いても実クリックはなく、JSONの`osClick: false`と終了コード1になった。
  `show`だけを成功にしない失敗経路も、`native-final.log`と`native-result.json`で確認した。
- 残る実機条件はOSバナーの実表示・実クリックと、通常パッケージのmain経路での通知。
  Windowsの実OS通知も未確認。第8段階を完了にはせず、実機受け入れ待ちの保留を維持する。

### 次に確認したいこと

- 次の担当はCodex。OSバナーまたは通知センターを実操作できる環境になった時点で、計画§17のコマンドで実クリックを確認する。
  成功時の`native-result.json`と`native-click.png`に加え、通常パッケージでも対象へ戻ることを確認してから第8段階を閉じる。
- イベント種別が増えたときに通知の合流・全体レート制限を検討する。現在は対象別の5分抑制で止める。
- 変更と検証はローカルだけ。公開pushや第三者への投稿は、宛先・公開内容・影響を日本語で説明して利用者の明示OKを得てから行う。
  Chat On SteroidsのPR #2285と提出用ブランチは変更しない。

## 2026-11-26 — OS実クリックの成立と通常パッケージ用の検証経路

### 分かったこと

- 利用者は時計から通知センターを手動で開けると報告した。Mac全体の故障と判断して再起動する根拠はない。
  agent-desktopはAccessibility / Automation / Screen Recordingがgrantedでも、ControlCenterの`description = "Clock"`の取得で-1719となった。
  自動操作経路の不成立と、通知の製品実装は分けて扱う。
- 利用者にElectron通知の一時ONと実クリックを依頼したところ、専用ad-hoc runtimeが本物のclickを受信した。
  `native-click.log`は`PASS real OS click, focus and local session selection`、終了コード0。
  対象sessionへ戻り、入力送信0・クリックによる承認0・ページエラー0。Electron通知はGUIでOFFへ復元した。
  証跡は`outputs/venice-notification-native-20261126/native-result.first.json`、`native-click.first.png`、`native-click.log`。
- 初回JSONの`focused`はfalseだった。検査時はtrueでassertを通った後、画像保存を待ってから値を再取得していたため、
  その間に別アプリへ戻った状態を保存していた。`test/venice-notifications.visual.cjs`を検査時の値の固定へ修正した。
  既存JSONは書き換えず、この実クリックを修正後のJSON採取の再実測とは扱わない。
- 現在の実装から`npm run dist:dir:mac:arm64`を実行した。ad-hoc sealと署名検証、梱包したMCP / sharp / PTY / tree-sitter / Desktop helperの起動検査が成功。
  ASAR内のmainに現在の重複抑制・OS失敗ログ・Windows identity設定が含まれることも直接確認した。
  既存の隔離GUI smokeは`app started` / `window loaded` / `renderer state ready`と10秒生存を確認し、成功した。
  これらは通常パッケージの通知クリック成功という意味にはしない。
- パッケージ生成で、追跡済み`THIRD-PARTY-NOTICES.txt`の古い生成結果も更新された（`5178ad79`）。
  Atkinsonの既存フォント、lockfileのCodeMirror / MCP等の版、現在のarm64 optional native packageの通知へ整合させた。
  `verify:notices`はproduction 160 packages・catalog 7 entries・native source 730件が成功。依存の版や生成スクリプトは変更していない。
- 新しい正の手順は`test/venice-notifications.packaged.cjs`。本物の`.app`・main・preload・rendererを、空の許可rootと専用userDataで起動する。
  既存`/pair`と認証済みloopback bridgeを使い、tokenは表示しない。UI準備は専用loopback CDP接続だけで行う。
  実行中のlistenerは127.0.0.1のみと確認した。外部モデル・file toolは呼ばず、承認は最後に実UIから拒否する設計。
  通常版は終了・再起動せず、自分で起動したPIDだけを終了する。
- harnessの準備中、初回Setup画面からChatへの移動が必要だった。またCDPのdocument focusをOS windowのfocus代わりに使うのは不適切だった。
  既存のBack to chatを使い、送信直前にagent-desktopのOS window情報を自分のPIDで照合する形にした。判定や待機期限は緩めていない。
  Settings・対象sessionまでの準備と、未確認のまま`stop` / EOFした場合に非0で終わる負の確認が成立した。
  そのログは`package-cancel.log`。harnessはHTTP送信や起動だけではPASSを出さない。

### 不明なこと

- 通常パッケージからの実通知の表示・実クリックは未実施。
  OS設定の「Chat On Steroids」は通常版とappIdを共有するため、一時ONの影響を説明し、利用者へ確認を依頼した。
  返答前には設定を変更せず、承認要求も発行していない。待機用の検証プロセスは終了し、設定はOFFのまま。
- 専用runtimeは実クリックを受信したが、バナー表示そのものを自動撮影した証拠はない。Developer IDなしのad-hoc検証である点も維持する。
  第8段階は通常パッケージの受け入れ待ち。Windows / Linuxの実OS通知は引き続き未確認。

### 次に確認したいこと

- 次の担当はCodex。利用者から通常版共有の通知設定変更と実クリックへのOKが返ったら、計画§17のpackaged harnessを再起動する。
  別アプリの前面化を確認し、`request`から実通知を1件発行する。バナー表示・実クリック・OS focus・対象承認・アクセス未許可を確認し、設定をOFFへ戻す。
- 成果物と検査結果を揃えて第8段階を閉じ、その後に文字作業MVPとDesktop AX観測へ進む。
  製品ソースは`5f5b7fbc`から変更していないため、全体12,984成功／0失敗／218 skipの既存証拠を維持する。今回は全体テストを重ねて実行していない。
  通常パッケージ・GUI smoke・新CJSのsyntax / 中止検査・notices検査を追加で実行した。公開pushや第三者への投稿はしていない。


## 2026-11-26 — 通常パッケージの通知受け入れ完了

### 分かったこと

- `7f56cb27`の`test/venice-notifications.packaged.cjs`を変更せず実行した。通常パッケージ・本物のmain・認証済みloopback bridgeを使う。
  利用者が「Chat On Steroids」の通知を一時ONにした後、承認待ちを1件だけ発行し、利用者がOS通知を実クリックした。
- harnessは終了コード0、`PASS packaged native interaction, focus and pending approval selection; folder access remains denied.`。
  `runtime-nOBI12/result.json`は`packagedMainValidated: true`、`focused: true`、`visible: true`、`minimized: false`、
  `targetSessionId: 2026-11-26-dee22b08`、`folderAccessGranted: false`を記録した。
  直前のOS window情報は同じ対象の`is_focused: false`で、Settingsから目的のsessionと承認画面へ戻る変化を確認した。
- フォルダーは選ばず、write / shellとも未チェック、許可ボタンは無効のまま。画像保存後、harnessが実UIから拒否した。
  `approval-response.json`もHTTP 200と「ファイルの読み取りを許可しませんでした。」を返している。
  クリック待機中にはharnessからclick・任意IPC・focus命令を送っておらず、合成clickによる結果ではない。
- 利用者は右上のバナー表示と、確認後に通知をOFFへ戻したことを明示的に確認した。
  自動取得した画面右上の画像はクリック後だったため、バナー表示の根拠は利用者の目視報告である。
  検証用子プロセスはshutdown sequenceを終え、通常アプリを再起動せずに終了した。
- 証跡の場所は`outputs/venice-notifications-packaged/runtime-nOBI12/`。
  `before.png` 520,282 bytes、`after.png` 383,942 bytes、`before-window.json` 329 bytes、
  `approval-response.json` 112 bytes、`result.json` 298 bytesが実在する。Settings画面と対象承認画面を目視した。
- 通知のmacOS受け入れを完了とし、progressの8を完了へ更新する。
  製品ソース・テストは変更していない。全体12,984成功／0失敗／218 skipとCJS100成功の既存証拠は同じ実装に引き続き適用する。
  今回は全体・typecheck・buildの再実行はせず、未成立だった実パッケージ経路だけを検証した。公開push・PR操作はしていない。

### 不明なこと・検証条件

- 署名はDeveloper IDではなく、既存afterPackによるad-hocの弱い検証。Windows / Linuxの実OS通知は未確認。
- 今回は非フォーカスの可視ウィンドウからの復帰で、最小化済みからのrestoreは実測していない。
  途中報告の「最小化解除」は訂正し、前後ともminimized=falseという実値を残す。restoreは既存の単体テストで確認している。

### 次に確認したいこと

- 次はCodexが文字作業MVPを実測する段階。Veniceへ送る指示・合成ファイル・回数の範囲を日本語で明示し、利用者の確認後に実送信する。
  read / find → patch / exec → stdin / Stopを、実モデルの成功率として集計する。attestationの保留は変更しない。
- Desktop AX観測はこの後の9、画像入力は10、他OSを含む総回帰は11で扱う。


## 2026-11-26 — read / findの実モデル試行を準備

### 分かったこと

- 利用者はVenice.aiの新規テストチャット1件、合成ファイル2個・保存先パス・ツール結果、Web UI経由で最大6送信を承認した。
  read / findのみ、write / shellはOFF、クレジット非消費を確認できるモデルに限定する。公開pushは含まれない。
- `venice-agent.js`の`runTask`はmaxStepsごとに`runTurn`を呼び、各turnの解析失敗は1回だけ再送する。
  この試行はmaxSteps=3として最大6送信に収める。指示でread → find → doneを指定し、自由な課題の成功率とは分ける。
- `outputs/venice-mvp/read-find-20261126-b4b361bd5f/`へ合成2ファイル・計360 bytesを準備した。
  検索1ヒット・行番号・receiptを独立した正解記録と照合し、指示に検索語や正解が含まれないことを検査した。
  正解記録はgrant対象のroot外。`fixture-check.json`は準備成功、providerSends=0、modelAcceptance=not_run。
- 使用中の8766 listenerがないことを確認後、Node 22.23.5で既存`npm run dev`を専用userData・8766固定で起動した。
  `/hello`の4項目だけを取得し、app=chat-on-steroids / version=2.1.55 / bridge=15 / paired=false。通常版は再起動していない。
- Chromeの新規VeniceページをDOMで確認し、既存senderのtextareaは一致、`cos-venice-panel`は不在だった。
  拡張管理画面はブラウザツールのURL制限で拒否された。別のブラウザ操作手段や内部APIで迂回していない。
- 手順と判定は`venice-mvp-check.md`。製品コード・テストは変更しておらず、全体テストは重ねて実行していない。
  開発ビルドと起動の確認は成功したが、実モデル試行は0件で成功率は未測定のまま。

### 不明なこと

- パネル不在の原因は拡張の停止・未読込・注入失敗のいずれか未特定。開発アプリも未ペアである。
- 現行モデル一覧のAuto / プライベート表示だけではクレジット非消費を確認できなかった。
  [公式ガイド](https://learn.venice.ai/guides/how-to-use-the-venice-agentic-chat)の例はKimi K2.5 / K2.6で、現行一覧とは異なる。
  過去の無料モデル名やプライバシー表示を無料の証拠にはしない。

### 次に確認したいこと

- 利用者がChromeの既存「Chat On Venice (dev)」の有効状態を確認し、検証用Veniceタブを再読み込みする。
  Codexはその後パネル表示・8766の接続先・実承認UIを確認し、クレジット非消費を確認できた場合だけ承認済みの1件を実施する。
- パネル操作の代わりにConsoleへコードを注入したり、debug grantを発行したりしない。
  appのread / find各1回の記録と最終summaryを照合してから、初めて実モデルの成否を記録する。


## 2026-11-26 — パネル読込と無料モデルを確認、承認要求で停止

### 分かったこと

- 利用者の拡張有効化後、Codexが検証タブを再読み込みすると`cos-venice-panel`が表示された。既存会話には送らず、新規チャットを準備した。
- 通常UIが取得したモデル一覧のHTTP 200応答を、タブのNetwork観測から読み取った。
  `GLM 5.3 Flash` / `z-ai-glm-5-3-flash`は`usesCredits=false`、`active=true`。UIでも同じモデルを選択した。
  private endpointのreplayやトークン取得は行わず、認証headerも表示・保存していない。最小限の証拠は`model-pricing.json`。
- 合成指示とmaxSteps=3をパネルに設定し、実行した。承認要求が`not_found`で失敗し、実承認ダイアログやモデル送信までは進まなかった。
  この区間のNetworkイベントはtruncated=false / hasMore=false、inference POSTは0件。`attempt-01.json`へ画面状態と失敗段階を記録した。
- `/hello`は通常版8765がpaired=true、開発版8766がpaired=false。両方version=2.1.55 / bridge=15。開発版ログには8766のlistenがあるがprovision記録はない。
  `extension/background.js:1174–1203`の共通探索は8765を先に選び、`handleVeniceBridge`も同じ`call`を使う。
  開発版には`/venice/grant/request`が存在する（`src/main/bridge.ts:3366`）。通常版とVenice開発版を区別する探索ではない。
- 停止条件に従い再実行していない。モデル試行0件・ツール実行0件であり、read / find成功や失敗率には数えない。
  専用アプリは起動したまま、通常版も維持した。コード・テストは変更せず、全体テストを重ねて実行していない。

### 不明なこと

- 通常版への誤接続が疑われる。今回の要求の実ポート自体は直接観測していないため、原因確定とは記録しない。
  browser workerの内部状態や保存tokenを取り出して確認する方法は使っていない。

### 次に確認したいこと

- CodexがVenice用通信と通常版の接続先選択を分け、通常版を止めずに8766の実承認UIへ到達できるようにする。
  通常のChatGPT接続の探索順・同意・token管理を変えず、別アプリへの誤送信を検出する検査を付ける。
  接続が直った後に、承認済みの合成1件を改めて実測する。今回の準備・停止記録は残す。


## 2026-11-26 — Venice接続を通常版から分離し、hello互換性を修正

### 分かったこと

- `328c9571`でVenice専用の接続ownerを追加した。`/venice/`以外の共通探索とtokenは変えていない。
  初版では開発版8766のpaired=trueと、通常版8765のPID72515の継続を確認した。実承認UIへの到達は未確認だった。
- 初版の対象4ファイル421件・typecheck・buildは成功したが、全体では538 passed / 1 failed / 20 skippedファイル、
  12,997 passed / 1 failed / 218 skippedテスト。CJSは100成功・0失敗だった。
  失敗は`test/bridge.test.ts`の`who is allowed to talk to it > identifies itself to an extension without any credential`。
  既存helloが6項目だけという正しい契約に、実装がveniceGatewayを追加していたことが原因。全体は同じログだけで調査した。
- 既存テストは変えず、識別応答を専用`GET /venice/hello`へ分離した。通常`/hello`の6項目は復元した。
  追加テストにも通常helloの正確なキー集合と、Veniceが専用URLを使うことを固定した。
- 修正後の対象5ファイルは1,274成功・0失敗。追加は計15件。typecheck・buildも再成功した。
  実開発アプリでも通常helloの6項目と、専用helloの7項目・veniceGateway=1を検査した。
  通常版のPID72515は維持し、再起動したのは自分の開発用Electronだけ。

### 不明なこと・残る検証

- 互換修正後の全体テストは実行中。初版の1失敗を全体0 failedへ読み替えない。
- 修正版拡張の再読込後、最終構成の実承認UIとread / findは未確認。実Venice送信は引き続き0回。

### 次に確認したいこと

- 開発用拡張を最終ソースへ再読み込みし、既存の合成1件を実承認UIから実測する。
  同意はread / findだけ、write / shellはOFF、最大3ステップ・6送信。完了後はStopでrunを失効させる。
  最終の全体結果と実モデルの成否を別々に記録する。pushはしない。


## 2026-11-27 — 最終コードの全体成功と、拡張読込元の確認待ち

### 分かったこと

- `c846a67d`と同じ最終実装の全体再検証は、539 passed / 0 failed / 20 skipped（559ファイル）、
  12,999 passed / 0 failed / 218 skipped（13,217テスト）。CJSも100成功・0失敗・0skipで完了していた。
  追加は15件。既存テストの削除・skip・assert・timeout変更はない。今回は同じ全体テストを再実行していない。
- 再開時は通常版・開発版とも停止していた。併存検証のため通常版を起動し、その後、専用データ・8766固定で開発版を起動した。
  通常版PID27102 / port8765、開発版PID27481 / port8766を確認し、以後どちらも停止していない。
- 開発版の`GET /hello`は従来の6項目、`GET /venice/hello`はHTTP 200・veniceGateway=1。
  両方のアプリがpaired=trueであっても、それだけではVenice要求が正しい相手へ届いた証明にはならない。
- 新しい検証タブで、通常画面が取得したモデル一覧の`z-ai-glm-5-3-flash`はusesCredits=false / active=trueを再確認した。
  モデル・指示・maxSteps=3を設定したが、承認要求が`venice_app_not_found`で失敗した。inference POSTは0件、観測の欠落・未取得ページはなし。
- 127.0.0.1:8767の識別専用合成サーバを30秒だけ使い、ページ再読み込み時の探索を観測した。pair / ツールは提供せず、tokenや本文は記録していない。
  `/hello`を2件受信し、サーバは正常終了した。ただし通常の拡張通信が含まれる可能性があり、これだけで古いVenice workerと断定しない。
- 記録は`attempt-02-20261127.json`と`hello-probe-20261127.jsonl`。製品コードは変更せず、公開pushもしていない。

### 不明なこと

- Chromeが実際に読み込んでいる開発用拡張のフォルダーは未確認。別コピーや古いworkerの可能性が残る。
  専用URLへ正常に届かない原因を、読み込み元を確かめずに実装不良やアカウント制限とは決めつけない。
  拡張管理画面はツールの制限で操作できないため、利用者のパス確認が必要。

### 次に確認したいこと

- 利用者が「Chat On Venice (dev)」の実際の読み込み元フォルダーを示す。期待するソースは`/Users/atsu/chat-on-venice/extension`。
  Codexは実際のコピーを照合してから修正を適用し、承認済みのread / find実測へ進む。フォルダー未確認のまま追加の再読込を頼まない。
  モデル試行は0件のまま。コードの接続分離は全体検証済みだが、実接続の受け入れはまだ完了としない。


## 2026-11-27 — 開発版が受けた識別URLを確認

### 分かったこと

- 利用者の画像は`/Users/atsu/chat-on-venice/extension/`のファイル一覧だった。正しい候補フォルダーだが、Chromeの拡張登録先・稼働workerの確認画面ではない。
- 開発版プロセスだけに一時的なHTTP観測を付け、検証ページを再読み込みした。8766で受けた識別要求は`GET /hello`が2件、いずれも200。
  最新コードがVenice用に呼ぶ`GET /venice/hello`はこの区間に来なかった。ページ再読み込みだけでは、最新の識別処理の稼働を確認できていない。
- 観測はURLのpath、version / protocol / build、HTTP状態だけで、credentialと本文は記録していない。
  証拠は`dev-connection-trace-20261127.log`。preloadはGit除外のoutputs内だけに置き、観測後はpreloadなしで開発版を起動し直した。製品コードは変更していない。
- 通常版PID27102は停止していない。実モデル送信・ツール実行は引き続き0回。全体12,999成功・0失敗の既存検証は同じソースへ適用する。

### 不明なこと / 次

- この通信には通常の拡張の探索が含まれる可能性もある。コピー違い、複数登録、稼働workerのどれかを断定しない。
- 次はChromeの拡張管理画面にある実際の「Chat On Venice (dev)」のカード・詳細を利用者に確認してもらう。
  フォルダー一覧を登録先の証明と扱わず、ID・読み込み元・エラーの状態を照合してから再開する。追加の再読み込みだけは頼まない。


## 2026-11-27 — 登録先を照合し、実HTTPチェーンと探索失敗を切り分け

### 分かったこと

- 利用者の拡張カードでは通常版と開発版がともに有効。開発版のIDは`hleijnifaijadhccfahnnkbmneboahoh`。
  manifestにkeyはなく、`/Users/atsu/chat-on-venice/extension`からChromiumの
  [GenerateIdForPath](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/components/crx_file/id_util.cc)で求めたIDと一致した。
  先の「読込元フォルダー未確認」はここで解消した。別コピーが原因という仮説は採用しない。登録先の一致だけで稼働workerの更新は証明しない。
- 通常版PID54151 / 8765を維持し、専用userDataの開発版PID54637 / 8766を起動した。
  開発版の専用helloは200・veniceGateway=1。実パネルは承認前に`venice_app_not_found`で停止した。
  Network観測はtruncated=false / hasMore=false、inference POSTは0件。実モデル試行・ツール実行も0件のまま。
- 配布するbackground.jsの`hello`・`fetchBounded`・version header・dispatcherと、実Venice transportを組み合わせる追加検査を作った。
  合成専用の動的ポートへHTTPを通し、`/venice/hello`→`/pair`→`/venice/tools`まで到達した。
  無効なsenderを400で拒否することも確認した。通常版や実開発アプリへテストtokenを送らず、実承認やツール成功の代用にはしない。
- 従来helloはHTTPエラーやfetch例外をすべてnullに潰していた。Venice専用探索だけ、HTTP状態・通信失敗・JSON不正・timeoutを区別して表示する。
  失敗した候補の後も探索するが、通常helloの失敗処理は変えない。credential・本文・任意の例外文字列は画面へ渡さない。
- 対象3ファイル410テスト成功・0失敗、通常経路のCJS100成功・0失敗・0skip。typecheck・build・JS構文検査も成功した。
  新規2件の追加だけで、既存テストの削除・skip・assert・timeoutの変更はない。全体12,999成功の記録は変更前の検証として残し、今回は全体を重ねていない。

### 不明なこと

- 実Chrome workerが専用URLへ到達しない理由はまだ確定していない。登録元の不一致とは説明しない。
  Nodeの実HTTP検査成功だけで、Chrome内の実接続やread / find完走を成功扱いしない。

### 次に確認したいこと

- 利用者に開発版カードだけを再読み込みしてもらい、新しい診断が稼働した状態で要求を1回観測する。
  これは同じ不明なエラーでの盲目的な再試行ではなく、専用URLと候補portの失敗理由を得るための反映作業。
  通常版は維持する。承認済みのread / findだけ、最大6送信・write / shell OFF・pushなしを継続する。


## 2026-11-27 — 通常版併存の接続成功と、新規chatの誤失効を修正

### 分かったこと

- 利用者の開発拡張再読み込み後、通常版PID54151 / 8765を維持したまま、開発版PID54637 / 8766の実承認UIへ到達した。
  登録元の照合に加え、専用アプリへ届くことを確認できた。接続不能は解消した。
- 最初の承認待ちは時間切れだったが送信は0回。再要求の実pickerで専用rootを選び、write / shellがOFFであることを確認して許可した。
  新規チャットへの送信は1回、HTTP 200。Networkは欠落・未取得ページなし。モデルはcore/readを正しく選択した。
- 新規chatは最初の送信で`/chat/agent`から`/chat/agent/<id>`へ同じ画面内で変わる。
  lifecycleがURL変更を一律にrevokeするため、この初回確定でgrantを失効させていた。
  runのcanonical記録はstartedの後すぐstoppedで、tool台帳は未作成。履歴報告拒否が`VENICE_HISTORY_SAVE_FAILED`として見えた。
  ディスクの履歴保存不良が証明されたわけではない。
- その場でパネルStopを実行し、失効済み表示とappのactive=falseを照合した。実モデル試行1件・成功0件、ツール実行0件。
  失敗段階は初回chatのgrant維持。停止後の追加送信はない。証拠はGit除外の`attempt-03-20261127.json`と当該runtimeのcanonical記録。
- backgroundの同じgrant bindingへChrome由来の開始URLを保持し、承認後の空chat→最初のchat IDだけを維持する修正を行った。
  別chatへの次の移動、loading、他origin、開始URL不明、別documentは維持対象にしない。
  app側のtab/document所有者照合やread / write / shellの権限は変更していない。これは§11の初回chat確定の扱いの補正として記録した。
- 追加5件で初回確定の維持・履歴owner、別chatの失効、loading、他origin/旧binding、新documentの継承拒否を検査した。
  通常CJS経路は105 passed / 0 failed / 0 skipped、対象Vitestは5ファイル433 passed / 0 failed、typecheck・build・JS構文検査も成功。
  既存テストの削除・skip・assert・timeout変更はない。今回の変更で全体を重ねて実行していない。

### 不明なこと

- 修正版workerによる実モデルのread / find完走は未確認。合成の回帰検査を実測成功へ読み替えない。
- その後のwrite / exec / stdin実測は、今回のread / find承認に含めない。

### 次に確認したいこと

- 再開時は同じテストチャットと合成2ファイルだけを使い、元の承認の残り5送信以内に制限する。
  maxSteps=3の自動再試行上限は最悪6送信なので、現状のまま再実行せず残予算に収める。
  失敗時停止は維持する。通常版は起動したまま、pushはしない。


## 2026-11-27 — 再開用の残送信予算をパネルで固定

### 分かったこと

- 利用者の再開指示を受け、前回の実送信1回を除いた残り5回を、再試行込みで制限する任意の「最大送信数」を追加した。
  既存パネルの入力列・配色を維持し、空欄時は従来の最大ステップ数×2の動作を変えない。
- `runTask`の送信前検査で、各ターンの初回とJSON再試行を同じ予算へ計上する。
  上限到達後はモデルへ送信せず、理由をパネルと履歴へ返す。read / write / shellの権限と既存のStopは変更しない。
- 明示上限を使う時だけagentのreadyに対応表明を要求し、旧agentが新しい設定を無視する場合は送信前に停止する。
  ja / enカタログの登録、最終1送信での完了、再試行の計数、無効値、パネル経路、旧agent拒否を追加5件で確認した。
  CJS110 passed / 0 failed / 0 skipped、対象Vitest2ファイル17 passed / 0 failed、typecheck・build・JS構文検査・diff checkは成功した。
- 同じテストチャットを再読み込みしたが、実パネルにはまだ「最大送信数」が表示されなかった。
  稼働側は追加機能未反映と判断し、実行しなかった。追加実送信は0回、累計1/6のまま。
  通常版PID54151 / 8765と開発版PID54637 / 8766は維持した。公開pushなし。

### 不明なこと / 次に確認したいこと

- 利用者が開発用拡張だけを再読み込みした後、同じチャットで最大ステップ数3・最大送信数5を設定し、read / findを再検証する。
  新しい入力欄の実画面とread / find完走はまだ確認していない。新規チャットは増やさず、write / shellはOFFを維持する。


## 2026-11-27 — 通常版併存で実モデルread / findが完走

### 分かったこと

- 利用者の開発拡張再読み込み後、新しい最大送信数欄と既存パネルのレイアウトを実画面で確認した。
  同じテストチャットに最大ステップ数3・最大送信数5を設定し、GLM 5.3 Flashを明示選択した。
  無料判定には同日取得済みのusesCredits=false / active=trueを使い、Autoやプライベート表示だけでは判断していない。
- 実承認UIとネイティブpickerで、専用合成rootだけを選んだ。write / shellは未選択。
  正常なUI送信3回すべてHTTP 200で、core/read → core/find → doneが完走した。JSON再試行は0回。
  通信観測はtruncated=false / hasMore=false。Stop後の追加送信も0件だった。
- gatewayの台帳はread / find各1件でstate=completed、sessionのcanonical tool_callも各1件・outcome=ok・host_admitted。
  同じrun/documentとcallIdが両記録で一致し、重複実行の記録はない。
- findは1件・2行目・truncated=false。構造化結果のpath・行番号・行内容を実ファイルと照合した。
  完了summaryは事前保存したroot外の正解と完全一致。canonical開始から完了までは7,047msだった。
- 完了後、パネルStopで失効済みとなり、appのgrantもactive=false。完了履歴はそのまま保持された。
  通常版PID54151 / 8765と開発版PID54637 / 8766は維持した。公開pushなし。
- 実測の集計は、新規チャット1件・run試行2件・完走1件・初回誤失効停止1件・累計4/6送信。
  接続前の失敗はモデル試行へ含めない。修正後の同じチャットでの再開は1/1成功。
  これはツールを指定した小さな接続試験の結果で、自由課題全般の成功率とは分ける。
- Git除外の`attempt-04-observed.json`とcanonical記録を、`verify-live-result.cjs`で照合し`attempt-04-result.json`へ保存した。
  `PASS: real read/find each once, exact summary, 3 sends (4/6 total), grant revoked.`を全assertと保存の後に確認した。
  今回は製品コードを変更せず、前回のCJS110件・対象Vitest17件・typecheck・buildの証拠を再利用した。

### 不明なこと

- 初回の空chat→ID確定を許可維持する修正は合成回帰で確認済みだが、この再開は既にIDがある同じチャットだった。
  新規chat作成時のその分岐を実機で再確認したとは扱わない。
- write / exec / stdinの実モデル経由の成立と、自由課題の複数試行成功率は未測定。

### 次に確認したいこと

- read / findの指定接続試験は完了。次は合成フォルダーのpatch / exec、その後stdin / Stopの小さな実測へ進める。
  今回のread / find承認をwrite / shellや追加送信の許可へ拡大せず、実施範囲と上限を別途利用者へ示して承認を得る。


## 2026-11-27 — 初回URL確定の実機受け入れは再失敗

### 分かったこと

- 利用者が、新規テストチャットをもう1件・同じ合成ファイルのread → doneを最大2送信、累計6以内で確認することを追加承認した。
  write / shellはOFF、通常版維持、pushなしの境界は変えていない。
- 通常UIが取得した最新モデル一覧を受動観測し、GLM 5.3 FlashのusesCredits=false / active=trueとHTTP 200を再確認した。
  パネルを最大ステップ数2・最大送信数2に設定し、実承認UIとネイティブpickerで専用rootだけを許可した。
- 空の`/chat/agent`から新規ID付きURLへ進むhistoryApiイベントが2回あり、同じURLだった。
  モデルPOSTは2件とも200、Networkの欠落・未取得ページなし。DOMでJSON再出力要求の存在を確認した。
- モデルはreadを実行せず、ツールがこのチャット環境に存在しない旨のdoneを返した。
  パネルは履歴保存エラーで終了し、canonical記録はstarted → stoppedのみ、開始から停止まで359msだった。
  このrunにtool台帳・completed記録はなく、受け入れ照合はFAIL・終了コード1。
- Stopを押して失効済みを確認し、appのgrantもactive=false。Stop後の送信は0件。
  累計6/6送信・新規チャット2件なので、実送信はここで停止した。証拠はGit除外の`attempt-05-observed.json`と`attempt-05-result.json`。
- 既存チャットのread / find完走という先の成功は有効だが、初回chat開始の成功ではない。
  read/find課題は2試行中1完走、別枠の初回URL read/done課題は1試行で不合格。課題を混ぜて一般的成功率にはしない。
  製品コードは今回変更しておらず、合成テストを重ねてPASSで上書きしていない。

### 不明なこと

- 失効を起こした実際のChrome changeInfoと、稼働workerが持つlifecycle処理の版は未観測。
  現行ソースにはloading時の無条件失効が残るが、それが今回通ったとまでは証明していない。
  [Chrome tabs.onUpdated](https://developer.chrome.com/docs/extensions/reference/api/tabs#event-onUpdated)のstatus / URLと、document IDの同一性は別の観測である。
- モデルは外部実行ツールをVeniceネイティブのツールと混同した可能性がある。拒否文は観測したが、プロンプト変更で解消するかは未検証。
- `47288b30`の合成回帰成功は残すが、「初回URL誤失効が直った」という実機の受け入れは成立していない。

### 次に確認したいこと

- 認証情報を出さず、失効直前のChromeイベントと稼働worker版を照合し、通った分岐を特定する。
  URLの例外を推測で増やしたり、別chat / 別documentの拒否を外したりしない。外部実行プロトコルの説明は別の論点として確認する。
- 送信予算は使い切った。修正後の実送信には新しい範囲・回数の承認が必要。patch / execの実測へはまだ進めない。


## 2026-11-27 — モデル送信なしでworker版とナビゲーションを診断する

### 分かったこと

- 未解決の失効イベントを取るため、既存localIdentityへ明示的な診断指定を追加した。
  引数なしの3項目の契約は維持し、既存のlocal-readテスト5件も変更せず成功した。
- 診断はURLの`cos_venice_diagnostics=1`で有効化し、既存パネルのメッセージ欄へ技術データとして表示する。
  UIの構成・配色は据え置き、通常時は新しいChrome呼び出しを増やさない。
  `off`指定で記録を止めて返し、タブを閉じた場合も消す。新しいgrantやモデル送信は開始しない。
- workerの識別は`initial-chat-url-1`。これは現行の初回URL例外と無条件loading失効の処理を表す版であり、修正成功の印ではない。
  記録は明示した1タブ・16件・workerメモリのみ。pathは180文字までで、query / hash / credential / 指示 / 回答は含めない。
  各イベントは実際に通ったrevoke-loading / retain-initial-chat-id等を記録するが、失効判断や権限は変えていない。
- 追加4テストを含む通常CJS114 passed / 0 failed / 0 skipped、別実行の既存local-read5件も成功。
  対象Vitest3ファイル410 passed / 0 failed、typecheck・build・JS構文検査・diff checkも成功した。既存テストの削除・skip・判定緩和はない。
- Chromeの既存テストタブで診断URLを開いたが、メッセージ欄は空でworker版もイベントも取得できなかった。反映は未確認。
  Networkで観測できたinference POSTは0件だが、バッファにtruncated=trueの区間があり、完全観測とはしない。
  実行ボタンを押す操作・モデル実行・grant作成は行っていない。累計の実送信は6/6のまま。
- OFF用URLへ移動し、自分の診断専用タブを閉じた。既存の成功チャットは変更していない。通常版と開発版の停止・公開pushは行っていない。

### 不明なこと / 次に確認したいこと

- 実際に動くworkerの版と、初回失効のChromeイベントは依然未観測。表示が空というだけで旧workerが原因と断定しない。
- 利用者に開発拡張だけを再読み込みしてもらい、上の送信しない診断手順を実施する。
  取れたイベントと版を既存ライフサイクルへ突き合わせてから修正を選ぶ。許可範囲や6送信の上限は広げない。


## 2026-11-27 — historyApiのloading誤判定を実測し、document照合へ修正

### 分かったこと

- 利用者が開発拡張を再読み込みした後、専用タブの空agent画面でworkerRevision=`initial-chat-url-1`・recording=trueを確認した。
  旧版混在を推測する段階から、現に動く処理の版を照合できる段階へ進んだ。
- サイドバーで既存の合成テストチャットへ移動すると、CDPのhistoryApi遷移とworkerのloading+URLを観測した。
  回収5件のrecord 3はchangedPath=currentPathのID付きchat・pendingPath=null・decision=`revoke-loading`。
  URL例外より先にloadingで失効処理へ入る現行コードの穴が、モデル送信なしの同種遷移で確認できた。
  この試験に有効なgrantはなく、過去の失敗時のchangeInfoを回収したわけではない。
- 診断OFFのrecording=falseと5件の記録を回収し、専用タブを閉じた。新しいgrant、実行ボタン、モデル送信は使っていない。
  Networkの観測分のinference POSTは0件だが、truncated=trueの区間があり完全観測とはしない。累計の実送信は6/6のまま。
  実イベントとcleanupはGit除外の`navigation-diagnostic-observed.json`へ保存した。
- 修正候補のworker版は`initial-chat-document-2`。通常CoSの既存route listenerと同じく、承認時document IDを指定した
  ISOLATEDの`location.href`読取と、Chrome由来InjectionResultのframeId / documentIdでloading+URLを判定する。
  [Chrome scripting仕様](https://developer.chrome.com/docs/extensions/reference/api/scripting#type-InjectionResult)のdocument指定・結果IDを使い、新しい権限は追加しない。
  初回ID確定と同じURLの重複だけを保持し、別chat・新document・pending navigation・URLなしloading・証明不一致は失効させる。
- 照合はtab queueの外で行い、Stopや再承認を待たせない。完了後に同じrequest / document / runかを再検査し、
  遅い照合結果が失効済みrunを復活させたり、新しい承認を取り消したりしない。通常CoSのlistenerは変更していない。
- 追加7テストで観測パターン・重複通知・所有者保持・証明失敗・別chat / document・reload・Stop競合・再承認競合・不正URLを検査した。
  既存テストの変更は診断版文字列の期待値3箇所だけで、assert / timeoutの緩和、削除、skip追加はない。
  Node 22.23.5で全体`npm test`を1回実行し、Vitestは13,001 passed / 0 failed / 218 skipped、
  ファイル539 passed / 0 failed / 20 skipped、先行CJSは121 passed / 0 failed / 0 skippedだった。
  直前の全体12,999件との差2件は、既存の`8d93f935`が追加した専用hello実HTTP連結と探索失敗診断の2テスト。
  今回の7件はCJS114→121の増分であり、Vitestと混ぜない。別実行の既存local-read5件、typecheck・build・JS構文検査・diff checkも成功した。
  検証ログは同じGit除外ディレクトリの`document-proof-*.log`。

### 不明なこと / 次に確認したいこと

- この候補のChrome反映と、新規チャットでの実モデルread → doneの受け入れは未完了。
  前の失敗に含まれたモデルの外部実行プロトコル認識も別の問題として残る。既存チャットのread / find成功は有効なまま。
- 6送信を使い切っているため、実モデルへの再送は新しい範囲・回数の承認まで実施しない。write / shellの実測へも広げない。
  通常版PID54151 / 8765と開発版PID54637 / 8766は維持し、公開pushは行っていない。


## 2026-11-27 — 外部JSON実行の説明を明確化し、追加2送信枠で再開

### 分かったこと

- 直前に提示した「新規チャット1件・read → done・最大2送信」に対し、利用者が開発継続と自動承認を指示した。
  この枠に限定して再開する。旧6送信の消費記録は保持し、累計上限8・追加枠の消費0。
  read対象は同じ合成guide.txt、Web UI・無料確認・write / shell OFF・通常版維持・pushなしを継続する。
- 前の拒否回答は、このチャットにcore/read等のツールはないと述べていた。外部実行との区別が伝わっていない可能性があるため、
  CONTRACTに、JSONをChrome拡張が外部アプリまたは作業タブで実行し、結果を次のメッセージで返すことを明記した。
  モデル自身が実行したと主張しないことと、実行側がgrant / root / ツール権限を検査することも明示した。
  ツール登録、実行処理、JSON形式、再試行、権限は変更していない。
- 診断表示へagentProtocolRevision=`external-json-1`を追加した。worker版だけでなく、実送信前にMAINの説明の反映も確認できる。
  通常のready出力・引数なしlocalIdentityの契約は変えていない。
- 説明と実際の外部read → 結果返却 → doneを2送信内で検査するテストを2件追加し、既存パネルの版確認も強化した。
  Node 22.23.5でCJS123 passed / 0 failed / 0 skipped、対象Vitest3ファイル24 passed / 0 failed、typecheck・build・JS構文検査・diff checkが成功。
  直前の全体検証は`cd966778`の13,001 passed / 0 failed / 218 skipped・539成功 / 20skipファイル。
  今回の差分はCJSと対象Vitestで検証し、全体を安心のために重ねてはいない。既存テストの削除・skip追加・assert / timeoutの緩和はない。

### 不明なこと / 次に確認したいこと

- Chromeでworker=`initial-chat-document-2`とagent=`external-json-1`の反映を確認してから、新規チャットの実測へ進む。
  この時点では追加送信もgrant作成もまだ行っていない。説明変更によって実モデルの拒否が解消するかは未確認。


### 送信前の実Chrome確認

- `a9dae156`のコミット後に専用の空agent画面を開くと、workerRevisionはまだ`initial-chat-url-1`だった。
  agentProtocolRevisionも表示されず、今回のMAINとworkerの変更は稼働拡張へ未反映と判断した。
- そのまま実行せず、OFF用URLでrecording=falseを確認した。モデル送信・grant要求は0、追加2送信枠は未消費。
  証拠はGit除外の`attempt-06-preflight.json`。専用タブは手動の拡張再読み込み後の継続用に保持した。
- Chromeの拡張管理画面への自動操作は利用できないため、利用者による開発拡張だけの再読み込みを待つ。
  通常版を終了したり、別の操作経路でこの制限を迂回したりしない。反映後は同じ追加2送信枠で再開する。


## 2026-11-27 — 実runでURLなしloadingも観測し、document離脱と分離

### 分かったこと

- 継続指示後に専用タブを再読み込みすると、worker=`initial-chat-document-2`、agent=`external-json-1`を確認できた。
  通常画面の最新HTTP 200カタログ2件でGLM 5.3 FlashのusesCredits=false / active=trueを照合し、Autoではなく明示選択した。
- 実承認UIとpickerで同じ合成rootだけを選び、write / shell OFFを確認した。maxSteps=2・maxSends=2で新規チャット1件を実行した。
  モデルは1送信・HTTP 200で正しいcore/read JSONを返した。JSON再試行0。外部実行の説明後にread要求が成立した観測であり、一般的な成功率には広げない。
- 実runの診断record 4では`retain-initial-chat-id`を通り、その43ms後のrecord 6でchangedPath=nullのloadingが`revoke-loading`へ入った。
  初回URLの例外は通っていたが、「URLなしloadingはreload」という残る仮定が反証された。
  canonicalはstarted → stoppedだけ、開始549ms後に停止していた。tool台帳・canonical tool_call・completedはいずれも0。受け入れはFAIL。
- Stopの失効済み、保存grantのactive=false、診断OFFのrecording=falseを確認し、専用タブを閉じた。
  実行中のNetworkはtruncated=false / hasMore=falseで1POSTだった。Stop後の診断回収区間にはtruncated=trueがあり、そこは完全観測とはしない。
  証拠と不合格判定はGit除外の`attempt-06-observed.json` / `attempt-06-result.json`。累計7/8送信・3チャット。
- 新候補`document-loading-3`は、URLなしloadingでもChromeのtab URLと、所有documentを指定したInjectionResultを照合する。
  保存済みURLだけで保持せず、Chrome側のdocument / frame / locationと、照合後のtab URL・pending navigationを検査する。
  別chat・別document・pending navigation・証明不一致・不明なtabは引き続き失効する。
- 実ページ離脱はISOLATEDのpagehideでもrevokeLocalを送る。離脱中のStop / pagehideを拒否しないよう、所有documentの失効だけはpending navigationの検査より前で受け付ける。
  Chrome由来senderのorigin / frame / documentとbindingの一致は維持し、遅い旧documentの通知は新しい承認を取り消せない。
  pagehide通知が届かない場合のpending / document不一致 / 新document通知による失効も残す。
- 実測順序、URLなし通知での否認、実bridgeのpagehide、旧documentの遅延通知、MV3再起動、不明なtabを追加6件で検査した。
  既存reloadケースには、実際の離脱に対応する失効通知を入力へ補った。失効・実行拒否のassertは同じままで、loading単独をreloadとみなすfixtureの仮定を訂正した。
  他の既存変更はworker版の期待値3箇所のみ。テスト削除・skip追加・assert / timeoutの緩和はない。
- Node 22.23.5でCJS129 passed / 0 failed / 0 skipped、既存local-read5件、対象Vitest6ファイル434 passed / 0 failed、typecheck・build・JS構文検査・diff checkが成功した。
  追加テスト1件の初回失敗はVM配列のprototype差で、既存cloneヘルパーを通して厳密比較を維持して直した。ログは`status-only-loading-*.log`。
  全体の直近結果は`cd966778`の13,001成功・失敗0・218skipで、今回の候補に対する全体再実行ではない。
  通常版PID54151 / 8765と開発版PID54637 / 8766は維持し、公開pushは行っていない。

### 不明なこと / 次に確認したいこと

- 新候補のChrome反映と、新規chatでのread → done完走は未確認。実測で失敗した入口を完了扱いにしない。
- 追加枠は1送信残るが新規chat1件を使っている。新しい2ステップ試験へ勝手に転用せず、次の範囲と上限を利用者へ示してから実送信する。
  write / shellの実測、Desktop、認証 / attestation、pushには進めない。


## 2026-11-27 — 新規チャットのread → doneと初回URL許可維持が完走

### 分かったこと

- 利用者が拡張再読み込みと、累計9送信・新規チャット1件・最大2送信・pushなしを明示承認した。
  実パネルでworker=`document-loading-3`、agent=`external-json-1`を確認した。ソースは`a8715da4`。
- 最新カタログ・モデル選択肢のHTTP 200応答からGLM 5.3 Flashのactive=true / usesCredits=falseを再確認し、明示選択した。
  実承認UIとネイティブpickerで従来の合成rootだけを許可し、write / shell OFF・maxSteps=2・maxSends=2を維持した。
- 空agent画面から新規チャット1件を作り、core/read → doneが2送信で完走した。両POSTはHTTP 200、JSON再試行0。
  受け入れの正解は指示に含めず、guide.txtの3行目と事前保存の検索語を使った。
- 診断record 4は`retain-initial-chat-id`、record 6はURLなしloadingで`retain-proven-document`だった。
  前回実runで失効した2段階のイベントを今回も通り、同じ所有documentのまま完了まで進んだ。
- gateway台帳とcanonical tool_callはread各1件・同じrun / callId / document、state=completed・host_admitted / outcome=ok。
  読取path・全文を実ファイルと照合し、completedのsummaryが事前正解と完全一致した。canonical開始から完了までは4,784ms。
- パネルの完了・read / done各ok:true・Stop後の失効済みはAXで確認した。保存grantもactive=falseで、completed履歴はそのまま保持された。
  診断OFFのrecording=falseを回収し、専用タブを閉じた。補助crop画像は無描画だったため外観の画像証拠には採用していない。
- 実行から診断回収までNetworkはtruncated=false / hasMore=false、Stop後の追加モデルPOST0。
  送信前の初期ページ読込にはtruncated=trueがあったが、モデル選択後の新しい観測区間とは分けて記録した。
  今回2送信で累計9/9・4チャット。read/find課題は2試行中1完走、別枠の初回URL read/done課題は3試行中今回1完走・以前2停止。
- Git除外の`attempt-07-authorization.json` / `attempt-07-observed.json`と実storeを`verify-initial-chat-result.cjs`で照合した。
  全assert・結果JSON保存の後にPASSを出し、`attempt-07-result.json`はaccepted=true・終了コード0。
  許可root、read1件、原本、所有者、正解、履歴、両loadingの保持、2送信と累計9、Stop失効を検査した。再照合はモデルへ送らない。
- 今回の製品コード変更はなく、`a8715da4`のCJS129件・対象Vitest434件・local-read5件・typecheck / buildの証拠を再利用した。
  通常版PID54151 / 8765と開発版PID54637 / 8766は起動を維持した。公開push・PR操作は行っていない。

### 不明なこと

- 実Veniceモデル経由のwrite / exec / stdin、自由課題の複数試行、Windows / Linuxの実機受け入れは未実施。
  今回は新規開始のread → doneという小さな課題の成功であり、read/findの既存成功とは課題別に記録する。

### 次に確認したいこと

- 読む・探すと新規チャット開始の受け入れは完了。次は合成フォルダーへのpatch / exec、その後stdin / Stop。
  現在の9送信枠は消費済みなので、追加送信とwrite / shellの独立した承認範囲を示してから実測する。
  attestation / 認証再現・Desktop・pushへは広げない。


## 2026-11-27 — 実モデルのapply_patchが書き込み単独許可で完走

### 分かったこと

- 利用者が、合成フォルダーでのwrite / exec実測・通常版を維持・pushなしを明示した。
  作業をwriteだけ / shellだけの2runへ分け、それぞれmaxSteps=2・maxSends=2、合計最大4送信とした。
  ソースは`fef9da57`。製品コード・既存テストは変更していない。
- 実パネルでworker=`document-loading-3`・agent=`external-json-1`を確認した。
  通常ページで取得した最新HTTP 200のモデル選択肢・カタログからGLM 5.3 FlashのusesCredits=false / active=trueを照合した。
  初期ページ読込のNetworkにはtruncated=trueがあったため、実run開始時に観測区間を切り直した。
- 新規の合成rootは事前にchallenge.txtだけを置き、patch-result.txtが無いことを記録した。
  実承認UI・ネイティブpickerでそのrootだけを選び、write ON / shell OFFでこのrunだけを許可した。
  固定patchの適用前diffがパネルに表示され、core/apply_patch → doneが2送信・HTTP 200で完走した。JSON再試行0。
- 実台帳はapply_patch1件・completed、canonical tool_callも1件・host_admitted / outcome=ok。
  patch引数・callId・所有document・保存grantを照合した。patch-result.txtは正確に`patched=ok\n`、challenge.txtは変更なし。
  canonical履歴はstarted → completed、summaryは`PATCH_APPLIED`。開始から完了まで4,810msだった。
- Stop後にパネルの失効済みと保存grantのactive=falseを確認した。write=true / shell=falseの独立状態も実storeで照合した。
  実run区間のNetworkはtruncated=false / hasMore=false。新規chatは今回1件、追加2送信で従来9回から累計11回。
  write課題は1試行中1完走。これを自由課題や長時間プロセスの成功率には広げない。
- 証拠はGit除外の`outputs/venice-mvp/write-exec-20261127-147df9e76f/`。
  authorization / preflight / write-observed / write-store-evidenceを保存し、`verify-write.cjs`で実store・実ファイル・履歴・権限・送信数を再照合した。
  全assertとwrite-result.json保存の後にPASSを出し、accepted=true・終了コード0。再照合でモデル送信・ツール実行は行わない。
- 通常版PID54151 / 8765と開発版PID54637 / 8766の起動を維持した。再起動・push・PR操作はしていない。
  製品コード無変更のため、既存のCJS129件・対象Vitest434件・local-read5件・typecheck / buildの証拠を再利用し、全体テストを重ねていない。

### 不明なこと / 次に確認したいこと

- 次のshell-only runは未実施。固定Nodeコマンド1回が作成ファイルを検査し、合成challengeをstdoutへ、別の合成markerをstderrへ出す。
  モデルのdoneは指示に含めていないchallengeの一致で判定する。write OFF / shell ON・同じchat・追加最大2送信とする。
- shell許可はフォルダー内の隔離ではなく、利用者権限で外部ファイル・ネットワークにもアクセス可能になる。
  今回は通信・追加書き込みのない固定コマンドだけを予定し、実行直前の明示確認を求めた。回答前にshell grantやモデル送信を始めない。
  stdin / 長時間プロセスのStop、Desktop、認証 / attestation、pushは今回ここまでの実測に含まない。


## 2026-11-27 — shell単独許可の固定execも完走、HTTP観測不足は分離

### 分かったこと

- shell権限が選択root内に隔離されず、外部ファイル・ネットワークにも及ぶことを説明して確認を求めた後、利用者から「開発を続けて」と継続指示を受けた。
  準備済みの同じchat・固定Node22コマンド1回・maxSteps=2 / maxSends=2を継続した。HEADは`9473d468`、前回から製品コード変更なし。
- 実承認UI・ネイティブpickerで同じ合成rootだけを選び、write OFF / shell ONを確認してこのrunだけ許可した。
  モデルのcore/exec_command引数は事前記録と完全一致した。コマンドは合成2ファイルを読むだけで、通信・追加書き込みをしない。
- 実台帳はexec_command1件・completed。canonical tool_callも同じcallId・所有documentでhost_admitted / outcome=okだった。
  exitCode=0 / running=false、stdoutのJSON・stderrのmarkerが期待値と完全一致し、パネルにも分離表示された。
  stdoutから得たchallengeとdoneのsummaryが一致した。答えは指示に含めておらず、合成2ファイルはどちらも変更なし。
- 履歴はstarted → completed、開始から完了まで4,828ms。exec課題は1試行中1完走。
  完了後にStopでパネルの失効済み・保存grantのactive=falseを確認した。既に終了したプロセスなので、生存中プロセスのkill検証とは数えない。
- 同じchatにpatch / done / exec / doneのモデル応答4件を確認した。execは2応答とmaxSends=2の完走から論理送信2回・JSON再試行0と照合した。
  writeと合わせて今回4/4回、過去9回との累計は論理送信13回・テストchat累計5件。送信枠の追加消費はしない。
- **execの独立したHTTP観測は未成立。** 継続ターンの開始でNetwork.enableを再発行せず、実runのCDPイベントは空だった。
  これはPOST 0件を意味しない。execのPOST ID・HTTP statusを記録できず、2回という値はHTTP件数ではなく画面と送信予算の照合値。
  後から観測を有効にした終了処理区間もtruncated=trueで、Stop後のPOST総数0とは断定しない。観測だけのために再送はしなかった。
- 診断OFFのrecording=falseを確認して専用タブを閉じた。通常版PID54151 / 8765と開発版PID54637 / 8766は維持した。push・PR操作なし。
- Git除外の同じ実測ディレクトリへexec-observed / exec-store-evidenceを保存した。`verify-exec.cjs`は実store・ファイル・引数・stdout/stderr・履歴・権限を送信なしで再照合する。
  全assertと結果保存の後に機能PASSを出し、exec-result.jsonはfunctionalAccepted=true / httpCaptureComplete=false・終了コード0。
  `stdin_open:false`はgatewayで通常CoSのschema引数から取り除きhost contextへ渡す既存契約のため、その分離を含めてkernel引数を照合した。
  製品コード・既存テストは無変更。既存の対象テスト・typecheck / buildの証拠は同じ製品コードに対して有効で、全体を重ねて実行していない。

### 不明なこと / 次に確認したいこと

- write / 固定execの機能実測は完了。stdin / poll、生存中プロセスのStop、長時間の自由課題は未実測。
- 次の実測では継続ターンごとにNetwork.enable / Page.enableを実行し、通常ページの既知の応答が観測できてから実行区間のcursorを切る。
  今回のHTTP不足は結果に残し、次の試験の通信観測と混ぜない。今回の最大4送信枠は消費済み。


## 2026-11-27 — stdin入力・空poll・生存プロセスStopとHTTPを実測

### 分かったこと

- 利用者は合成データのstdin / pollと実行中Stop、HTTPログ取得・通常版維持・pushなしを指示した。
  exec → 入力 → 空poll → doneに最小4送信が必要なため確認し、「今回だけ最大4送信・このrunのshell実行を許可する」と明示承認を受けた。
  新規chat1件・maxSteps=4 / maxSends=4。ソースは`50b1a500`で製品コード変更なし。
- 専用rootの合成workerとchallenge.txtだけを準備し、Node 22.23.5でworkerの構文を確認した。正解receiptは指示に含めない。
  workerはstdinを1行受けてACK、1.5秒後にreceiptを出し、その後も生存する。通信・ファイル書き込みはなく、5分後の安全終了を持つ。
- 継続承認後にもNetwork.enable / Page.enableを実行し、通常ページのモデル一覧・選択肢のHTTP 200を観測した。
  GLM 5.3 FlashのusesCredits=false / active=trueと選択表示、worker=`document-loading-3` / agent=`external-json-1`を確認した。
  ページ初期読込のtruncated=trueは実行区間から分離し、新しいcursorを切ってから実行した。
- 実承認UIとネイティブpickerで専用rootだけを選び、write OFF / shell ONでこのrunだけ許可した。
  実台帳・canonicalはexec1件、非空stdin1件、空poll1件。全て引数一致・host_admitted / outcome=ok、同じrun / 所有documentだった。
  managerのprocessIdとOS PIDは別の数値であり、stdin / pollは元のmanager ID、OS生存確認はworkerが出したOS PIDを使った。
- execはstdin_open=trueでrunning=trueを返し、入力結果はinputCount=1と指定行の一致を示した。
  入力時のstdoutにはまだreceiptがなく、後続の空pollで初めて正解receiptを取得した。3応答ともrunning=true / exitCode=null。
  累積stdout / stderrはパネルにも分離表示され、合成2ファイルの内容は変化しなかった。
- モデルのdone後も専用workerが開発アプリの子として生存していることをpsで確認し、パネルのStopを押した。
  Stop後のpsは対象OS PIDなし、保存grantはactive=false、パネルは失効済み。5分の安全終了前だったため、既に終了したプロセスへのStopとは区別できた。
  履歴はstarted → completedを保持した。done完了と残存プロセスの停止は別の事実であり、履歴をstoppedへ書き換えていない。
- **今回のHTTP観測は成功。** 実行からStop後・診断OFFへの移動直前まで5区間を連続回収し、全区間truncated=false / hasMore=false。
  inference POSTは4件、全てHTTP 200 / text/event-stream / loadingFinished / event: response.completedを確認した。JSON再試行0。
  Stop後から終了処理開始までの観測では追加モデルPOST0。ヘッダ・cookie・トークン・無関係URLは保存していない。
  前回の固定execのHTTP不足を過去へ遡って成功扱いにはしない。
- **最終回答の形式は不合格。** 指示はsummaryをreceipt値だけとしたが、モデルは正しいreceiptを含む説明文を返した。
  stdin / poll / Stopの機能成功と、値だけの指示遵守を分ける。判定を完全一致から包含へ緩めず、この試行の総合accepted=falseを維持した。
  開始からモデルdoneまでは9,307ms、今回4/4送信で累計17回・テストchat累計6件。上限後の修正送信・再実行はしていない。
- 証拠はGit除外の`outputs/venice-mvp/stdin-stop-20261127-1087db218b/`。
  http-log / observed / store-evidence / process-before-stop / process-after-stopを保存した。
  `verify-result.cjs`は送信なしで実store・実ファイル・実引数・累積出力・OS生存記録・HTTPログを照合する。
  result.jsonはmechanicsAccepted=true / httpCaptureComplete=true / summaryExact=false / accepted=false、検証コマンドは非0終了。
- 診断OFFのrecording=falseを確認して専用タブを閉じた。通常版PID54151 / 8765、開発版PID54637 / 8766は起動を維持した。
  製品コード・既存テストの変更なし。対象テスト・typecheck / buildの既存証拠を再利用し、全体テストは重ねていない。push・PR操作もしていない。

### 不明なこと / 次に確認したいこと

- stdin / 空poll / 生存プロセスStopの小さな機能課題は1試行で成功したが、最終回答形式まで含む厳格な課題は1試行中0合格。
  モデルの指示追従を機能成功に混ぜず、自由課題の成功率にも広げない。値のみの出力制約は今後の指示設計の課題として残す。
- 長時間・複数プロセスの実モデル課題、Desktop AX / vision、Windows / Linuxの実機受け入れは未実施。今回の4送信枠は消費済み。


## 2026-11-27 — 削除前の文字作業MVPが5送信で完走

### 分かったこと

- 利用者と、Desktopを増やす前に通し検証・通信断確認を行い、その基準を残してChatGPT専用部分を整理する順序を決めた。
  今回だけ新規テストchat1件・最大5送信・このrunのwrite / shellを明示承認された。基準ソースは`0e1cd976`。製品コードは変更していない。
- 専用rootのguide.txt / catalog.txt / result.txtを用意した。検索語はguideだけにあり、正解はcatalogの唯一のヒット行に置いた。
  指示には検索語も正解も含めず、result.txtは`value=unset`から始めた。固定Node検査は通信・書き込みなし。
- 継続承認後にもNetwork.enable / Page.enableを再実行し、最新HTTP 200カタログでGLM 5.3 FlashのusesCredits=false / active=trueを確認した。
  新規画面がAutoに戻っていたため無料モデルを明示選択した。実承認UIとpickerで専用rootだけを選び、write / shellをこのrunだけ許可した。
- read → find → apply_patch → exec_command → doneが5送信で完走した。実台帳・canonicalは同じrun / 所有documentの4ツール各1件、全てhost_admitted / outcome=ok。
  読取原文、検索語・1ヒット・2行目、patch引数と変更対象1ファイル、固定exec引数を事前記録と照合した。
  result.txtだけが期待値へ変わり、guide / catalogは原本と完全一致。execはexitCode=0 / running=false、stdout / stderrも期待値どおりだった。
- 今回は最終JSON形とsummaryに説明を付けない指示を明示し、doneのsummaryが正解値だけと完全一致した。
  履歴はstarted → 4 canonical tool_call → completed、開始から完了まで9,693ms。先行stdin試験の形式違反はそのまま残し、別課題の今回成功と区別する。
- HTTPは5件全て200 / text/event-stream / loadingFinished / event: response.completed。実行開始からStop後まで4区間のcursorは連続し、欠落・未回収ページなし。
  JSON再試行0、Stop後から診断OFF移動直前までの追加モデルPOST0。初期ページ読込のtruncated=trueは実行区間と分離した。
- Stopでパネルの失効済みと保存grantのactive=false、completed履歴の保持を確認した。診断OFF・専用タブ閉鎖済み。
  通常版PID54151 / 8765、開発版PID54637 / 8766は起動を維持した。push・PR操作なし。今回5/5回、累計22回・テストchat累計7件。
- 証拠はGit除外の`outputs/venice-mvp/workflow-20261127-870176bd5a/`。
  `verify-workflow.cjs`で実store・原本・引数・出力・完了履歴・失効・HTTPを送信なしで照合した。全assertと結果保存の後にPASS、accepted=true・終了コード0。
  これは通し課題1試行中1成功の基準であり、反復試験による成功率の測定ではない。既存テストと製品コードは無変更で、既存の対象テスト / typecheck / buildの証拠を再利用した。

### 残る干渉経路の棚卸し

- recorder / fiber / usageの回復再注入は、現行manifestと`blockVeniceChatgptInjection`で既に遮断されている。再実装しない。
- ただし通常workerのbootstrap → reportPresence → askChatGptSignedInにはVenice-only判定がない。
  条件を満たすChatGPTタブがあると、ページ内で`/api/auth/session`を読み、ログイン有無を通常bridgeへ送る経路がコード上に残る。
  load → ensurePaired / wake socket / retry / maintenanceも残存する。保存フラグや実際の通常bridge接続を調べておらず、今回この動作を実ページで発生させたわけではない。
- この通常bridgeの起動・所有境界を次の整理候補とする。共有呼び出しがあるため、通し基準と通信断確認なしに全ファイルを削らない。
  承認・IPC・kernel・プロセス管理・履歴・通知は維持する。棚卸しは同ディレクトリのinterference-audit.jsonとscope文書へ保存した。

### 不明なこと / 次に確認したいこと

- 通し基準は取れたが、通信断の別試験はまだ未実施。次に、専用タブのVenice側通信だけを失敗させるread-onlyの1回のUI送信試験を提案した。
  今回の5送信枠から追加送信はしない。通信断・復旧の確認後に、削除対象と共通依存を単位ごとに確定する。大規模削除とDesktop追加は未着手。


## 2026-11-27 — 同じ合成chatの推論HTTP失敗と手動復旧を確認

### 分かったこと

- 利用者が、同じ合成chat・UI送信最大1回・readのみ・write / shell OFF・専用タブだけの通信断と復元を明示承認した。
  ソースは`cd531a3d`。通し検証と同じrootを実承認UI・pickerで選び、read scope（read / find）だけをこのrunへ許可した。
- 正常時のHTTP 200と無料GLM 5.3 Flashを確認してから、専用タブの推論HTTPだけを`Network.setBlockedURLs`でローカル遮断した。
  Mac全体・通常CoS・loopback接続をオフラインにはしていない。方式は[CDP Networkの定義](https://github.com/ChromeDevTools/devtools-protocol/blob/master/pdl/domains/Network.pdl#L1092)を参照。
- UI送信1回でinference POST試行1件を観測し、loadingFailedのblockedReason=inspector、HTTP応答なしを確認した。
  HTTP 0や200として記録しない。試行開始〜Stopまで4区間のcursorは連続し、truncated=false / hasMore=falseだった。
  追加UI送信・再生成はせず、ツール台帳とcanonical tool_callはいずれも0、合成3ファイルは原本から変化なし。
- Venice画面は一般的なエラーを表示したが、パネルは実行中のまま待ち、開始90,626ms後に90秒タイムアウトをエラー表示した。
  canonical履歴はstarted → failed。失敗時点ではread grantがactive=trueのままで、自動失効ではなかった。
  パネルのStopで失効済み・保存grantのactive=falseを確認し、failed履歴を保持した。前の成功した通しrunの履歴も保存記録と完全一致した。
- 遮断リストを空へ戻すAPIのACK後、同じchatを診断OFFで読み直し、通常ページのモデル一覧・選択肢のHTTP 200を3件確認した。
  recording=falseで専用タブを閉じた。モデルの再送はしておらず、復元後のモデル往復は未検証。
  復元ページの初期読込はtruncated=trueで、観測された追加inference POSTは0件だが完全な総数0とは断定しない。故障区間の完全ログとは分離する。
- UI送信は今回1/1回、推論HTTP試行1件・成功応答0。累計UI送信試行は23回で、最後の1回はローカル遮断であり成功送信に加えない。新規chatは増やしていない。
  通常版PID54151 / 8765、開発版PID54637 / 8766は維持した。push・PR操作・製品コード変更はしていない。
- 証拠はGit除外の`outputs/venice-mvp/connection-loss-20261127-d1dc9bc755/`。
  `verify-connection-loss.cjs`で実store・原本・失敗履歴・Stop失効・HTTP・復元・通常版稼働を送信なしで照合した。
  全assertと結果保存後にPASS、accepted=true・終了コード0。合格範囲は故障の観測・副作用なし・手動Stopと設定復元。
  既存テストと製品コードは無変更。同じ製品コードに対する既存テスト / typecheck / buildの証拠を再利用し、全体を重ねていない。

### 次に直すべきこと

- 大規模削除の前に、通信失敗をパネルへ早く伝える。`venice-recon.js`はfetch拒否をnetworkErrorへ保存するが、chatProgressはその失敗情報を返していない。
  `venice-send.js`はbody完了か90秒期限まで待つため、今回の約90.6秒待ちと一致する。新しい待機層ではなく、この既存の失敗伝播を修正する。
- 失敗時に残るgrantの扱いは、正常done後の生存プロセス継続とは分けて整理する。今回の試験は手動Stopの失効までを確認した。
  Electronへの接続断・生存shellを伴う通信断・復元後のモデル再送は未実施。追加の送信枠は使わず、専用部分の大規模削除とDesktop追加はまだ行わない。

## 2026-11-27 — 通信失敗の早期伝播と失敗runの自動失効

### 分かったこと

- 直前の実測で90,626ms待った原因は、reconが保存したfetch拒否を`chatProgress`が返さず、senderが本文完了／90秒期限だけを見ていたこと。
  元fetchのPromise・元Response・送信回数は変えず、拒否／clone不可／本文読取失敗を進捗へ伝えるようにした。
  baselineより新しいchatだけを判定し、過去の失敗とhelperの拒否は今回の失敗にしない。
- senderは既存の500ms pollの次回で`VENICE_UI_NETWORK_ERROR`にする。仮想時計の回帰で最初のpollでの失敗を固定した。
  拒否後のnudge・JSON再試行・別経路への再送はしない。正常SSEの終端要件、応答が来ないだけの場合の90秒期限は維持した。
- パネルは履歴保存ACKを待たず通信エラーを表示し、新しいrunの開始は保留する。出力pollを止め、failed履歴を保存してから所有runだけを失効させる。
  実gateway／session storeの合成回帰でも、失効後にfailed理由がstoppedへ置き換わらず、新しい報告を拒否することを確認した。
  正常done後のgrant保持・生存execのpoll・stdin継続は変えない。
- 自動失効は`revoked: true`のACKを受けて初めて失効済みとする。例外・ACKなしではStopを残す。
  その回復先の既存StopもACKなしを成功扱いにしていたため、同じ確認を加えた。失効再試行で追加のモデル送信はしない。
  履歴ACKが2回とも確認できなくても失効は試み、履歴未確認を別に表示する。失敗履歴を保存できなければ、失効側のstoppedだけが残り得る。
- ja/enの6キーを既存拡張i18nへ追加した。その他のカタログ・権限既定値・通常版との接続分離・通知・private輸送は変えていない。
- headlessで製品のrecon / SSE / sender / agent / ISOLATEDパネルと合成workerを連結した。全通信はローカル応答／abortで、実Veniceへの追加送信は0。
  最終候補の描画確認では実行クリックから通信エラーまでja 837ms、en 824ms。これは実Veniceの所要時間ではなく、合成の入力・描画・pollを含む値。
  PC幅1280ライト／幅390ダークで文言、履歴ACK前の実行不可・Stop可、失効ACK後の実行可・Stop不可、画面内の配置を確認した。
- 正のharnessは`test/venice-network.visual.cjs`。実行ごとに新しい出力ディレクトリを作り、ja/enのbefore / after PNGとresult.jsonの実在、
  非0サイズ、前後PNGの非同一、履歴→失効の順序、余分な推論試行0を検査してからPASSを出す。手順は`venice-mvp-check.md`、契約は統合計画§19。

### 検証結果

- 実装・回帰・手順の根拠commitは`d940239c`。追加はCJS13件＋Vitest2件の計15件で、既存テストの削除・skip追加・assert／timeoutの緩和はない。
- 最終候補を固定した`npm test`はCJS **142 passed / 0 failed / 0 skipped**、Vitest **13,003 passed / 0 failed / 218 skipped**。
  Vitestファイルは **539 passed / 0 failed / 20 skipped**。全体実行中にStopのACK確認と回帰追加が入った最初のログは中間記録へ分離し、最終候補で全体を1回取り直した。
- Node 22.23.5で`npm run typecheck`、`npm run build`、`node test/venice-network.visual.cjs`が全て終了コード0。
  最終画面のja通信エラーとen失効後表示を目視し、折返し・状態色・ボタンの状態・画面内配置を確認した。
- 最終描画証拠は`outputs/venice-network-failure/2026-11-27T14-37-28-193Z/`のja/en各before / afterとresult.json。
  PNG4件は全て非0・各前後は非同一、JSONはaccepted=true。サイズも同JSONへ保存した。
  コマンドの全ログとhealth-after.jsonは同親ディレクトリの`checks/`。中間全体ログは`npm-test-intermediate.log`、最終全体は`npm-test.log`。
- 通常版PID54151 / 8765と開発版PID54637 / 8766は維持した。両`/hello`はapp=chat-on-steroids / version=2.1.55 / bridge=15 / paired=true。
  実送信は追加せず、push・PR操作もしていない。

### 不明なこと / 次に確認したいこと

- 修正済み拡張を実Chromeへ再読み込みして行う早期表示・保存grantのactive=false・HTTPの照合はまだ未実施。
  先のUI送信1回枠は消費済みで、累計UI送信試行は23のまま。今回の合成成功を実機の修正確認としては数えない。
- 次は追加1回の承認後、同じ合成chat・root、readのみ・write / shell OFF、専用タブの推論HTTPだけの遮断で再確認し、遮断を空へ戻す。
  Electron接続自体が切れる場合と、実shellを伴う通信断は未実施。appが応答しない場合は自動失効のACKを保証せず、パネルへ未確認を残す。
- 通常版と開発版の再起動、push、PR操作はしない。ChatGPT専用部分の大規模削除とDesktop追加も、この再確認の前には進めない。


## 2026-11-29 — 推論HTTP失敗の修正版を実Chromeで再確認

### 分かったこと

- 利用者が、同じ合成chat・readのみ・最大1送信、write / shell OFF、専用タブだけの通信遮断と復元を承認した。
  基準HEADは`e3469c09`、製品修正は`d940239c`。Chromeへ読み込まれたrecon / sender / agent / panelの4ファイルで新しい失敗処理を確認した。
  前回は旧コードの読込で送信0回のまま保留しており、今回がその許可済み1回の再開。
- 通常ページのHTTP 200カタログと表示でGLM 5.3 FlashのusesCredits=false / active=trueを確認した。
  実承認UI・ネイティブpickerで通し検証と同じ合成rootだけを選択し、write / shell両チェックの0を確認して、このrunだけ許可した。
- 専用タブの`https://outerface.venice.ai/api/inference/chat/*`だけをローカル遮断した。
  requestId `6448.752`のPOST試行1件がloadingFailed / blockedReason=inspectorとなり、HTTP応答はなかった。再送・追加モデル呼出しはしていない。
  故障開始から復元ナビゲーション前まで4区間のcursorは連続し、全てtruncated=false / hasMore=false。
- canonical履歴はstarted → failedで、開始から失敗記録まで**961ms**。以前の90,626msタイムアウトではなく、受信失敗の理由を保存した。
  パネルの「自動再送はせず、このrunの許可を失効させました」とStop無効を実表示で確認した。
  ページ離脱の前に実storeのactive=falseを保存しており、Stop操作・navigationによる失効と混同していない。
  表示の厳密な時刻は未採取で、961msはcanonical履歴の時間差。
- 台帳とcanonical tool_callは0。合成3ファイルは原本一致、先の通し成功runの履歴も完全一致した。
  失効後も今回のfailed理由が保持された。write / shellは保存grantでもfalse。
- 遮断を空に戻したACK後、同じchatを診断OFFで読込み、モデル一覧等7応答のHTTP 200とrecording=falseを確認した。
  専用タブは閉鎖済み。復元ページの初期読込はtruncated=trueで、観測された追加推論POSTは0だが完全な総数0とは断定しない。
  復元後のモデル往復は送信上限のため未実施。
- 再開時点で8765 / 8766が応答せず、開発版だけを既存の専用userData・8766固定で起動した。通常版の起動・停止・再起動操作はしていない。
  試験前後に通常版の8765応答を確認したが、通常版のPIDは6809 → 17426 → 19124と変わった。理由は未確認で、同一PIDの維持や連続可用性は主張しない。
  終了時の通常版は2.1.56 / 8765、開発版はPID8155・2.1.55 / 8766で稼働し、両helloのpaired=trueを確認した。
- 証拠はGit除外の`outputs/venice-mvp/connection-loss-recheck-20261129-fc7018b087/`。
  `verify-recheck.cjs`が実store・原本・HTTP・ページ離脱前の自動失効・復元を送信なしで照合し、結果保存後にPASS、accepted=true・終了コード0。
  今回1/1送信、累計UI送信試行24回で、最後の2回はローカル遮断。製品コードと既存テストは変更せず、既存の全体13,003成功・CJS142成功・typecheck / buildの証拠を再利用した。
  push・PR操作はしていない。

### 不明なこと / 次に確認したいこと

- 今回の合格範囲は推論HTTPの明示的失敗、早期の失敗記録、自動失効と通常ページHTTPの復元。
  Electronへの接続断、実shellを伴う通信断、復元後のモデル往復は未実施。通常版PID変更の理由も未確認のまま引き継ぐ。
- 通し基準と今回の失敗経路を基に、次は残るChatGPT専用の起動・所有境界を単位ごとに整理する。共通の承認・IPC・ツール・履歴・通知は残す。
  Desktop AX / visionの前に行う。今回の1送信枠は消費済みで、追加送信はしない。


## 2026-11-29 — Chat On Steroids 2.1.56の共通修正を選択的に導入

### 分かったこと

- 利用者の指示でフォーク元の2.1.56（`ebbf2ba7`）を調べ、Veniceに有用な共通修正を8系統採用した。
  保存後readback・POSIX権限・watcher、作成／リネーム競合、Git private indexと不確定commit、
  単位境界の丸め、Markdownコード範囲、plugin ZIP予約名拒否、長い履歴の再構築、durable読込診断。
  元12候補のうち1件は前の取り込みに包含されており、実際のbackportは11コミット。
  元作者とcherry-pick出典を保持。採用元→ローカルの全対応と除外理由は`venice-upstream-2.1.56.md`。
- ローカルのv2.1.55と公開baseは履歴が異なるがtreeは完全一致した。
  元タグは上書きせず`upstream/v2.1.55`で公開baseを参照し、95 non-mergeコミットから選んだ。
  ChatGPT専用のmodel / Goal / worker、既存の独自branding、release version変更は採用していない。
  部分取り込みなのでversionは2.1.55のまま。productName / appId / userData / 接続先 / grant既定値は変更していない。
- 別worktreeに独立したnpm ciを入れ、既存node_modulesとは別inodeで共有なしを確認した。
  source検証の正はこの候補、最終反映先は従来の`/Users/atsu/chat-on-venice`。
  `npm exec --prefix`ではcwdが変わらず、初回の454件成功は旧rootの結果だった。
  これを取り込み候補の証拠から外し、`npm --prefix <worktree> run ...`で候補を検証した。
- 元修正に追加したVeniceの4終端phase回帰は、初回に4件とも失敗した。
  履歴から計算済みのveniceRunsがcheckpointとのmergeで採用されず、古いrunが復活するのが原因。
  `98dc560d`でderived値を採用し、completed / failed / stopped / interruptedと再起動後の状態を検査した。
- Windows限定のcase-only renameテストを判定不変でMacにも適用したところ、このfilesystemで失敗した。
  `04a74dbe`で検証済みcanonical destinationを比較し、大小文字だけのfile / directory改名を修正。
  別名hard linkは同じinodeでも衝突拒否し、sandbox・symlink拒否・最終parent再検証は維持する。
- 新しいUI文言5キーは既存の全カタログを残し、jaとenへ明示登録した。
  保存結果のoptional chaining assertはpreview非nullを明示して強化した。
  元Gitテストのrollback期待値変更はprivate index / 回復lock保持という安全な製品契約に対応する。
  既存テストの削除・skip追加・assert／既存timeoutの緩和はしていない。

### 検証結果

- 修正後のFiles / Venice replay対象2ファイル: **67 passed / 0 failed / 0 skipped**。
- 最終候補`04a74dbe`の標準`npm run verify`は終了コード0。
  通常群13,077 passed / 194 skipped（538 passed / 19 skippedファイル）と
  直列群6 passed / 24 skipped（1 passed / 1 skippedファイル）の合計は
  **13,083 passed / 0 failed / 218 skipped、539 passed / 0 failed / 20 skippedファイル**。
  旧13,003成功に対して+80、skip総数は変わらない。CJS6ファイルは別に**142 passed / 0 failed / 0 skipped**。
- Node 22.23.5でtypecheck / build成功。verifyのprivacy / license notices / native source metadata /
  ripgrep / Electron解決も成功。全体ログに既存jsdomのNodeFilter / CSS未定義等のstderrは残るが失敗は0。
- `npm run verify:ui -- pr-workspace`が実Electronで1/1成功、renderer errorsは空配列。
  合成backendと隔離userDataで英語／日本語の保存後通知、draft保持、revisionなしでの保存無効、
  Refresh→再保存、820×740の狭いウィンドウを確認した。
  PNG3件を実際に開き、更新ボタンの配置、通知の折返し、変更保持と再保存後previewを目視した。
  UI刷新は行わず既存のパネルとコントロールを使っている。
- 全出力はGit除外の`outputs/upstream-2.1.56-checks/`。`imports.json`、各log、`ui/`のPNG3件とJSON。
  関連19ファイルの初回4失敗、Mac改名の初回1失敗もログに残し、成功だけに差し替えていない。
- 検証済みの`93dd73af`を正本の既存ブランチへfast-forward反映した。
  mainはdev実行で自動watchされておらず、旧outが残っていたため、active grant=0と停止対象PIDを確認して
  開発版だけ同じuserData / 8766固定で再起動した。新しいoutにVenice replay修正とstrict診断を確認。
  開発版PID25622 / 8766はpaired=trueに復帰し、保存grantのactive=0を維持した。
  通常版PID25120 / 8765は再起動前後で同じまま、2.1.56 / paired=true。証拠は`health-runtime.json`と`dev-runtime.log`。
- 反映前のhealthでは通常版8765が2.1.56、開発版8766が2.1.55で両paired=true。
  開発版の保存grantはactive=0。通常版の起動・停止・再起動操作、push / PR、Veniceへの追加送信はしていない。

### 不明なこと / 次に確認したいこと

- Windows / Linux実機、パッケージ生成、実Venice往復での今回の取り込み受け入れは未実施。
  合成6,000 tool callの再構築は欠落なし・3秒未満のassertで成功したが、公開releaseの83 MBでの速度は再測定していない。
- npm ciのauditは既存lockで15件（moderate 8 / high 7）を報告した。依存・lockは変更せず、audit fixは今回の範囲外。
- 次は既存ロードマップに戻り、ChatGPT専用の起動・所有境界を単位ごとに整理する。共通の承認・IPC・ツール・履歴・通知は残す。
  Desktop AX / visionはその後。既存の実送信枠は消費済みのままで、今回追加送信はしない。


## 2026-11-29 — ChatGPT専用整理の第一段階: 拡張の起動・復旧境界

### 分かったこと

- 利用者から、共通の承認・ツール・履歴・通知を残し、通常版維持・pushなしで整理を進める指示を受けた。
  文字作業MVPと通信失敗の基準を基に、最初のまとまりを拡張の起動・接続・復旧に絞った。実装は`97acff72`。
- 静的登録と回復注入だけをVenice専用にしても、worker起動のensurePaired / reportPresence、install / startup / alarm、
  ログインwatcher、旧popupから通常bridgeへ進むコードが残っていた。
  この整理では、それらの実行入口と旧messageをmanifestのprovider判定で休止し、旧discoveryから通常版を探索しない。
  staleなalarmも自拡張の`clf-bridge-drain`だけをclearし、再登録しない。
- 新しい永続フラグやブランド名との結合は作らず、既存manifestの登録hostを唯一の判断にした。
  ChatGPT対応manifestの既存動作は残す。旧token / journal / ACK / revival等は消さず、Venice所有者へ読み込んで再送・移行しない。
  Venice用のbrowserIdだけを同じ値で復元し、既存の独立transportとgrantライフサイクルを維持した。
- 新しいVenice専用popupは、既存ferroとパレットを使って接続先の識別に絞った。
  正しいVenice appを発見したことと、run権限の承認を分け、録画・上書き・session transferの操作を表示しない。
  `cos-venice-status`は自拡張の当該popupだけに応答する。専用helloだけを使い、pair / tool / grantを送らずtokenも返さない。
  自動pollはなく、popupを開いた時と再確認だけ。新規8キーはja/enへ明示登録し、他言語は既存fallbackを使う。
- `src/`、承認UI、kernel、ローカルツール、runのプロセス所有、履歴、通知のコードは変更していない。
  共通のbrowser-control実装も削除しない。Venice作業タブのDOM・local tool・navigation / tab-close失効を保持した。
  Electron側のChatGPT送信・Goal / worker起動、旧content / fiber / ChatGPT DOM / popup等の物理削除は残っている。
  整理全体の完了とは扱わず、次のまとまりへ引き継ぐ。

### 検証と修正経緯

- 新規17件は全background workerを現在のVenice manifestと合成Chrome APIで実行する。
  起動・install / startup / alarm・ChatGPTタブ変化でHTTP / タブ探索・操作 / 注入0、旧8メッセージの入口拒否、
  通常版除外・異なる送信元の拒否、i18n / Venice tool dispatchとtab-close失効を検査した。
- 初回はCJSの旧部分harnessに新しいprovider判定が無く1件失敗した。
  helperへ実際の判定コードと明示的なChatGPT対応manifestを与え、従来dispatcherのassertは変えず維持した。
  現在のVenice専用manifestは新しい全workerテストで別に検証する。CJSは142 passed / 0 failed / 0 skippedへ復帰した。
- 対象5ファイルは448 passed / 0 failed / 0 skipped。既存テストの削除・skip・assert／timeout緩和はない。
- 実Chromium画面の最初の失敗は合成i18n応答の不足。実カタログを返すようharnessを直した。
  新しいHTMLの参照先も旧action名から正しい`extension_name`へ修正した。
  最終はen/lightとja/darkで正常・未検出・不一致・app側切断、再確認が成功。statusは各4件だけ、axe違反・page error・横溢れ0。
  PNG8件とresult.jsonの実在・非0サイズ、正常と未検出のPNGの非同一を検査後にPASSを出す。
  実PNGを開いて製品名・ferro・日本語の折返し・ボタンを確認した。
- 最終候補`97acff72`の`npm run verify`は終了コード0。
  通常群13,094 passed / 194 skipped（539 passed / 19 skippedファイル）、
  直列群6 passed / 24 skipped（1 passed / 1 skippedファイル）の合計は
  **13,100 passed / 0 failed / 218 skipped、540 passed / 0 failed / 20 skippedファイル**。
  13,083成功から新規17件の増加で、既存skip総数は218のまま。CJS142件はこの数字と別集計。
  privacy / notices / native source metadata / ripgrep / typecheck / Electron解決が成功、buildも終了コード0。
  既存jsdomのDOM未定義・未実装APIのstderrは消すために無関係な修正をせず、そのまま残している。
- 通常版PID25120 / 8765は2.1.56、開発版PID25622 / 8766は2.1.55で両paired=true、保存grantのactive=0。
  両アプリの起動・停止・再起動操作はしていない。実Veniceへの追加送信とpush / PRは0。
- 証拠はGit除外の`outputs/chatgpt-cleanup-20261129/`。最終画面は`popup-fixed.log`と`popup/`。
  初回のCJS / 画面失敗ログも残す。手順と残す境界は`venice-chatgpt-cleanup.md`、契約は統合計画§18。

### 不明なこと / 次に確認したいこと

- 個人用Chromeの開発用拡張を再読み込みしての実機受け入れは未実施。実Veniceへの追加送信は0。
  新しいpopupとworkerを実際に使うには、開発用拡張だけを再読み込みする。通常版や既存ChatGPTページは自動操作していない。
- 次はElectron側のChatGPT専用送信・Goal / worker / compact復旧の起動入口とrendererの操作導線を一緒に整理する。
  共有のbridge listener、承認、kernel、履歴、通知は残す。参照が消えた専用コードの物理削除はその後に行う。
  Desktop AX / visionはこの整理より後。push・PR作成はしない。

## 2026-11-29 — ElectronのChatGPT送信・Goal / worker起動とUIを切り離す

### 分かったこと

- mainの起動復元だけを止めても、`startBridge()`が別に旧commandを復元し、Goal / worker / 停滞入力の回復listenerとtimerを登録していた。
  両所有者で休止し、共有HTTP listenerとVenice gatewayは残した。不正形式の合成旧commandファイルがあってもVenice bridgeは起動し、ファイルを変更しない回帰を追加した。
- `src/main/chat-provider.ts`がプロセスのmodeを所有し、実entry pointがready前にVeniceを選ぶ。
  IPCのAppStateでrendererへ渡す。旧ライブラリと古いsnapshotの契約は維持し、ブランド名や保存Goal設定から推測しない。
  直接send / enqueue / Goal / spawn、実登録IPC、認証後HTTPで旧送信を拒否する。
- 未許可の要求は今までどおり401。認証・protocol確認後の旧provider routeは410。
  `/hello`・`/venice/hello`・`/pair`・Venice tools・汎用browser-controlは、それぞれの既存検証へ進む。
  フォルダー追加は残し、ChatGPT Project作成・選択だけは始めない。
- 旧設定のGoal / multiAgent / autoConnectをOFFへ書き換える方式は採用しなかった。
  共有設定保存で、休止中workerの永続化sinkを要求したり、Venice bridgeを停止したりしない回帰も追加した。
  履歴・grant同意・kernel・ツール・背景プロセス停止・通知の既存所有者は変更していない。
- UIは旧composer・新規ChatGPT chat・Goal / worker / model / browser・予約・compact再開・質問編集・回答分岐を隠し、
  設定検索からも外した。旧履歴は読め、コピー・保存・bookmarkは残る。
  既存の色・文字・レイアウトを維持し、「Veniceを開く」だけを新しい実行入口として出す。
- 新規35テストが成功。最初の新規テストではTS7のcompiler API廃止と、既存renderer fixtureで必要なPTY / pet mockの不足を切り分けた。
  既存テストの例と同じfixture境界を使い、TSの構文消去には既存esbuildを使った。
  実装側では後続の`showView()`がcomposerのhiddenを解除する問題と、予約IPCがprovider拒否を汎用エラーへ変える問題を修正した。
  既存テストの削除・skip追加・assert／timeout緩和はない。
- 初回の標準verifyは通常群13,125 passed / 4 failed / 194 skippedで停止し、直列群には進まなかった。
  失敗は`renderer-i18n.test.ts`の日本語Goal名、`renderer-layout.test.ts`のcard直下6行契約、
  `window-lifecycle.test.ts`の2件（native処理を切り出す境界とshow listenerの既存呼出し契約）。
  日本語を既存の「ゴール・ワーカー」に揃え、案内欄は共有dockの子へ移し、モデル探索はlistener登録時、旧finish通知はcallback実行時に休止する構造へ直した。
  元のテストは変えず、失敗対象と新規3ファイルの計6ファイル・196件が成功した。
  実描画でcomposerの負の重なり余白が残って案内欄の下端を切ることも確認し、Veniceだけdock下端を確保して800pxで再検査した。
- `scripts/verify-venice-workspace.cjs`を通常の`verify:ui`探索経路へ追加した。
  実Electron・production renderer・合成backendで、1280px英語と800px日本語の旧履歴表示、旧編集・分岐の非表示、
  Tools & accessへの実遷移、Open Veniceの外部リンク引数、page error=0を確認した。
  初回はSettingsを開かずにnavigationの可視性を検査して失敗した。導線を直した後、hidden windowの初回captureが古いフレームだったため、
  可視本文と選択タイトルの検査、既存画面checkと同じcapture flushを加えて再採取した。成功画像3件を実際に開き、履歴・導線・日本語の折返しを目視した。
  PNG3件とresults.jsonの実在・非0サイズを検査してからPASSを出す。証拠はGit除外の`outputs/venice-electron-cleanup-checks/`。

### 最終結果と反映

- 実装`60bb72f2`の標準`npm run verify`は終了コード0。
  通常群13,129 passed / 194 skipped（542 passed / 19 skippedファイル）と、直列群6 passed / 24 skipped（1 passed / 1 skippedファイル）の合計は
  **13,135 passed / 0 failed / 218 skipped、543 passed / 0 failed / 20 skippedファイル**。
  既存13,100成功から新規35件の増加で、skip総数は218のまま。CJSは別集計で142 passed / 0 failed / 0 skipped。
- 全体成功後の実アプリ確認で、Homeに旧worker公開スイッチが残ることを発見した。
  追補`bc9284da`はそのグループの非表示と検査強化だけ。起動・承認・kernel・ツール等の製品コードは変更していない。
  不正JSONが残るだけでは「未読」を証明できないため、実durable readerの呼出し0も検査し、旧ChatGPT所有者では同じ計装が反応する正の対照を追加した。
  影響する6ファイル・196 passed / 0 failed / 0 skipped、CJS142件、typecheck・build・実Electron UI check 1件が成功した。
  全体テストの証拠は`60bb72f2`、最終追補の証拠は`final-ui-followup.log` / `ui-final.log` / `typecheck-final.log` / `build-final.log`として区別する。
- 正本へfast-forward反映し、開発版だけをPID25622から89081へ再起動した。8766・従来の明示userDataは同じ。
  通常版はPID25120・8765・2.1.56のまま、開発版2.1.55と両paired=true、active grant=0。
  保存設定のgoal=false / workers=true / autoConnect=falseも不変。実runtimeには比較対象の旧Goal / swarm / command台帳は0件で、
  旧台帳保持と未読の検証は合成データの回帰テストによるもの。実データで多数の旧workerを復旧したとは扱わない。
- 実際の開発アプリのAXと画面で、過去のVenice通信失敗履歴を開いて読めること、送信composer・旧Goal / workerメニューの非表示、
  Tools & accessと共通の権限一覧を確認した。追補はrendererの再読み込み後に確認し、Homeのworkerスイッチも消えた。
  設定スイッチの変更・モデル送信・追加同意は0。最後は既存履歴を開いた状態へ戻した。
- 証拠は`outputs/venice-electron-cleanup-checks/`。`verify-first.log`を残し、成功結果へ上書きしていない。
  `verify.log`、`final-ui-followup.log`、`before-health.json` / `after-health.json`、`resume-dev.log`と、画面PNG3件・results.jsonを保存する。
  正の画面harnessは追跡対象の`scripts/verify-venice-workspace.cjs`。実送信、通常版の停止、push、PR操作は0。

### 不明なこと / 次に確認したいこと

- 実Veniceモデルへの追加送信は行っていない。今回の画面backendは合成であり、grantやモデル実行の成功率を測るものではない。
- 旧ChatGPTソース・専用テストの物理削除は次の単位。Tools内の旧personality / writing styleは非表示にして保存値を残し、
  Veniceの指示を変える設定へ転用しない。共通承認・ツール・履歴・通知を残して参照所有者と一緒に整理する。
- 通常版は維持し、追加の実送信・push・PR操作はしない。今回の改修とChat On Steroidsへ提出済みPRは別で、PR側には触れない。

## 2026-11-29 — 旧ChatGPT popupを削除し、共有表示と配布経路を残す

### 分かったこと

- 実装は`d4555f4d`。既にmanifestが使っていなかった旧`popup.html` / `popup.js`を物理削除した。
  共有配色・OSテーマ追従・storage競合処理・整数サイズ調整は`popup-shell.js`へ抽出し、現行Venice popupで使う。
  埋込みブラウザーhostは固定の旧ファイル名ではなく、読込済みmanifestの自拡張actionページを開く。
- 全13カタログは残し、旧popup専用`popup_`キーだけ1,515項目を削除した。
  Gitの元データと比較し、他の全キー・値・書式が変わらないことを確認した。read / write / shell、kernel、履歴、通知の所有者は変更していない。
- ユーザーが廃止機能専用テストの整理を承認した。廃止15件・新規16件で全体は+1件。
  共通appearance 12件・in-page look 10件を維持し、pluralは残るcontent全10キーの厳密一致へ更新した。
  元の最低件数assertに数を合わせるため翻訳を残す方式は採用しない。ケース名と理由は`venice-popup-retirement.md`。
  skip追加・assert / timeoutの緩和はない。手動sign-in harnessは旧popupだけの英語 / ポルトガル語シナリオを外し、browser host側の検査を残す。
- 初回の対象検証は2失敗。plural検査が廃止popupカウンターを含む旧最低件数を要求したことと、
  新popup fixtureが英語fallback要求にもトルコ語カタログを返していたことが原因だった。
  前者は残る全キーの厳密なinventory、後者は実workerと同じ要求言語の選択へ修正し、対象9ファイル454件が成功した。
- 標準`npm run verify`は終了コード0。通常群13,130 passed / 194 skipped（544 passed / 19 skippedファイル）、
  直列群6 passed / 24 skipped（1 passed / 1 skippedファイル）、合計
  **13,136 passed / 0 failed / 218 skipped、545 passed / 0 failed / 20 skippedファイル**。
  前回13,135成功から+1、218 skipは不変。CJSは別集計142 passed / 0 failed / 0 skipped。
  typecheck / build、privacy / notices / native source metadata / ripgrep検査も成功した。
- 実headless Chromeのja/dark・en/lightで接続4状態・再確認を通し、status以外の通信0、overflow・axe違反・page errorとも0。
  PNG8件と結果JSONの実在・非0サイズ・成功画像と失敗画像の相違を確認してからPASSを出した。成功2画像も開いて目視した。
- macOS arm64パッケージの実収録とnative起動smokeが成功した。MCP / sharp / PTY / tree-sitter / Desktopを検査し、終了コードだけでは判定していない。
  初回は検証用のresourceコピー先を一段間違えてtunnelが欠落した。正確な`resources/packaging/`へ配置し直して再ビルドした。
  製品の梱包設定を変えた問題ではない。初回失敗ログも残し、成功ログへ上書きしていない。
  実materializerを使った合成旧版更新で旧2ファイル除去・安定パス・inode保持、Chromium ZIP / Firefox stageで現行asset収録も確認した。
- workflowの変更はZIP収録チェックの対象ファイルだけ。actionlintは変更前後とも既存のSC2034警告1件（`attempt`未使用）が残る。
  新しい警告ではなく、今回の収録・パッケージ検査は成功している。trigger / push条件 / workflow_dispatchは変更していない。
- 通常版PID25120・8765・2.1.56と開発版PID89081・8766・2.1.55は両paired=true。
  active grant=0、保存設定goal=false / workers=true / autoConnect=falseは不変。起動・停止・再起動、実Venice送信、push・PR操作は0。
  証拠はGit除外の`outputs/venice-popup-removal-checks/`。
  `verify.log` / `targeted-fixed.log` / `package-smoke.log` / `package-inventory.json` / `popup/` / `health.json`が最終結果。

### 不明なこと / 次に確認したいこと

- 個人用Chromeでの拡張再読み込みと今回の新popupの実機表示は未実施。反映時は開発用拡張だけを再読み込みし、通常版は停止しない。
  今回のrenderは実Chromeと合成statusによる検査で、実モデル成功率の追加測定ではない。
- content / fiber / ChatGPT DOM、旧backgroundの互換・復旧実装と専用テストはまだ残っている。
  次は参照所有者を調べ、汎用browser-controlと承認・kernel・履歴・通知から切り離して削除する。
  旧cookie転送backend等まで削除済みとは扱わない。旧popupの削除を理由にユーザーの保存設定や履歴を消さない。

## 2026-11-29 — 旧ChatGPT readerと再注入を物理削除

### 分かったこと

- 実装は`bbf1d018`。`content.js` / `fiber.js` / `chatgpt-dom.js`の3ソース（計1,284,487 bytes）と、
  backgroundの再注入・reader修復・usage差し替え・ブラウザーrevival復旧、専用backoff writerを削除した。
  呼出し元と一緒に外し、空shimや旧実装のfixtureコピーは残さない。
- 最初の広い一括削除は自動審査で拒否された。ユーザーへ確認し、共有palette / CSSを残し、
  混在テストの旧DOM部分だけを切り離す限定範囲を追加承認された。
  `app-palette.js` / `overlay.css`と共通配色22件、全カタログ、manifest、共有srcの実装は不変。
- 混在する承認・prompt / marker・recorder / broker・plugin台帳・HTTP MCPのassertを維持した。
  Core接尾辞のassertは既存の共有命名ケースへ移した。
  shell-agent-roundtrip / request-agent-ownership / plugin-refreshは、合成証拠を実所有者へ渡す統合検査へ変更した。
  旧ChatGPTページの抽出・表示・クリック検査は廃止対象。現在の検査範囲は`venice-page-retirement.md`に記載する。
- 専用13ファイル1,959件と混在ファイルの旧機能63件、計2,022件を廃止。不在回帰5件を追加した。
  標準verifyの最終実行は終了コード0。通常群11,113 passed / 194 skipped（531 passed / 19 skippedファイル）、
  直列群6 passed / 24 skipped（1 passed / 1 skippedファイル）、合計
  **11,119 passed / 0 failed / 218 skipped、532 passed / 0 failed / 20 skippedファイル**。
  親HEAD `43b7eb31`の成功ログと全ファイルを突き合わせ、13,136 − 2,022 ＋ 5 = 11,119、skip不変を確認した。
  `vitest list`はit.eachの展開前定義を返すため、件数は実行ログから取った。説明不能な増減は0。
- 対象14ファイル818件、漏れ修正後の6ファイル861件が成功。CJSは通常のnpm test入口で142 passed / 0 failed / 0 skipped。
  typecheck / build、privacy / notices / native metadata / ripgrepも成功。assert / timeoutの緩和、新規skipはない。
- 初回全体は通常群11,114 passed / 9 failed / 194 skipped、529 passed / 2 failed / 19 skippedファイルで停止し、直列群は未実行。
  動的パスで旧Fiberを読むshell-agent-roundtripのsuite読込エラーと、旧recorder再注入に属するエラーページ復旧9失敗を特定した。
  前者は共有の実HTTP・記録・受領・履歴・不明caller拒否を残して切り離し、後者は群全体11件を廃止した。
  型チェックで不足した合成証拠のorderと不要importも修正し、最終全体を再実行した。
- **初回全体の完全なrawログは欠落している。** 梱包前提チェックで`darwin-arm64`と設定上の`darwin/arm64`を取り違え、
  ログ退避前にassertが失敗した後も後続コマンドが続き、再実行で上書きした。
  観測済み出力の要約を`verify-first-summary.md`へ保存した。後続driverはset -eで停止させ、最終rawログ`verify.log`を保持する。
- macOS arm64の実パッケージはMCP / sharp / PTY / tree-sitter / Desktopのnative起動smokeが成功した。
  パッケージ内38ファイル、Chromium ZIP、Firefox stageで旧3reader＋旧popup2ファイルの不在と共有依存の実在を確認した。
  実materializerの合成旧版更新でも5ファイルが消え、安定パス・ディレクトリinodeを維持した。
- UIは既存の配色・ferro・文言を維持。実headless Chromeでja/dark・en/light、接続4状態・再確認を通した。
  statusは各4件、overflow・axe違反・page errorは0。PNG8件とJSONの実在・非0サイズ・状態別画像の相違を確認後にPASSを出し、成功2画像を開いて目視した。
- release workflowは収録チェックの旧3ファイルだけを外した。trigger / push条件 / workflow_dispatchは不変。
  actionlintは既存のSC2034警告1件（未使用attempt）が継続し、新規警告はない。
- 通常版PID25120 / 8765 / 2.1.56、開発版PID89081 / 8766 / 2.1.55は両paired=true、active grant=0。
  goal=false / workers=true / autoConnect=falseとuserDataは不変。起動・停止・再起動、実Venice送信、push・PR操作は0。
  最終証拠はGit除外の`outputs/venice-page-retirement-checks/`。
  `count-accounting.json`、`verify.log`、`missed-boundaries.log`、`package-smoke.log`、`package-inventory.json`、`distribution-inventory.json`、`popup/`、`health.json`に保存した。

### 不明なこと / 次に確認したいこと

- 個人用Chromeの拡張再読み込みは未実施。反映時は開発用拡張だけを再読み込みし、通常版を止めない。
  今回の画面は合成status、共有統合は合成証拠を使う。実Veniceモデル成功率の追加測定は行っていない。
- 休止中の旧ChatGPT dispatcher・durable互換、既存のcontent翻訳と共有palette / CSSは残る。
  次は残る旧background処理と専用契約・翻訳を整理する。保存済み設定や履歴は消さず、共通承認・ツール・記録・通知を維持する。

## 2026-11-30 — 旧Goal RPCと拡張専用翻訳の整理

### 分かったこと

- 実装は`99af9e37`。backgroundのgoal_open / goal_objective / goal_ack、対応dispatcher名、
  専用goalMode / model待機budgetを削除した。旧manifestの合成経路でもunknown_messageで、旧HTTP routeへ転送しない。
- settings_get / settings_set / goal_draftとjournalまで含む最初の一括案は自動審査で拒否された。
  その案は実行せず、独立した3 RPCへ限定した。残る202関数・38 HANDLERSとVenice work-tab bridgeの本文は親HEADと一致する。
  共通src、manifest、i18n helper、palette / CSS、依存・workflowは変更していない。
- 全13拡張カタログを保持し、未使用content翻訳4,001件・migration警告2件と、他11言語の古いdescription / action title計22件を削除した。
  合計4,025項目を削除し126項目を残す。残る他のキー・値・書式は維持した。
  カタログ調査で説明のChatGPT表記を、先行対象検査で通常版CoSのtooltipを検出した。
  ja/enの実カタログをVenice用の説明とChat On Venice (dev)へ修正し、他11言語は既存default_locale=enへfallbackする。
- 共通i18nのgrammarサンプル19項目だけをテスト専用JSONへ分離した。中立キーへの置換を除き既存43 assertの式・期待値は同一。
  旧reader実装やcatalog全体をfixtureへ残さない。Goal説明の既存7ケースも本文が同一で、rendererの翻訳・dynamic detail検査を残した。
- 旧Goal mode転送・model待機2件、旧ページ用Goal説明／unchecked stop翻訳2件の計4件を廃止した。
  RPC非転送3件、正確な固定／wrappedキー対応1件、catalog・metadata・保持境界3件の計7件を追加した。
  混在するactivity / draftのclient所有者とmain側opening deadlineのassertは残し、ACK / worker専用部分だけを終了した。
  台帳は`venice-goal-catalog-retirement.md`。
- 最終標準verifyは終了コード0。通常群11,116 passed / 194 skipped（532 passed / 19 skippedファイル）、
  直列群6 passed / 24 skipped（1 passed / 1 skippedファイル）、合計
  **11,122 passed / 0 failed / 218 skipped、533 passed / 0 failed / 20 skippedファイル**。
  親HEAD `7cca183f`の成功ログと全ファイルを比較し、11,119 − 4 ＋ 7 = 11,122、skip不変、説明不能な増減0を確認した。
  対象9ファイル420件、通常npm test入口のCJS142 passed / 0 failed / 0 skipped、typecheck / buildも成功。assert / timeout緩和、新規skipはない。
- 初回全体は通常群11,114 passed / 3 failed / 194 skipped、530 passed / 2 failed / 19 skippedファイルで停止し、直列群は未実行。
  goal-errorsの2失敗は削除済みcontent_goal_errorキーへの参照だった。共通キー対応を独立した正確な値の検査にし、廃止済みページ登録だけを外した。
  renderer-timeline.part1の「keeps the prior transcript inert until the selected detail arrives and fences A to B to A (deferred traces)」は、
  line619でCURRENT A ANSWERが描画されない1失敗。該当2ファイルの単独再実行ではtimeline111件が全て成功し、最終全体でも成功した。
  timelineの製品コード・テスト・timeoutは変更していない。非再現の失敗として残し、原因は未特定。
  初回rawログ`verify.log`と単独ログ`failed-files.log`を残し、最終`verify-final.log`へ上書きしていない。
- macOS arm64パッケージのnative起動smokeはMCP / sharp / PTY / tree-sitter / Desktopが成功した。
  macOSのResources/extension、Chromium ZIP、Firefox stageで全13catalogとbackgroundの実ファイルが候補ソースと一致する。
  テスト専用grammar fixtureはapp.asarへ入っていない。パッケージの終了コードだけで合格にしていない。
- 実headless Chromeのja/dark・en/lightでpopupの4接続状態と再確認を通した。status各4件、overflow・axe違反・page errorは0。
  PNG8件とJSONの実在・非0サイズ・状態別画像の相違を検査後にPASSを出し、成功2画像を開いて目視した。
- 通常版PID25120 / 8765 / 2.1.56、開発版PID89081 / 8766 / 2.1.55は両paired=true、active grant=0。
  goal=false / workers=true / autoConnect=falseとdev userDataは不変。通常版の起動・停止・再起動、実Venice送信、push・PR操作は0。
  証拠はGit除外の`outputs/venice-goal-catalog-checks/`。
  `count-accounting.json`、`preservation-audit.json`、`verify-final.log`、`targeted-final.log`、`package-smoke.log`、`artifact-inventory.json`、`popup/`、`health.json`に保存した。

### 不明なこと / 次に確認したいこと

- 個人用Chromeの開発拡張再読み込みと、管理画面の説明・toolbar tooltipの実表示は未実施。
  配布物と合成popupの検証を、実Chromeへの反映済みとは扱わない。反映時も通常版を止めない。
- 残る休止dispatcher・durable互換、settings / journalの所有境界は未整理。
  次は呼出し元と共有機能への依存を調べ、保存設定・履歴・承認・ツール・通知を保った単位で整理する。
  rendererの旧専用翻訳は今回変更していない。Desktop AX / visionへ進む前の残作業として保持する。

## 2026-11-30 — 旧composer RPCと共通設定・記録の分離

### 分かったこと

- 実装は`a4140162`。拡張のsettings_get / settings_set / goal_draftは、削除済みcontent readerだけが使っていた入口だった。
  Electronのsettings:save IPC・preload.saveSettingsとmainの/settings APIは別経路で、保存値と一緒に維持した。
  調査した呼出し元・ソース行、共通所有者と廃止ケース名は`venice-composer-rpc-retirement.md`を参照する。
- Goalだけが使うdeliverConversationJournalとjournalPreferences、その優先分岐とpreferred引数を削除した。
  2つのselectorは専用優先部分を除けば同じ処理。backgroundの他199関数の本文と、残る35 HANDLERSの実行コード、Venice work-tab blockは比較元と一致する。
  journalCountForConversationは管理タブ閉鎖等にも使われるため残した。共通src、言語・配色、transport、カタログ、manifest、依存・workflowは不変。
- 旧settings専用2ケースを廃止し、旧manifestでも拒否・HTTP非転送・保存言語保持を確認する3ケースを追加した。
  新規3ケースは変更前に全て失敗し、変更後に成功した。fail-firstの360 skippedは-tの対象外件数であり、ソースにskipを追加したものではない。
  混在5ケースの共通journal・activity条件は通常配信とstatus retryで継続する。他198テスト定義の本文は不変。
  既存assert / timeoutを緩めず、Goal専用の呼出し・戻り値だけを終了した。
- 対象9ファイル443件と、通常npm test入口のCJS142件が成功した。標準verifyは初回で終了コード0。
  **11,123 passed / 0 failed / 218 skipped、533 passed / 0 failed / 20 skippedファイル**。
  親HEAD `6f56a53d`の成功ログと全ファイルを比較し、11,122 − 2 ＋ 3 = 11,123、skip不変を確認した。
  件数が変わったのはextension.testの360 → 361だけで、説明不能な増減は0。typecheck / build、変更JSのnode --checkも成功。
- 既存release手順に従ってstamp付きChrome ZIPを作り、必須13資産と背景スクリプトの実収録を確認した。
  Chrome ZIP / Firefox stageのbackgroundは候補ソースと一致し、旧3 RPCの名前は無い。ZIPにtest / src / outputs / .gitは含まれない。
  UI・画像資産は変更していない。個人用Chromeや通常版を操作せず、実Venice送信・push・PR操作は0。
- 証拠はGit除外の`outputs/venice-composer-rpc-checks/`。
  `fail-first.log`、`targeted.log`、`verify.log`、`build.log`、`preservation-audit.json`、`count-accounting.json`、`distribution-inventory.json`に保存した。

### 不明なこと / 次に確認したいこと

- 個人用Chromeへ新ソースを反映する開発拡張の再読み込みは未実施。反映時も通常版は止めない。
- 旧ページ由来のmodel / Projectカタログやplugin同期の入口、残るdurable互換はまだ整理していない。
  次はそれらを共通plugin台帳・汎用browser-controlから分離する。共通設定・記録・承認・ツール・通知は維持する。

## 2026-11-30 — カタログ・コネクター設定観測を所有者ごと削除

### 分かったこと

- 実装は`f7f08a7d`。model_catalog / project_catalog / plugin_refresh / core_pluginと、model picker / plugin settingsを開く補助タブの観測・再開処理を撤去した。
  callbackだけを外して補助タブを残す形にせず、専用12関数・4 process-local変数も削除した。
  旧発信者と全廃止ケースの名前・件数は`venice-catalog-plugin-retirement.md`に記録した。
- mainのmodels / Project API、plugin claim / complete / enrollment台帳、外部MCP manager、Core kernel、ローカルProject・承認・履歴・通知は変更していない。
  backgroundの他187関数・残る31 HANDLERSの本文とVenice work-tab blockは比較元と一致する。
  共有inputでは削除した観測者のin-flight除外とowner handoff、load-complete wakeだけを外した。通常のdocument / epoch / pinned / pendingURL / idle proofは維持する。
  model / plugin ownerとCore identityの保存値を消す移行処理は追加していない。
- model専用47ケース、plugin補助タブ専用10ケース、旧Core / Project RPC専用3ケース、計60ケースを廃止した。
  新規4 RPC拒否＋maintenance非起動・保存値保持1ケースを追加した。新規5ケースは製品変更前に全て失敗し、変更後に成功した。
  fail-firstの583 skippedは-tの対象外で、ソースにskipを追加していない。
  混在ケースのinput / draft保護を残し、departureとclaimの検査から旧model観測だけを外した。他201 extension / 100 desktopテスト定義の本文は同一。
  mainのplugin-refresh本体・evidence / offer / reminderはテスト本文も不変。共通assert / timeoutを緩めていない。
- 対象10ファイル695件、通常npm test入口のCJS142件が成功。最終標準verifyは終了コード0。
  **11,068 passed / 0 failed / 218 skipped、532 passed / 0 failed / 20 skippedファイル**。
  親HEAD `607b7121`の成功ログと全ファイルを照合し、11,123 − 60 ＋ 5 = 11,068、skip不変、説明不能な増減0を確認した。
  変更はdesktop-input 222 → 176、extension 361 → 362と専用pluginファイル10件の廃止のみ。古いweight登録も1行だけ外した。
- 初回verifyはVitest開始前の型チェックでTS2353になった。追加したfixtureの型に、既存protocolのallowOpenを記し忘れていた。
  src/main/chat-models.tsの既存フィールドに合わせてoptional宣言を足し、既存fixtureの省略を保った。実行値・assert・timeoutや製品コードは変更せず、型チェック後の全体が成功した。
  初回`verify.log`を残し、最終`verify-final.log`へ上書きしていない。build・変更JSのnode --checkも成功した。
- Chrome ZIPの必須13資産と、Firefox stageを実ファイルで照合した。backgroundは候補ソースと一致し、旧RPCと観測所有者は入っていない。
  ZIPにtest / src / outputs / .gitは含まれない。UI・画像資産、manifest・カタログ・依存・workflowは変更していない。
- **ライブ接続は未確認。** 正本への反映前に8765はECONNREFUSED、8765 / 8766のlistenerと該当アプリプロセスは見つからなかった。
  通常版ログは本日00:30:37、開発版は00:30:36（JST）にbridge stoppedを記録し、それ以降の更新は無い。
  こちらはアプリの起動・停止・再起動や設定変更をしていない。停止状態のままコード作業を完了し、ライブ稼働PASSとは記録しない。
- 証拠はGit除外の`outputs/venice-catalog-plugin-checks/`。
  `retirement-plan.json`、`preservation-audit.json`、`count-accounting.json`、`fail-first.log`、`targeted.log`、`verify-final.log`、`build.log`、`distribution-inventory.json`、`health-unavailable.json`に保存した。

### 不明なこと / 次に確認したいこと

- 両アプリの停止理由・操作主体は未確認。今回の変更を実アプリと個人用Chromeへ反映した受け入れ確認は行っていない。
- 旧NativeProject作成とChatGPT専用入力配送、残るdurable互換・renderer専用翻訳は次の整理対象。
  共通ローカルProject・汎用browser-control・承認・ツール・履歴・通知は維持する。実Venice送信・push・PR操作は行っていない。


## 2026-11-30 — 旧ChatGPT Project作成・Web入力配送の整理

### 分かったこと

- 実装は`fedb170c`、比較元は`d60591c3`。拡張のproject_create / project_unavailable / desktop_inputと、Project作成補助タブ・Web入力のprepare / reuse / offer / missing-opening報告・高速retryを所有者ごと削除した。
  3 RPCに加え、専用11関数・7定数/変数と、maintenance / disconnect / unpair / 更新の専用呼出しを撤去した。入力だけのload-complete wakeも外し、command custodyのwakeは残した。
  空の互換関数や新しい停止フラグ、旧readerのfixture再実装は追加していない。旧発信者は削除済みcontent.jsだった。
- main / preload / rendererの製品ソース、共通ローカルProject、grant / kernel / Coreツール、stdin / poll / プロセスStop、履歴・通知は変更していない。
  bindPendingInputProjectとevents / bind / correlateのprovenance barrier、通常journalとcommandAckOutboxを保持した。
  既存kind=input receiptのACK再送は旧versionから引き継いだ責務なので残す。inputOpenings / projectCreateOwner等の保存値を削除する移行は追加しない。
- backgroundの他175関数・27 HANDLERSの本文とVenice work-tab blockは親と一致する。変更した共通3関数とunpairでは旧所有者の呼出しだけを外した。
  manifest・配色・画像・翻訳・依存・workflowも不変。source auditは`preservation-audit.json`、全廃止定義・件数と継続先は`venice-project-input-retirement.md`に記録した。
- 専用132ケースを廃止し、新規拒否6ケースと共通release / update2ケースを追加した。新規拒否6件は製品変更前に全て失敗し、変更後に成功した。
  fail-firstの538 skippedは-tの対象外であり、ソースのskip追加ではない。廃止前の2混在ケースにあった共通release / update条件は新2件と既存auto-reload20件で継続する。
  他の混在4件はrepair・既存receiptの再送・window geometry・maintenance一本化を実所有者から検査する形へ移した。discard保護は保存済みcustodyをseedして共通条件を維持した。
  廃止・移行対象以外のextension197定義・desktop-input30定義は本文同一（新規拒否ケースを含む）。background-window46件もケース本文は同一で、source抽出終端だけを移した。
  共通assert / timeoutの緩和、新規skipはない。`test-preservation-audit.json`に説明不能な変更0を記録した。
- 初回対象回帰では、範囲指定で共通browser identity検査を1件誤除去して空suiteになったことと、旧入力生成に依存するdiscard保護fixtureの1失敗が見つかった。
  identityを元の本文へ復元し、後者は保存済みtab保護と未生成・未配送を検査する形へ移した。初回`target-first.log`は残し、成功`target-second.log`で上書きしていない。
- 対象9ファイル543件、通常npm test入口のCJS142件、Node構文・typecheck / buildが成功した。標準verifyも初回から終了コード0。
  **10,944 passed / 0 failed / 218 skipped、532 passed / 0 failed / 20 skippedファイル**。
  親の成功ログと全552ファイルを照合し、11,068 − 132 ＋ 8 = 10,944、skip不変、説明不能な増減0と確認した。
  差はdesktop-input 176 → 70、extension 362 → 344だけ。通常群10,938 passed / 194 skipped、直列群6 passed / 24 skippedの合計である。
- Chrome ZIPの必須13資産、Firefox stageの実backgroundを候補ソースと照合した。旧3 RPC / 2主要所有者が入らず、ZIPにsrc / test / outputs / .gitは含まれない。
  Firefox stageの確認済み実体も一時worktree外へ保存した。これは配布バイトの検査であり、実機の拡張読込確認とは区別する。
- 通常版アプリ・拡張の起動/終了・接続・設定には一切触れていない。現在のライブ稼働状態も今回は再確認していない。
  開発アプリの起動・再起動、個人用Chromeの再読み込み、実Venice送信、push・PR操作は行っていない。
- 証拠はGit除外の`outputs/venice-project-input-checks/`。
  `retirement-ledger.json`、`preservation-audit.json`、`test-preservation-audit.json`、`count-accounting.json`、`fail-first.log`、
  `target-first.log`、`target-second.log`、`typecheck.log`、`build.log`、`verify.log`、`distribution-inventory.json`、Chrome ZIPとFirefox stageに保存した。

### 不明なこと

- 今回のソースを個人用Chromeと開発アプリへ反映した実機受け入れは未実施。通常版には触れず、反映するときは開発拡張だけを再読み込みする。
- 保存済み旧receiptやinputOpeningsを一般に消してよいかは確認していないため、その互換読込と共通ガードを維持した。

### 次に確認したいこと

- 残るChatGPT command / resume / Stop専用配送とrendererの旧専用翻訳を、共通browser-control・CoreプロセスStopから分離する。
  呼出し元が無い所有者を確認したまとまりごとに整理し、共通Project・承認・ツール・履歴・通知は維持する。


## 2026-11-30 — 旧command / resume / native Stop配送と共通記録を分離

### 分かったこと

- 実装は`a0cc6d7d`、比較元は`c044608e`。redeem / ack / command_step / compact / defer_revival / forget_revival / stop_redeem / stop_ackを削除した。
  8 RPCだけでなく、command取得・successor配置・model / effort URL構築・revival offer・native Stop・専用診断の18関数、7変数を撤去した。
  maintain / activityの旧publication handoff、tab lifecycleの専用offer解除も外した。旧revival markerだけを理由にretryを維持する条件も削除した。
- main / preload / rendererの製品ソース、ローカルProject・承認・grant / kernel / Coreツール・履歴・通知は変更していない。
  CoreのプロセスStopはnative ChatGPT Stopと別の経路で、exec / stdin / poll / run失効時のkillもそのまま。
  authenticated gateway経由の実合成プロセスを使うexec15件・stdin13件では、Stopによるkill・子プロセス停止・別run維持も成功した。
- 保存済みcommandAckOutboxのdrain・失敗保持・元のACK payloadと、通常journalの順序・provisional bindingを保持した。
  source付きterminal failureのexact tab cleanup、settled、deferredRevivals、stopOpeningsの既存読込・保存も残す。
  新しいSendを引き受けるproducerだけを外し、保存値を消す移行は追加していない。既存documentの表示補助focus_tabは配送ではないため今回据え置く。
- backgroundの他158関数・19 HANDLERSの本文とVenice work-tab blockは親と一致する。
  変更した共通2関数（retryWanted / maintainOnce）とactivityは旧配送の呼出し・専用wakeだけを除いた。
  manifest・画像・配色・翻訳・依存・workflowも不変。所有者と全廃止ケースの台帳は`venice-command-retirement.md`、実ソース照合は`preservation-audit.json`。
- 専用41定義52ケースを廃止し、8 RPC拒否、status / activity非実行2件、旧marker専用wake停止1件を追加した。
  最初の10件は製品変更前に全て失敗し、変更後に成功した。fail-firstの344 skippedは-tによる対象外で、ソースに追加したskipではない。
  共通12定義は保存済みreceiptの実drain、残るactivity、実Project URL parserへ継続先を移した。
  それ以外のextension162定義・desktop-input25定義・Project12定義は本文同一。共通assert / timeoutの緩和、新規skipはない。
- 初回対象実行はCJS harnessが消したtelemetryコメントを抽出終端にしていたため、4ファイルが開始時に停止した。終端を残るcurrentConversationDocumentへ1行移した。
  background-windowの抽出終端も残るmaintenanceFlightへ移した。抽出成立を確認するassert、CJS142件とwindow46件のassertは変えていない。
  次の実行では、旧compactを道具にしていた共通tombstone検査をactivityへ移し、ACKのHTTP失敗はtargetId付き実drainで同じfalseを検査するように直した。
  保存済みreceipt fixtureには旧versionと同じlocal / session両方のcustodyを与えた。新しいsenderの再実装や製品の拒否条件変更で通していない。
  新規wake検査は通常presenceによるhello探索を残し、自動pair・旧仕事・alarmが始まらず、token=null・disconnect・旧markerが保たれることを固定した。
  型チェックのunknownエラー1件はfixtureの既知receipt型を注記して修正し、実行値・assertは不変。各初回ログは成功ログで上書きしていない。
- 対象の成功済み8ファイル203件と修正後extension320件、計9ファイル523件、通常npm test入口のCJS142件が成功した。
  Node構文、typecheck / build、初回の標準verifyも終了コード0。
  **10,903 passed / 0 failed / 218 skipped、532 passed / 0 failed / 20 skippedファイル**。
  親の成功ログと全552ファイルを照合し、10,944 − 52 ＋ 11 = 10,903、skip不変、説明不能な増減0と確認した。
  desktop-input 70 → 58、extension 344 → 320、Project successor 25 → 20だけが変化。通常群10,897 passed / 194 skippedと直列群6 passed / 24 skippedの合計である。
- Chrome ZIPの必須13資産とFirefox stageの実backgroundは候補ソースと一致した。旧8 RPCと主要配送所有者は含まれない。
  ZIPにsrc / test / outputs / .gitは無い。確認済みFirefox stageも一時worktree外へ保存した。配布バイトの検査と実機読込は区別する。
- 通常版アプリ・拡張の起動/終了・接続・設定、個人用Chromeには一切触れていない。開発アプリの起動・再起動もしていない。
  実Venice送信、push・PR操作は0。証拠はGit除外の`outputs/venice-command-checks/`。
  `retirement-ledger.json`、`preservation-audit.json`、`count-accounting.json`、`fail-first.log`、`target-first.log`、`target-second.log`、
  `target-third.log`、`extension-final.log`、`typecheck.log`、`typecheck-final.log`、`build.log`、`verify.log`、`distribution-inventory.json`とChrome ZIP / Firefox stageを保存した。

### 不明なこと

- 個人用Chromeと開発アプリへ今回のソースを反映した実機受け入れは未実施。現在のアプリ稼働状態も今回再確認していない。
- 保存済み旧marker / receiptを一般に消去してよいかは確認していないため、互換読込・履歴の順序・共通ガードを維持した。

### 次に確認したいこと

- rendererの旧ChatGPT専用翻訳と残るページ観測・表示補助を、現行Venice UI・共通記録から分離する。
  共通Project・承認・ツール・履歴・通知とCoreプロセスStopは維持し、未使用の所有者を確認したまとまりごとに整理する。


## 2026-11-30 — renderer専用翻訳と旧ページ観測・表示補助を整理

### 分かったこと

- 実装は`58602d29`、比較元は`7f6bcd9c`。rendererの634機能関連キーから68候補を調べ、未参照の長いセットアップ・Goal・自動継続説明36キーだけを全13カタログから削除した。
  計468エントリー。13カタログを「元の辞書−対象36キー」と照合し、他の値・キーとi18n経路・言語選択・英語fallbackは維持した。
  raw参照が残る`same workspace you use in ChatGPT`、短い動的状態名・共通権限や履歴・mainエラーの文言は据え置く。翻訳だけを消して参照中UIをfallbackへ落とさない。
- load_failure / conversation_deleted / usage_observation / focus_tab / page_note / overwriteNow / tabStatus / cos_sign_in_transferを削除した。
  login / session / presence、repair / reveal / follow / image export / title / archive、keep-awake / activity page wakeの専用所有者26関数・26変数とlistener5個も撤去した。
  診断のpage / tab・statusのsignInOfferはnullで形を維持し、browser名・version・6種のtab件数を残す。保存済みlogin / keepAwake / reloadデータを消す移行は追加していない。
- 共通connection / auth / browser-control、通常journal・既存receiptの再送、provenance・discard・描画lease・更新時sending guardを残した。
  main / preloadとrendererのロジック、Venice work-tab block、manifest・配色・画像・依存・workflowは不変。ローカルProject・承認・Core exec / stdin / poll / Stop・履歴・通知もそのまま。
  backgroundの残る128関数・10 handlersの本文は親と同一。共通6関数とregister_document / statusでは廃止呼出し・観測だけを除いた。
  削除した60所有者へのIdentifier参照0、未定義HANDLERS参照0もASTで確認した。境界と全廃止ケースの正本は`venice-page-ui-retirement.md`。
- 専用59定義136ケースを廃止し、8 RPC拒否・旧page job非実行1・設定ACK1・カタログ13の23ケースを追加した。
  最初の22件は製品変更前に全て失敗し、変更後に成功した。共通maintenance・close receipt・alarm floor・window cache・manual-close provenance・browser診断の検査は継続する。
  他のextension113定義・desktop-input24定義とFirefox診断1定義は本文同一。共通assert / timeoutの緩和、新規skipはない。
- 初回対象実行は32失敗で、削除後に残ったrepairs.length参照、廃止漏れのtitle専用9ケース、旧followに依存したwindow cache fixtureを発見した。
  専用参照とケースを外し、cacheの共通採用・拒否条件は実background / managedConversations policyで検査するよう修正した。typecheckの未使用fixture定数OTHERも削除した。
  初回全体は**10,768 passed / 15 failed / 190 skipped、519 passed / 13 failed / 18 skippedファイル**、worker起動エラー1件で終了した。後続の直列2ファイルは未実行だった。
  2失敗はextension-environmentの旧DOM期待値だった。browser sanitization・全tab件数・Firefoxを残し、page=nullとDOM probe未呼出しを検査する形へ切り離した。
  他13失敗（12ファイル）はtimeout / Git応答遅延で、macos-computer-liveのworkerも起動timeout。OSログに16:16〜17:12のSleep / DarkWakeを確認した。
  失敗ファイルだけの再実行は12 passed / 1 skippedファイル・826 passed / 14 skipped、別の表示名30件も成功し、timeoutは再現しなかった。
- 最終参照監査では、browser設定保存の後に削除済みoverwriteNowを呼ぶ1行を発見した。新規回帰で正常な保存がerror receiptになることを先に再現し、その呼出しだけを削除した。
  storageのoverwrite / durations値とnonce付き正常receiptを検査する。追加後のextension / environment / branding 3ファイル231件も成功した。
- 最終候補では実行中だけidle sleepを抑止し、標準verifyが終了コード0。通常群10,784 passed / 194 skippedと直列群6 passed / 24 skipped、
  合計**10,790 passed / 0 failed / 218 skipped、533 passed / 0 failed / 20 skippedファイル**（553ファイル）。
  親の552ファイルと全件照合し、10,903 − 136 ＋ 23 = 10,790、説明不能な増減0・skip不変を確認した。
  差はextension 320 → 197、desktop-input 58 → 55、新規カタログ13だけ。CJS142件、Node構文・typecheck / 最終buildも成功した。
- 既存のverify:ui -- venice-workspaceを変更せず実行し、実Electronのproduction rendererを隔離userData・合成backendで確認した。
  英語／日本語・1280 / 800px、保存済み合成履歴・Tools & access・Venice導線、旧操作の非表示、page error 0を検査した。
  PNG3枚（305,373 / 301,064 / 290,675 bytes）と結果JSON（279 bytes）の実在・非0サイズを確認し、日本語狭幅履歴と英語権限画面を開いて目視した。
  Chrome ZIPの必須13資産とFirefox stageの実backgroundは最終ソースとbyte一致。旧所有者が無く、ZIPにsrc / test / outputs / .gitは無い。確認済みstageも一時worktree外へ保持した。
- 通常版アプリ・拡張の起動/終了・接続・設定、個人用Chromeには触れていない。開発アプリの再起動、実Venice送信、push・PR操作も行っていない。
  証拠はGit除外の`outputs/venice-page-ui-checks/`。catalog-inventory / catalog-retirement / retirement-ledger、preservation-audit、handler-reference-audit、retired-reference-audit、
  first-full-failures / host-sleep-events、count-accounting、fail-first / preference-fail-first / target-first / failed-files / extension-environment-final、
  typecheck / build-final / cjs-final / verify / verify-final、distribution-inventoryとChrome ZIP / Firefox stage、uiのPNG / JSONを保存した。初回ログは上書きしていない。

### 不明なこと

- 個人用Chromeと常用開発アプリへ今回のソースを反映した実機受け入れは未実施。今回のElectron確認は合成backendの描画確認である。
- 現在参照されている旧Settings / onboardingと共有設定の境界、保存済み旧metadataを一般に消去してよいかは未確認。該当文言・保存値・共通ガードを維持した。

### 次に確認したいこと

- 残るrendererの旧ChatGPT Settings / onboardingの専用参照所有者を、共通設定と表示から分離する。
  参照元を先に整理し、現行Venice UI、ローカルProject・承認・ツール・履歴・通知・CoreプロセスStopと既存記録を維持する。


## 2026-11-30 — Generalの旧送信設定とcomposerツアーを整理

### 分かったこと

- 実装は`cf965e8e`、比較元は`41d7ca7b`。Generalに残るfollowUp / enterSends / playfulContinue / mentionCore / mentionPluginsをDOMと初期hint・apply / save・change listenerから削除した。
  廃止したcomposerを起点にするtour.ts、初期化・replay frame・offerと専用DOM / CSSも削除した。readyStartの画面遷移は維持する。
- 既存のsave()のprevious.uiを継承し、旧5値をDOMから既定値へ再計算しない。AppStateでの未設定のown-property、false / true / queueとtourDoneを共有設定保存後も保持する。
  tourDone / IPC・config / backup契約を消す移行は追加していない。共通shortcut helper / dialog、通知・音・quiet hours・省電力・privacy・control APIは残す。
  Electronのsrc/main / preload、grant・kernel・Core exec / stdin / poll / Stop、ローカルProject・履歴・通知の所有者、拡張・manifest・画像・依存・workflowは変更していない。
- renderer/main.tsの変更関数はshowTab / save / applyだけ。他89関数の本文は親と同一で、他の変更は専用import / 初期化の削除だった。
  現行Generalの説明をタイムラインと通知へ合わせ、3キーをja/enへ登録した。13言語・既存英語fallbackは維持する。
  未参照の専用23キーを13カタログから削除（299エントリー）。汎用No thanksや参照中の短いラベルは残す。
  製品480ファイルのAST参照はparse error 0 / 削除キー参照0。全13辞書を親−対象23キー＋該当3キーと比較し、他の値・キーの変更0を確認した。
- 旧General2件・tour統合3件・tour専用ファイル10件、計15ケースを廃止した。新規はja/enのUI / 検索不在2件と、state push後の共有保存で旧値・未設定を維持する2件。
  新規4件の製品変更前実行は3 failed / 1 passed。保存済み値は既に維持されていた一方、未設定値にはrendererが既定値を追加していたことと旧DOM残存を再現した。
  混在General所属検査から旧2設定だけを外し、共通6設定の所属・実保存assertを維持した。shortcutのMac / Windows・de / fr検査も残し、仏語は同じhelperを直接比較する。
  他のrenderer-state.part2の55定義・part3の75定義、shortcutの1定義は本文同一。共通assert / timeoutの緩和、新規skipはない。全廃止ケースと境界は`venice-general-tour-retirement.md`。
- 対象12ファイル314件・通常npm test入口のCJS142件、typecheck / buildが成功した。最終標準verifyも初回から終了コード0。
  **10,779 passed / 0 failed / 218 skipped、533 passed / 0 failed / 20 skippedファイル**（553ファイル）。
  親と全553ファイルを照合し、10,790 − 15 ＋ 4 = 10,779、説明不能な増減0・skip不変を確認した。
  差はrenderer-tour 10件の廃止、renderer-state.part3の5件減、新規General4件だけ。既存IPC・shortcut dialog・通知・実合成CoreプロセスStopの検査も成功した。
- 既存verify:ui -- venice-workspaceへGeneralの確認を追加し、production rendererを隔離userData・合成backendの実Electronで実行した。
  英語／日本語、1280 / 800px、共有設定保存後のshowMessageTimesと旧6値の保持、旧送信 / tourDone呼出し0・page error 0を検査した。
  履歴・Tools & access・Venice導線の既存assertも維持した。PNG5枚とJSON（342 bytes）の実在・非0サイズを検査後にPASSを出した。
  英語General（362,672 bytes）・日本語狭幅General（365,961 bytes）を開いて目視し、説明・スイッチ・改行とスクロール領域を確認した。
  build済みrendererのJS / CSSも旧tour marker・hint・文言0を検査した。これは常用アプリや個人用Chromeの受け入れとは別の確認である。
- 通常版の起動/終了・接続・設定と個人用Chromeは未操作。常用開発アプリの再起動、実Venice送信、push・PR操作も行っていない。
  証拠はGit除外の`outputs/venice-general-tour-checks/`。retirement-ledger / semantic-catalog-audit / preservation-audit / build-content-audit / count-accounting、
  fail-first / target-first / typecheck / build / verify / uiの各ログ、uiのPNG5枚・results / inventory JSONを保持した。

### 不明なこと

- 常用開発アプリへ今回のソースを反映した実機受け入れは未実施。今回の実Electron確認は合成backendを使った製品rendererの確認である。
- 非表示のSetup wizardにはAPI key・tunnel profileと共通権限・plugin管理が混在する。専用ガイド・設定と共有credential管理をまとめて削除できる境界は未確定で、今回は据え置いた。

### 次に確認したいこと

- 非表示のSetup wizard / setup-guide / setup-browserの専用参照を、API key・tunnel profileと共通権限・外部MCP管理から分離する。
  翻訳だけを先に削除せず、保存値と共通のローカルProject・承認・ツール・履歴・通知・Core Stopを維持する。


## 2026-11-30 — 非表示の旧ChatGPT用Setup画像ガイドを整理

### 分かったこと

- 実装は`7de3e0a3`、比較元は`a179e9da`。setup-guide.ts / tool-approval.tsと画像ホスト・拡大dialog・専用CSSを削除した。
  signin / external-browser / tunnel / key / pluginの画像34個とmanifest1個、計35ファイル・1,365,242 bytesを除去し、専用capture-setup-pages.mjsも削除した。
  空になったpluginMoves / step-sideを除き、他のIDは維持する。旧ChatGPTの承認説明はVenice grant承認とは別の所有者だった。
- renderer/main.tsの変更はimport / initの2行削除だけで、92関数の本文は親と一致した。HTMLの全156 input / select / textareaのouterHTMLも一致する。
  profile・APIキー・tunnel ID・共通権限フォーム、connector cardと保存entryは残す。旧localStorage acknowledgementや資格情報を消す移行は追加していない。
  拡張導入の78画像＋manifest1個、計79ファイルも親とbyte一致した。phase-numberと導入手順の共通CSS宣言も残した。
  Electronのsrc/main / preload、grant / kernel・Core exec / stdin / poll / Stop、ローカルProject・承認・履歴・通知、拡張・依存・workflowは変更していない。
- 専用19キーを全13カタログから削除（247エントリー）。残る製品参照をASTとrawで確認し、Review extension等の共有ラベルは維持した。
  各辞書を親−対象19キーで照合し、他のキー・値と既存の言語選択・英語fallbackは不変。所有境界・資産と専用検査の台帳は`venice-setup-guide-retirement.md`。
- provider画面・画像ラベル専用2ケースと、ChatGPT承認案内専用ファイル2ケースの計4件を廃止し、ガイド不在ja/en・APIキー保存・導入資産保持の4件を追加した。
  製品変更前の新規実行は3 failed / 1 passed。APIキー保存は既に成功していたが、旧ガイドDOMと専用資産の残存を再現した。
  optional Desktopの混在検査は開閉・connector表示・state push後の開状態・無保存を維持し、旧画像だけを外してcredential inputのnode / 値保持を検査する形へ移した。
  他のrenderer-state.part2の53定義は本文同一。共通assert / timeoutの緩和、新規skipはない。
- 初回対象は11ファイル370件が成功した。指定したapproval-uiというファイル名は存在せず収集されなかったため、実在するvenice-grant-uiを別に実行して2件成功を確認した。
  合計12ファイル372件、通常npm test入口のCJS142件、typecheck / buildと変更CJSのNode構文検査が成功した。最終標準verifyも初回から終了コード0。
  **10,779 passed / 0 failed / 218 skipped、533 passed / 0 failed / 20 skippedファイル**（553ファイル）。
  親の全553ファイルと照合し、10,779 − 4 ＋ 4 = 10,779、説明不能な増減0・skip不変を確認した。
  差はrenderer-state.part2の2件減、tool-approval-notice 2件の廃止、新規Setup4件だけ。共通資格情報・権限・Venice承認とCore実合成プロセスStopの検査も成功した。
- verify-setup-guideは既存入口を残し、headerの25 layout・必須fieldのempty tint・native keyboard言語切替と保存・optional Desktop開閉を継続する。
  旧carouselと専用画像のpin / 拡大modalだけを外した。verify-browser-setupも旧guide初期化だけを除き、拡張導入・二段階・各browserの図・明示openと狭幅を継続する。
  両方ともPNGと結果JSONを実在・非0サイズ検査してからPASSを出す。verify-venice-workspaceは変更せず、現行履歴・Tools & access・Generalの旧値保持を検査した。
  3実Electron検査が成功し、Setup PNG25枚 / JSON6,975 bytes、browser PNG7枚 / JSON359 bytes、Venice PNG5枚 / JSON342 bytesを保持した。
  日本語640px header、browser狭幅の導入図、現行VeniceのTools & accessを実ファイルで開いて目視した。
- build済みrendererには旧ガイド画像・markerが無いことを検査した。最初の画像名監査は同名のcos-browser-sign-in JS / CSSも拾ったため、画像と共通の別entryを区別して確認した。
  後者のブラウザー資格情報ページは維持する。削除した画像とは別であり、コード削除やfallbackの追加で監査を通していない。
- 旧互換Setupをfixtureで表示すると、browser headerの狭幅では文字の重なりが残る。現行Veniceではこの経路は非表示。ガイドの削除と別の残件として次の参照所有者整理へ引き継ぐ。
  通常版の起動/終了・接続・設定と個人用Chromeは未操作。常用開発アプリの再起動、実Venice送信、push・PR操作も0。
  証拠はGit除外の`outputs/venice-setup-guide-checks/`。retirement-ledger / preservation-audit / build-content-audit / count-accounting、fail-first / target-first / grant-ui / typecheck / build / verify、
  ui-setup / ui-browser / ui-browser-final / ui-veniceと、uiのPNG37件・結果JSON3件・inventoryを保持した。

### 不明なこと

- 常用開発アプリに今回のソースを反映した実機受け入れは未実施。今回は隔離userData・UI-only / 合成backendの実Electronで確認した。
- 残るSetup本体とブラウザー選択には、旧接続案内と共通のprofile / APIキー・権限・拡張導入が混在するため、フォームと制御は据え置いた。

### 次に確認したいこと

- 旧接続案内とブラウザー選択の専用参照を、残す資格情報・権限・拡張導入から切り分ける。
  現行Venice UI、ローカルProject・承認・ツール・履歴・通知・Core Stopと既存記録を維持する。


## 2026-11-30 — 旧接続案内・実行ブラウザー選択UIの整理

### 分かったこと

- 実装`fb28e409`、比較元`4b1a0570`。旧Setupのログイン/ログアウト・実行ブラウザー選択・ChatGPTへのプラグイン追加とworkspace admin案内を削除した。
  common profile / APIキー・権限とMCP接続設定は維持する。拡張導入のブラウザー選択は残し、同じ導入DOMを現行Veniceからdialogで開く。
  ローカルProject・承認・gateway / kernel・履歴・通知・CoreプロセスStop、main / preload / sharedと拡張本体の変更は0。
- 共有設定の保存は旧chatBrowser / cosBrowserMinimizeの値と未設定を保持する。導入先の選択や再描画で保存しない。
  native dialogの開閉・再利用、導入図とキーボード操作、フォルダーを開く既存APIを継続した。
  ブラウザー切替後の遅延open応答やコピー失敗では成功表示しない。導入・ログイン・実Veniceタスク成功を別の状態として扱う。
- MCPの待受・client接触・tool callは観測値で表示する。bigRequestは従来どおりlastRequestAtを表示し、ラベルを「最後のMCPリクエスト」にした。
  共有の接続名・URL・資格情報と明示的な外部ブラウザー導線は保持し、ChatGPTのinstalledAtによる最後のSetupステップだけを外した。
  旧実行先アイコン1件と専用CSS、未使用のsign-in / sign-out glyph定義2行を削除した。フォント本体と拡張導入の79資産は維持する。
- 親のmain関数92個のうち82本文は不変。変更7、専用3削除・導入dialog関数1追加で最終90個。
  ソース内のid付きinput / select / textareaは153個から151個へ。削除は旧ブラウザー選択2個だけで、残りの開始タグは不変。
  新規コピー34キーはja/enへ登録。他言語は既存の英語fallbackを使う。廃止した公開件数の1キーとその複数形だけ13カタログから削除し、その他の既存値変更は0。
- 初回全体は`icon-font.test.ts`の未使用sign-in / sign-out定義2個と、`runtime-enable-and-extension.test.ts`の旧browserContinue前提で2失敗した。
  前者は製品CSSの収録定義を同期し、テストは不変。後者は廃止ボタンのassertだけを不在・新dialog入口のassertへ変更した。
  ZIP / 固定release / preload / IPCと共通の復旧・記録のassertは維持した。修正後の対象5ファイル93件、別のPlugins29件が成功した。
- 最終標準verifyは終了コード0。**10,782 passed / 0 failed / 218 skipped、534 passed / 0 failed / 20 skippedファイル**（554ファイル）。
  親10,779から専用5件廃止・新規8件で+3、全554ファイルを照合して説明不能な増減0・skip不変。
  part1は71→70、part2は71→68、part3は75→74、新規8だけが件数差。廃止名と混在検査の継続先は`venice-connection-ui-retirement.md`。
  CJS142件、typecheck / build、変更CJSの構文検査も成功した。表示確認で重複していたMCP説明1段落を外した追補は、同じ29テスト・build・実Electronで再確認した。
- 実Electronの4検査（browser-setup / setup-guide / setup-access / venice-workspace）が成功した。
  現行Veniceの導入dialog・Plugins / 接続フォーム・履歴・Tools & access・General、ja/enと800px狭幅を確認した。
  旧互換Setup fixtureの導入headerも、見出しと選択肢が重ならないことを矩形検査と実画像で確認した。
  harnessのPlugins入口は実DOMのsidebarPluginsを使い、可視状態から遷移する。PNG46件・結果JSON3件の実在と非0サイズを検査して保存した。
  通常版・常用開発アプリ・個人用Chromeは未操作。実Venice送信、push・PR操作も0。
  証拠はGit除外の`outputs/venice-connection-ui-checks/`にあるfail-first / targeted / final-targeted / plugins-final / typecheck / build / verify-first / verify、
  UIログと画像・結果、preservation-audit / catalog-audit / count-accounting / ui-inventory。

### 不明なこと

- 常用開発アプリへの反映と実拡張の再導入は未実施。今回の画面検査は隔離userData・合成backendの実Electronで、実サーバーや個人用ブラウザーには接続していない。
- 非表示Browserページのbackground tab / refresh / browser preferences等には専用参照が残る。共通bridge port・Disconnectと履歴設定との境界は次のまとまりへ引き継ぐ。

### 次に確認したいこと

- 残る旧Browser動作設定の所有者を、共通接続・履歴保存から切り分ける。保存済み値・資格情報・権限とローカルProject・承認・ツール・履歴・通知・Core Stopを維持する。


## 2026-11-30 — 旧Browser動作設定と共有の接続・履歴管理

### 分かったこと

- 実装`13d6cedd`、比較元`79fd3f69`。backgroundChats / backgroundPlacement / browserOnly / autoRefreshPlugins、旧overwrite / durations、title確認・auto compact / threshold / handoff lengthのUIを削除した。
  rendererのbrowser-preferences / plugin-refresh-offer / plugin-refresh-reminderとResetの初期化・DOM・専用CSSも削除した。
  旧Resetだけを検査する実Electronチェック1本と重み1行を外し、共有検索・現行Veniceの画面検査を継続した。CI workflowとpush条件は変更していない。
- 共通のport / Disconnect・記録ストレージ管理は、既存agents-browser routeの「接続と履歴」として可視化した。メニューと設定検索の両方から到達する。
  portのCLF_BRIDGE_PORTS override・失敗復旧、paired時だけのDisconnect、容量変更と明示確認付きcleanupの既存契約は維持する。
  通常の設定保存は旧ui値とoptionalの未設定、sessions.advisoryTokens / limitTokens / checkWebChatTitlesとcompaction.auto / autoTokens / handoffLengthを保持する。
  廃止したthresholdから閾値を導出し直さない。record=true / retainDays=0は従来の不変条件のまま。handoffPrompt編集は別の所有者として残す。
- 旧refresh acknowledgementのlocalStorageは読み書き・削除せず、旧設定をOFFにする移行も追加していない。
  backendのbrowserPreferences / plugin-refresh API・共通のextension preference receiptは残す。main / preload / shared・拡張・依存ファイルの変更は0。
  ローカルProject・承認・ツール・記録・履歴・通知とCoreのプロセスStopは変更していない。
- mainの90関数は専用1削除・変更2・本文不変87、chatの362関数は専用2削除・変更2・本文不変358。
  id付きinput / select / textareaは151→141で削除は旧10コントロールだけ、残る開始タグの変更は0。
  新しい見出しと説明2キーをja/enへ登録。専用32キーを13カタログから削除し、それ以外の既存値変更は0。
  共通エラー文言`Could not save settings.`と参照中・動的文言は残した。
- 専用11ケース廃止・新規7ケース。混在テストのdirty-field・遅延save・reject後の再試行は、残るworker数・表示時刻のコントロールで継続した。
  全コントロールの保存listener検査、記録の不変条件・port・Desktop権限・録画容量とcleanupのassertは維持する。新規skipやtimeoutの緩和はない。
  初回対象検査の初期化失敗は、削除済みautoRefreshPluginsのchange listener残りを外して解消した。Disconnect検査のfixtureは既存条件どおりpaired=trueにした。
- 関連10ファイル386件、最終layout / i18n / main textsの3ファイル80件、通常npm test入口のCJS142件が成功した。
  標準verifyは初回から終了コード0、**10,778 passed / 0 failed / 218 skipped、532 passed / 0 failed / 20 skippedファイル**（552ファイル）。
  親10,782 − 11 ＋ 7 = 10,778。全554→552ファイルを照合して説明不能な増減0・skip不変を確認した。
  差は専用3ファイルの2 / 2 / 4件、part1の1件・part3の2件廃止と新規7件だけ。廃止名は`venice-browser-settings-retirement.md`。
- typecheck / build、実Electronのvenice-workspace / settings-searchが成功した。
  現行Veniceの「接続と履歴」と記録容量dialogをja/en・1280px / 800pxで確認した。旧説明・重複見出しを外し、既存の設定カードと文字サイズを使う。
  設定検索では記録容量へのfocus / in-viewと他の共有設定への遷移を確認した。容量dialogは開いて閉じるだけで、clearImageStorageは0呼出し。
  証拠はGit除外の`outputs/venice-browser-settings-checks/`。PNG17枚 / 結果JSON1件とログ、retired-cases / retired-catalog-keys / preservation-audit / catalog-audit / count-accounting / ui-inventoryを保持する。
  通常版・個人用Chromeは未操作。常用開発アプリの再起動、実Venice送信、push・PR操作も0。

### 不明なこと

- 常用開発アプリを使った実機受け入れは未実施。今回は隔離userData・合成backendの実Electronで、実拡張の切断・port変更・記録データの削除は行っていない。
- 非表示Goal / Models / Workers設定には専用参照が残る。共通の資格情報・ツール管理との分離は次のまとまりへ引き継ぐ。

### 次に確認したいこと

- 残る旧設定UIを、保存済み値と共通の資格情報・権限・ツール管理を維持して整理する。ローカルProject・承認・履歴・通知・Core Stopは残す。


## 2026-11-30 — Chat On Steroids 2.1.57の共通修正を選択的に導入

### 分かったこと

- 公開リリース `v2.1.57`（`7b1bfad6`）の30 non-merge commitから18件を採用。
  Files / Git / searchのPOSIX名、不正UTF-8・rename・BOM、シグナル終了コード、browser種別、
  bridgeの400 / null / 413、Linuxのウィンドウ復帰とUI検証helperを取り込んだ。
  出典・採用理由と全ローカルcommit対応は `venice-upstream-2.1.57.md`。
- ChatGPT専用の添付送信・Setup・composerを復活させず、現在のVenice表示名をDEV badgeへ変えていない。
  version表記2.1.55、productName / appId、権限既定値、Venice provider / gateway / observer / stdin / Core Stopを保持。
  Gitの衝突は両修正を残し、mainの衝突は既存template画像と環境変数ゲート付き診断を残して解消。
- Veniceで追加した2回帰は、実SIGKILLの137・出力・callId再取得と、認証HTTPでの400 / null / 413、401・410の優先順。
  既存のstdin / poll / revoke / Stop回帰も通過した。共有read/write/shellの承認範囲を変えていない。
- 初回対象テストはElectronの遅延取得が並列競合し、project-gitが収集段階で失敗した。他9ファイルは1,041 passed。
  単独requireで本体を先に解決し、失敗ファイルを含む6ファイルは71 passed / 0 failed / 5 skipped。
  rootとworktreeのnode_modulesは非symlink・別inodeであり、共有していない。テスト側の判定やtimeoutは変えていない。
- 最終候補の標準verifyは全体1回で **10,818 passed / 0 failed / 222 skipped、534 passed / 20 skippedファイル**。
  通常群10,812 / 198、直列群6 / 24の合計。前HEAD比は44追加（40成功・Linux専用4skip）、説明不能な増減0。
  既存テストの削除・新規skip化・assert / timeout緩和はない。CJS142成功は別集計。
- typecheck / buildと実Electron3検証が成功。英語1280px / 日本語800pxで不完全Git一覧がcleanと表示されず、
  端末の実入力・Ctrl-C・非0終了・paneの収まりを確認した。生成PNG / JSONは33件すべて非0バイト。
  証拠は `outputs/upstream-2.1.57-checks/` の各log、imports / count-accounting / test-preservation / ui-artifactsのJSONとui/。
- 通常版・個人Chromeは操作せず、アプリの手動再起動・実Venice送信・push / PRも行っていない。

### 不明なこと

- Linux / Windowsの実機とパッケージ生成は今回未実施。Linux trayは依存注入の分岐検査、
  不正UTF-8名の実filesystem試験4件はLinuxでの確認が必要なまま引き継ぐ。MacのBOM・バックスラッシュ名は実Gitで成功。
- 稼働中開発版への手動再読込は行わず、実Veniceモデルへの送信も再検証していない。

### 次に確認したいこと

- 既存キューどおり、残るGoal / Models / Workers設定UIを共通資格情報・権限・履歴から分離する。
  通常版と共通承認・ツール・履歴・通知・CoreプロセスStopを維持する。


## 2026-11-30 — 旧Goal / Models / Workers設定と共有管理を分離

### 分かったこと

- 実装`4dd898a0`、比較元`367b141d`。Goal / Loop / Continue / turn rotation / finish / handoff、モデル・provider選択、worker起動設定のページ・専用presenter・保存参照を物理削除した。
  全77 DOM ID・35コントロールを削除し、残る106コントロールの開始タグ変更と追加controlは0。旧routeは共通Toolsへ解決する。
- 共通のOpenRouter / custom APIキー管理と既存checkoutの確認付きcleanupを「ツールとアクセス」へ残した。
  secretは既存IPCを使い、空欄no-op・成功値だけclear・IPC中の新入力と失敗した入力を保持する。SettingsPatchへキーを混ぜず、モデル探索やVenice輸送の変更を開始しない。
  checkoutのreviewは明示操作だけ。既存run / agent identityとmainの確認を維持し、キャンセル後に行・action・focusが復帰する。
- 共有Settings保存は旧ui / goal / compaction / multiAgentの値・optionalの未設定を保持する。
  Homeのtool exposure、共通アクセス・Skills・接続・記録容量は残す。main / preload / shared・拡張・package / 依存・CIの変更は0。
  worker設定rosterを消しても共有state・session live badgeの更新は継続する。ローカルProject・承認・ツール・履歴・通知・Core Stopは変更しない。
- renderer mainの89関数中87、chatの360関数中348、chat-modelsの23関数中16が本文不変。
  chatは専用8削除・shared style wiring 1分離、chat-modelsは専用reviewer 1削除。それ以外の変更関数をpreservation-auditへ記録した。
- 専用base key120と、参照が消えたcatalog件数・pending / deliveredの派生plural formを13カタログから削除した。
  言語別の削除合計は120〜129、新規の共有見出し・説明はja/enへ2キー。残存既存訳の変更は全言語0。
  共有のgeneric base keyと動的文言は残す。全件のkey一覧・言語別収支をcatalog-audit / retired-plural-keysに記録した。
- 専用37宣言・展開後40ケース廃止、新規7ケース。全廃止名と理由は`venice-agent-settings-retirement.md`。
  混在のdirty-field / 遅延save・reject / focus / caret / 言語切替 / 検索 / scroller・ページ切替は現行共有UIへ対象を移して継続した。
  共有pickerの形状・change 1回・Escape・focus後の幾何と画素不変も共有portで継続した。assert / timeout緩和・新規skipはない。
- 初回全体通常群は10,775 passed / 4 failed / 198 skipped（531 passed / 3 failed / 19 skippedファイル）。
  renderer-timeline.part5の2件は旧agents-goal等のclickでnull、renderer-i18n-sourceの1件は残った孤立plural form、runtime-enable-and-extensionの1件は廃止worker上限の補足文参照だった。
  同じ実行logから調査し、旧参照だけを共有Tools / 接続と履歴・拡張導入statusへ移した。pluralは製品catalogを修正し、テストは変更していない。
  対象3ファイル97件とtimelineの該当2件が成功した。timelineの残る147件は切り分け時の-tによる対象外で、skip化していない。
- 修復後の標準verifyは終了コード0、**10,785 passed / 0 failed / 222 skipped、535 passed / 0 failed / 20 skippedファイル**（555ファイル）。
  通常群10,779 / 198とnative直列群6 / 24の合計。10,818 − 40 ＋ 7 = 10,785、全554→555ファイル照合で説明不能な増減0・ファイル削除0・skip不変。
  CJS通常入口は別集計で142 passed / 0 failed / 0 skipped。typecheck / buildとprivacy / notices / native source metadata / ripgrepも成功した。
- 実Electronのvenice-workspace / accessibility / chat-stays-at-end / chats-at-once / settings-search / dropdown-layout / settings-focusの7本が成功した。
  ja/en・1280px / 800pxのキーとcheckout管理を目視し、既存の配色・書体・共有settings構成を使用した。
  `settings-layout`のHealth figures整列は候補・隔離した比較元の再buildとも同じ17.1015625px / 14.4921875pxで失敗した。
  HealthのDOM / CSSと差2px以内のassertは変更していない。既存の未解消課題として、成功7本と分けて保持する。
- 証拠はGit除外の`outputs/venice-agent-settings-checks/`。PNG124枚・JSON2件は全て存在・非0サイズ。失敗したsettings-layoutの資料も含む。
  最終全体はverify-final.log、初回はverify.log、画像台帳・件数収支・静的保持監査と残存script参照の理由も保持した。
  通常版と個人Chromeは未操作、アプリの手動再起動・実Venice送信・push / PRなし。

### 不明なこと

- 常用開発版を使った実機受け入れ、Windows / Linuxとパッケージ生成は未実施。今回は隔離userData・合成backendの実Electronで、実キーや実checkoutは操作していない。
- 共有Healthの微小な上下整列差は未解消のまま引き継ぐ。Toolsに残る非表示ChatGPTのPersonality / Writing styleとcomposerの所有者はまだ削除していない。

### 次に確認したいこと

- 次は会話スタイル設定のDOM・保存・専用presenterを分離する。共通資格情報・権限・ローカルProject・承認・ツール・履歴・通知・Core Stopと保存済み値は維持する。
  非表示composerの整理は別のまとまりにし、Desktop AX / visionより先に行う。


## 2026-11-30 — 会話スタイル編集UIと共有Core instructionの分離

### 分かったこと

- 実装`8ada6cbb`、比較元`ef7cfc85`。Personality / Writing styleは旧rendererで非表示だったが、保存値は共通Core MCPのinstruction生成にも使われていた。
  `src/main/mcp/tools.ts`→serverInstructions→codingInstructionsが所有する経路なので、UIを整理しても生成器・既定文・config / IPCを消さない。
  Coreの初期化でinstructionを返すことと、クライアントによるモデルへの全文送付は別の事実として維持する。
- 旧DOM10 ID・textarea2個・編集listener・chatStyleDraft / wireChatStylesと、専用paint / CSSを削除した。
  共有保存では旧uiのキー欠落・明示undefined・空文字・カスタム文を保持する。フォームからの既定文書戻し・再trimを止めた。
  Toolsの説明は既存の共有文言を使い、provider別の重複上書き処理も削除した。新たなVeniceモデル設定は設けていない。
- src/main / src/preload / src/shared・拡張・依存・CIの差分は0。共通のローカルProject・資格情報・権限・承認・ツール・履歴・通知・Core Stopと保存形式は維持する。
  renderer mainは89→88関数、専用1削除・save / apply変更・86本文不変。chatは353→352、専用1削除・initChat変更・351本文不変。
  静的controlは106→104で削除2件のみ、残存開始タグ変更と追加controlは0。
- 専用14キーを全13カタログから除き、追加キー・残存訳の変更は0。共通Core prompt内部のPersonality / Writing style見出しは翻訳カタログではなく、そのまま残す。
  汎用Edit prompt / Close prompt / Restore defaultは据え置く。key全件とカタログ収支はretired-string-keys / catalog-auditへ保存した。
- 旧編集UIだけの4ケースを廃止し、新規6ケースを追加した。全廃止名は`venice-chat-style-retirement.md`。
  共有dirty textarea検査はcommandAllowlistRulesへ移し、value・focusのassertにselection rangeも加えた。コマンドは実行しない。
  hidden項目の設定検索、⌘Kのchat / setting順序・矢印往復・modal終了後のfocus・action可否も共有項目で継続した。
  Core instruction・config・IPCの既存検査は変更していない。assert / timeout緩和・新規skipはない。
- 新規6件のfail-firstは4 failed / 2 passedで、旧DOMと共有保存時の欠落key生成・カスタム文trimを検出した。
  初回関連6ファイルは183 passed / 2 failed。旧style検索語を使ったrenderer-state.part1の⌘K混在2件が失敗していた。
  同じlogで切り分け、判定を保って記録容量へ対象を移した。再実行4ファイル168件は成功した。
- 標準verifyは全体1回で**10,787 passed / 0 failed / 222 skipped、536 passed / 0 failed / 20 skippedファイル**（556ファイル）。
  通常群10,781 / 198とnative直列群6 / 24の合計。親10,785 − 4 ＋ 6 = 10,787。
  全555→556ファイルを照合し、説明不能な増減0・ファイル削除0・skip不変を確認した。CJS通常入口は別集計142 passed / 0 failed / 0 skipped。
  typecheck / buildとprivacy / notices / native source metadata / ripgrepも成功した。
- 隔離userData・合成backendの実Electronで、venice-workspace / accessibility / settings-searchの3検査が成功した。
  en / ja・1280px / 800pxで旧UI不在と共有キー・checkout管理を目視し、実rendererの共有保存で合成Core personalityと空writing styleが維持された。
  PNG23枚と結果JSON2件は存在・非0サイズ。`outputs/venice-chat-style-checks/`へ画像・log・件数と保持監査を保存した。
  通常版・個人Chromeは未操作。アプリの手動再起動・実Venice送信・push / PR操作は0。

### 不明なこと

- 常用開発版を使った受け入れ、パッケージ生成とWindows / Linux実機は未実施。今回の共有設定保存は合成backendで、実キー・実checkoutは操作していない。
- 既存Health画像整列の課題は前段の記録どおり未解消で、今回は再検証していない。非表示composerの専用所有者は残る。

### 次に確認したいこと

- 非表示composerの旧送信・Goal / plan操作を、共有の履歴・ツール・プロセス表示から分離する。
  Core instruction生成器、ローカルProject・資格情報・権限・承認・履歴・通知・Core Stopと保存済み値・互換receiptを維持する。


## 2026-11-30 — 旧Plan生成のrenderer所有者と共通の進捗表示を分離

### 分かったこと

- 実装0951398b、比較元2ece4ad6。Plan生成の9関数・draft Map・stage editor・新規送り出しとDOM / /plan / CSSを削除した。
  chatの352→343関数、335本文不変。retryPlannedInput・共通controls / process表示とCore Stopは本文不変。
  Core update_planのagentPlan、人への依頼userRequests、保存済みstages / objective・receiptのretryは別の所有者として残す。
- main / preload / shared・拡張・依存・CIは変更0。ui.planBackend・Core instructionの保存値を消す移行はない。
  引用のprepared-plan gateも唯一のcallerと一緒に除き、共通引用の本文・input 1回・focus / caretのassertを残した。
- 旧生成UIだけの19宣言・21展開ケースと、混在する添付 / StopのPlan専用variant各1件を廃止した（合計23件）。
  混在の共通Stop・保存キュー・添付・Skills・Goal保存のassertを維持。新規5ケースと全廃止名はvenice-composer-plan-retirement.md。
  専用31キーを13カタログから削除し、新規キー・残存訳変更0。新規skip・assert / timeout緩和・テストファイル削除はない。
- 修正前の新規5件は2 failed / 3 passedで旧DOMを検出。対象9ファイル574件と通常入口のCJS142件は成功した。
  ただしtimeline fixtureがNodeFilter / CSSをglobalへ渡しておらず、quote / pinのイベント例外をstderrへ出していた。
  jsdom自身の実APIを渡し、pin後focusのassertを追加して修復した。製品側で例外を握り潰す変更はしていない。
- 標準verify全体1回は10,769 passed / 0 failed / 222 skipped、537 passed / 0 failed / 20 skippedファイル（557ファイル）。
  通常群10,763 / 198とnative直列群6 / 24の合計。10,787 − 23 ＋ 5 = 10,769、全556→557ファイルの照合で説明不能な増減0。
  CJS142件は別集計、typecheck / build・privacy / notices / native source metadata / ripgrepも成功した。
- 実Electronのcomposer-ui / venice-workspace / settings-layout / accessibility / settings-searchの5本が成功した。
  PNG / JSON94件の存在・非0サイズを確認し、dark / lightのHealth・狭いcomposer・現行Veniceの共有管理を目視した。
  証拠はGit除外のoutputs/venice-composer-plan-checks/。通常版・個人Chrome・常用開発版の再起動・実Venice送信・push / PR操作は0。
- Healthは独立した0c550e67で修復。先行比較元でも上17.1015625px / 下14.4921875pxで失敗していた数値のまとまりを、padding合計27pxを保って1px上へ移した。
  修正後はdark / lightとも上16.1015625px / 下15.4921875px、上下差2.609375→0.609375px。
  既存の2px判定とglyph / 2width / 2zoomの検査は緩めていない。測定JSON・実PNGを保存し、venice-health-alignment.mdへ原因と再実行を記録した。

### 不明なこと

- 常用アプリへの反映後の実機受け入れ、Windows / Linux、パッケージ生成は未実施。実Veniceの追加試行や成功率の新規測定は行っていない。
- この全体実行でもstate fixtureの別のpinケースにCSS未注入のstderrが5件あった。製品の失敗やテスト赤ではないが、画像生成整理と並行して実API注入とfocus assertを同じfixtureへ追加し、次の検証で確認する。

### 次に確認したいこと

- 同じ非表示composerに残るChatGPTの/image生成要求を、実Skill・共通画像添付 / 履歴 / 保存から分離する。
  Goal / Loopの専用生成・送信所有者はその後のまとまり。共通のProject・承認・資格情報・ツール・履歴・通知・Core Stopは維持する。


## 2026-11-30 — 画像生成コマンドを共通の画像機能から分離

### 分かったこと

- 実装f2c8a206、比較元0c550e67。/imageはChatGPTの画像生成を使うため、その1入力からCore mentionを外す旧専用経路だった。
  rendererのpictureRequestFor・typed commandの特別解釈・menuのdraft書換え・sendInputのimageRequest生成とAPP_COMMANDSのimageを削除した。
  未登録/imageのprefixを勝手に取り去らず、既存のSkill / 入力経路へそのまま渡す。mainのSkill存在確認・拒否は変えない。
- 実Skillのimageは/imageと/prompt imageの両方で維持。汎用の画像添付・履歴 / 保存・CSP、Core image結果とmain / preload / sharedのimageRequest互換契約は残す。
  chat343関数中3関数だけを変更し、340本文不変。retryPlannedInput・共通controls / process表示とStopは本文不変。
  main / preload / shared・拡張・依存・CIの差分0。専用説明1キーだけを13カタログから削除し、新規キー・残存訳変更0。
- 旧menu / bare-image専用1ケースを廃止した。typed imageの混在ケースはprefix不変・余計なflagなしと次の普通の入力の検査として継続した。
  新規3ケースのfail-firstは1 failed / 2 passed。対象9ファイル625 passed / 0 failed。
  台帳はvenice-composer-image-retirement.md。テストファイル削除・新規skip・共通assert / timeout緩和はない。
- 別の0293c7abではstate fixtureにもjsdomのw.CSS / w.NodeFilterを渡し、pin 5回すべてのfocus assertを追加した。
  前段全体で見つかったCSS is not definedは本体を変えずに解消した。今回全体のReferenceError出力は0。
- 標準verify全体1回は10,771 passed / 0 failed / 222 skipped、538 passed / 0 failed / 20 skippedファイル（558ファイル）。
  通常群10,765 / 198とnative直列群6 / 24の合計。10,769 − 1 ＋ 3 = 10,771、全557→558ファイルを照合し説明不能な増減0・既存skip不変。
  typecheck / build・privacy / notices / native source metadata / ripgrepも成功。CJS6ファイルは変更対象外で、前段142 passed / 0 failed / 0 skippedを再利用する。
- 実Electronのcomposer-ui / venice-workspaceも成功。実際にロードされた/一覧でReviewがあり、旧Plan / imageが無いことを確認した。
  共通添付・モデル・Goal / queue / Core plan・Stop等の既存検査を継続。PNG / JSON44件は存在・非0サイズ。
  狭幅composerと日本語の保存履歴を目視し、通常版や個人Chromeは操作していない。証拠はoutputs/venice-composer-image-checks/。

### 不明なこと

- 常用アプリでの受け入れ、Windows / Linuxとパッケージ生成は未実施。実Venice送信・push / PR操作は0。
- 旧Goal / Loop生成・送信とモデル / compact等の非表示composer所有者は残る。これらを整理し終えたとは扱わない。

### 次に確認したいこと

- Goal / Loopの専用request・新規opening・操作UIを、保存済み状態と共通の履歴 / controls / Core Stopから分離する。
  goalProgressは新規生成だけでなく保存中・保存済みの表示にも使われ、refreshSessionControlsはCore plan・human requests・プロセスStopを同時に扱うため、関数ごとの一括削除をしない。
- 2つのrenderer fixtureは、Window例外をstderrに出しただけでもテストが通っていた。実例を検出する失敗guardを加え、全consumerで確認する。


## 2026-11-30 — rendererのWindow例外をテスト失敗にする

### 分かったこと

- 実装28df6767。2つの既存renderer fixtureでWindow ErrorEventを保持し、afterEachで例外0件をassertする。
  stateの独自setDom windowにも適用し、console出力を抑制せずpreventDefaultも呼ばない。製品側の例外fallbackは追加していない。
- 元のNodeFilter欠落だけを一時的に再現した負例で、既存test本文のassertはそのまま成功する状態からafterEachが失敗した。
  「No unhandled renderer window exceptions」と元のReferenceErrorを検出し、非0終了を確認した。finallyでAPIを復元し、現物の復元も再確認した。
  -tによる診断対象外121件は恒久的なskipではない。テスト定義・timeoutの緩和や既存assertの削除はない。
- 依存グラフで2 fixtureの推移的consumerを全22ファイル特定し、復元後は826 passed / 0 failed / 0 skipped。typecheckも成功。
  最終全体verifyと各ファイルのcase数が一致し、新規 / 廃止caseは0。
  製品・依存・CIは変更0のため、未変更部分の全体10,771 passed / 0 failed / 222 skippedとnative証拠を再利用した。
- 標準npm test / verifyでも同じafterEachが走る。別コマンドだけの検査にはしていない。
  再現と根拠はvenice-dom-test-globals.md、証拠はoutputs/venice-dom-error-guard-checks/。通常版・個人Chrome・実Venice・push / PRは操作していない。

### 不明なこと

- このguardはjsdomのWindow例外を検出する。OS / native / ネットワークや実モデルの成功率の証明には置き換えない。

### 次に確認したいこと

- 旧Goal / Loopの専用生成・送信所有者を、共通controls / history / process Stopから分離する。保存データと共通APIは保持する。


## 2026-11-30 — 次のGoal / Loop整理の所有境界を確認

### 分かったこと

- c9ed9935の読取で、新規Goal生成と既存chatへの保存が同じsaveSessionObjective listenerに入り、goalProgressは両方のstatusを描画していた。
  refreshSessionControlsもCore plan・human requests・turn状態と旧Goal editorを兼ねているため、Goalという名前だけで関数ごと削除する方針は採らない。
- 新規chatのnewChatTasksはwindow-local Mapで、localStorageへ保存する本文draftのcreateComposerDraftsとは別。
  durableなInputEntry / sessionのobjective・stages・automationとreceiptを消す移行は別問題で、今回も次のUI整理でも行わない。
- stopCurrentTurnはChatGPT turn停止、stopBackgroundProcessはCoreのsession / processId / incarnation付き停止。
  Core Stopの維持を、旧ChatGPT turn配送の維持と混同しない。mainのprovider拒否は引き続き権限の境界として残す。
- 次の範囲・caller・継続検査をvenice-chatgpt-cleanup.mdの「Goal / Loop整理の開始点」へ記録した。
  追加の製品コード変更・ケース削除・実送信・通常版操作・push / PRは0。

### 不明なこと

- Goal / Loop UIの専用ケースと混在ケースの全数分類は次の実装単位で行う。今回の段階で削除許可リストを先取りしない。

### 次に確認したいこと

- 同文書の境界からGoal / Loop editor・request・app commandをまとまりで整理し、共通の保存データ・本文draft・process Stopと既存APIを残す。


### Goal / Loop参照ケースの追加調査

- 上記c9ed9935の32宣言を本文まで読み、literal it.each換算41caseを専用UI候補25caseと混在16caseへ分類した。
  i18n・recording / bridge・first-messageの復元・local session / exact ACK・compact / cancel・本文draft・shared recovery / timer・modifier配送の11宣言を、共通assertが残る混在として扱う。
- 全名・本文・理由はoutputs/venice-composer-plan-checks/goal-case-classification.json。再生成用のsource inventoryも同じ場所へ保存した。
  これは次の所有者へ渡す調査で、既存test削除・assert変更・collection件数変更は0。実装時の専用ケース廃止台帳と最終件数照合は、実装の差分に対して確定する。


## 2026-12-01 — Goal / Loopのrenderer所有者を保存状態から分離（GOAL-UI-20261201）

### 分かったこと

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

- newChatTasksはwindow-localで、永続化する本文draftとは別。廃止したMap参照だけをadoptAcceptedOpeningから除き、ACKと本文・添付の移動を維持した。
- 単なるcheckVisibilityや非0サイズではopacity=0のmenuを通してしまう。今回のnative回帰は実hover・opacity=1・opacity込み可視性・本文・finish送信を確認し、PNGも実際に開いた。
- native試験に追加したキュー行が次のEdit試験へ残る競合は、消去後のrenderer反映を待って修復した。既存assert / timeoutを変えていない。
- 実画面と測定値はisolated Electron / synthetic IPCでの結果。通常版・個人Chrome・実モデルには接続していない。

### 不明なこと

- 整理後の実Veniceモデルの連続成功率とDesktop AX / visionは未測定。以前の文字MVP成功1試行を新しい実測に数え直さない。
- 既存のmain側Goal / compact等はproviderで拒否する互換APIとして保持した。今回のrenderer削除でbackend削除まで完了した扱いにはしない。

### 次に確認したいこと

- 非表示composerのモデル選択・compact / resumeの残存ownerを、共通token表記・履歴・本文draft・Core plan / requests・Core Stopから分離する。
  保存値やmain契約の削除を先行させず、一つの所有単位と実画面・全体収支で進める。

## 2026-12-01 — 旧モデル/Compact整理とread-only Desktop・PNG入力（DESKTOP-MVP-20261201）

### 分かったこと

`3bf42f8b` / `44507723`で旧Compact / Resumeとモデルpicker / sliderのrenderer所有者・専用app commandを整理した。
保存済みhandoff / exact default / InputEntry / receiptとretry・model表記、本文draft・共通context / Project / Core plan / human requests / Core process Stopは保持する。
共有renderer owner10個と、config / shared types / 通知 / recorder / package identity等11ファイルを基点d8867752と比較し、変更0を確認した。
残る旧providerライブラリは起動/IPC/HTTPと実行ownerで拒否する互換経路。物理削除まで完了した扱いにはしない。台帳は`venice-residual-owners-20261201.md`。

`68a5b579` / `0ee4734d`でDesktopのread-only observeを既存gateway / host-admitted kernel / nativeへ接続。
既定OFFのscreen同意をread / write / shellから独立させ、live See the screen権限・run / session・認証済みtab / documentを検査する。
操作やclipboardへ昇格せず、失効中の出力を返さない。同じcallIdは記録を返し、失効後の新規callは拒否する。
macOSの専用子ウィンドウでnative AX17要素と640×416 / 46,044 bytesのPNGを実測し、画面も目視した。通常版や個人画面は対象にしていない。

PNG入力は1枚・700,000 bytes・400万画素まで。preview / Removeと送信先説明を既存パネルに追加し、画像はnative Fileとして次turnへ別添付する。
base64はprompt / ブラウザーのstep履歴に入れない。未知selector・upload未確認・未確定添付は拒否し、画像でEnter nudgeやJSON修復時の再添付をしない。準備中もStopを確認する。
実Chromiumの全routeローカル試験で、ユーザー画像→observe結果の2添付、Fileの実decode・サイズ、UI要素のキーボード開閉、light/dark / 390pxを確認した。
モデルは合成応答であり、この2送信はVeniceへの実送信ではない。手動入力画像の保存先はブラウザの会話、native観測のapp内canonical画像記録は既存ownerのまま。

実ローカルツールもread→find→patch→固定Node検査→observe→completed履歴→revokeを連結した。
result.txt=RESULT=42、stdout=validated、exitCode=0。先行観測1を含む6件のhost_admitted履歴と、失効後の拒否が一致した。

標準verifyは**10,750 passed / 0 failed / 222 skipped、543 passed / 0 failed / 20 skippedファイル（563）**。
基点10,750 − Compact専用4 − モデル専用17 ＋ 新規21 = 10,750。全ファイル照合の説明不能な増減0、既存skip不変。
CJS通常経路は142＋7=**149 passed / 0 failed / 0 skipped**。型・build・実Electron composer / Venice workspaceも成功した。
新規Desktopの合成契約テストをmacOS adapter固定へ追補し、ホストOS依存を避けた。追補後9 passed、実OS dispatchはnative実測で確認。

初回全体ではgatewayのeager Desktop importがkernel定数の初期化と循環し、collection失敗と複数の既存case失敗を起こした。
session.test単独でも再現し、admission後の遅延登録へ修正。旧モデルUIの未使用ph-brain CSS mappingも除いた。
既存PTYテスト`codex-runtime-parity.test.ts`「terminating a POSIX PTY session kills descendants in its process group」は初回だけprocessId期待差が出た。
単独と修正後の全体で再現せずフレークとして記録。PTY実装・assert・timeoutは変更していない。負荷時のyield競合が疑われるが根因は未確定。
初回ログは`verify-first.log`、修復後は`verify.log`。collection減少を削除やskipで処理せず、全caseが戻ったことまで確認した。

記録と再現手順: `venice-overnight-20261201.md`、`venice-desktop-observation.md`、`venice-image-input.md`。
ログ・件数台帳・保護監査は`outputs/venice-overnight-checks/`。有効な合成PNG / JSON / result.txtは`artifacts/`へ退避し、userDataや古いモデルmenu画像は証拠に含めない。
通常版・個人Chromeの操作、実Venice送信、push / PRは0。

### 不明なこと

- 実Veniceでのnative添付受付と無料vision対応モデルの画像理解・成功率。ローカルFile受付を実モデルの認識成功に数えない。ロードマップ10の完了条件は据え置く。
- Windows / Linuxのnative実機、PNG以外の入力。今回の実機受け入れはmacOSのread-only AX / screenshotまで。

### 次に確認したいこと

- 新しい送信枠・無料vision対応モデル・専用合成画像を具体化して、実Veniceの添付受付→内容判定→Stop / 失効を測る。
  9はmacOS read-only完了、10 / 11はこの実モデル経路と他OS実機を残して進行中。


### 正本へのローカル統合

基点d8867752・cleanの正本を確認して、bb3bdbbcまでfast-forward統合した。正本`/Users/atsu/chat-on-venice`でbuildとmacOS arm64 native backendの既存ビルドも成功（`root-build.log` / `root-desktop-helper-build.log`）。pushは行っていない。
有効な合成証拠はworktree外の`outputs/venice-overnight-checks/artifacts/`に保存し、native windowと画像添付のprovenanceも照合した。

開いている実Veniceページとインストール済み開発拡張への反映は未実施。次の実測前に**Venice開発版だけ**を再起動し、開発拡張と専用Veniceタブを再読み込みする。通常版CoSは止めない。


## 2026-12-01 — 実画像認識の事前確認とモデル変更ガード（VISION-PREFLIGHT-20261201）

### 分かったこと

- 新しい実測枠は新規合成chat1件・PNG1枚・最大2送信。readのみ、write / shell / Desktop OFF。カードは640×400 / 11,575 bytes、答えを指示やファイル名へ埋め込まずローカル採点用に分離した。現時点はアップロード0・推論送信0。
- 専用の空chatで通常UIが取得したmodel catalogのGET応答を読み、選択中のplain Private GLM 5.3 Flash（`z-ai-glm-5-3-flash`）はactive / usesCredits=false / supportsMultiModal=true / maxImages=10と確認した。認証情報・個人の履歴や生の通信記録は保存していない。
- 同じ表示名のE2EE有料variantも存在する。表示文字列だけを無料判定に使わず、選択variantと現在のcatalogを送信前に確認する。[公式FAQ](https://venice.ai/faqs/all)には非visionモデルからの添付時自動切替があるため、既存senderに表示名の変更検査を追加した。内部model IDや料金をこのDOM guardで証明するものではない。
- 実DOMの`minds-chat-agent-model-label`を添付前・upload待機中・submit直前に検査する。未取得 / 重複はupload前に拒否、変更は推論前に拒否し未確定添付lockを維持。モデルの自動復旧や画像再送はしない。従来のtext-only利用へ新しい前提は持ち込まない。
- `minds-chat-file-input`はtextareaと同じform内に1個あった。formのidが未設定でもformが無いとは判断しない。今回selectorの推測修正は0。
- senderの31件と通常CJS153件が全成功（各0 failed / 0 skipped）。149から新規4件、削除・skip・判定 / timeout緩和0。型 / build成功。全体Vitestは前候補の10,750 / 0 failedの証拠を維持し、この拡張限定修正では再実行していない。
- 実Chromiumの合成添付2turn / observe1件・File decode・light/dark / 390pxが成功し、画像も目視した。外部通信0。native PNGは前回の有効な合成captureを再利用し、今回の新規native実測とは数えない。ログは`outputs/venice-vision-live-20261201/`。
- 8765の通常CoSを維持し、空いていた8766でVenice開発版だけを既存専用userDataから起動した。開発版`/hello`はversion2.1.55 / bridge15 / paired=true。
- 拡張反映のための`chrome://extensions/`はブラウザーツールが明示拒否した。別surfaceや間接実行で回避せず、利用者による開発拡張だけの再読み込み待ち。コード検証と実アカウントでの受け入れを分けて扱う。push / PR操作0。

### 不明なこと

- 更新済み開発拡張による実Veniceのnative upload受付と、モデルが画像の内容を正答するか。現在の153合成テストはこの実測の代替にしない。
- 表示名が同じvariant間の変更は表示名guardだけでは区別できない。実測時にvariantと料金が確認できなければ推論を送らず停止する。

### 次に確認したいこと

- 利用者が開発拡張と専用タブを再読み込みしたら、選択モデルの無料 / vision条件・更新UIを再確認し、許可済みの2送信枠内で合成カードを採点する。完了 / Stop失効とread-onlyの状態まで記録する。通常版維持・pushなしを継続する。


## 2026-12-01 — 実Chromeで判明した画像helperの注入欠落（VISION-ISOLATED-20261201）

### 分かったこと

- 利用者の開発拡張再読み込みは反映され、実行中manifestがcheckoutと一致していた。専用tabでpanelのPNGを選ぶと`venice-panel.js:258`が`MAX_BYTES`未定義で失敗した。選択はローカルpreviewの前段階のみで、Veniceへのupload / 推論送信は0。live-approval台帳の最大2送信は消費していない。
- 実行中のplain Private GLM 5.3 Flashは、通常UIのGET model catalogで再びusesCredits=false / supportsMultiModal=true / maxImages=10を確認した。menuのchecked項目もPrivateで、同名の有料E2EEではなかった。モデルの変更操作は0。
- 実ChromeのscriptParsedと既存実行contextを読み、MAINのimage helperはobject、現在のISOLATEDではundefinedと確認した。ISOLATEDのbridge / panelは実注入されていたがimage helperだけがなかった。関数やDOMを書き換える診断注入、拡張の強制reloadはしていない。
- 原因はMAIN / ISOLATEDへ同じscript pathを重ねて登録したこと。Chromiumの[GetJsSources](https://chromium.googlesource.com/chromium/src/+/41c1974ee45429b56c6d0872d8ef010b1c7640a3/extensions/renderer/user_script_injector.cc)は注入済みpathを除外し、[所有者](https://chromium.googlesource.com/chromium/src/+/HEAD/extensions/renderer/script_injection.cc)はextension単位で集合を渡す。liveの実注入一覧と一致した。ブラウザ更新の失敗や利用者の操作ミスとは扱わない。
- 既存のvisual harnessは同じhelperをworldごとに手動注入していたため、このmanifest欠落を再現していなかった。File受付 / decode / boundsの合成証拠は維持するが、通常のmanifestから両worldへ届くことを検証できていたという含意は撤回する。
- 正本`venice-images.js`から別pathの`venice-images-isolated.js`を生成する形へ修正した。mirrorは手編集禁止、内容一致を通常CJSで固定。dev / buildとpackageのstamp前に生成し、Firefox stagingはコピー後の出力先だけで生成する。source非変更・既存permission / scope・無料モデル選択・通常版の動作は変えない。
- CJSを2件追加し、異なるworldのDOMとChromiumと同じpath重複除外を通して両validatorの存在と上限を確認する。既存のmanifest期待値は新pathへ厳密に更新し、削除・skip・assert / timeout緩和は0。visual consumer7本も実ISOLATEDの別pathへ合わせた。package検査はmirrorの収録 / bytes比較を追加した。
- 関連Vitestは4ファイル214 passed / 0 failed、型 / build成功。新aliasを読む実Chromium合成添付2turn / observe1件・PNG decode・light/dark / 390pxも成功（外部通信0）。証拠は`outputs/venice-vision-live-20261201/visual-isolated/`。合成カードも実ファイルを目視した。
- 全体検証の初回は、`docs/venice-recon.test.cjs`の旧ISOLATED filename期待値1件でCJSが止まり、Vitestは未実行だった。期待配列のpathだけを新aliasへ更新した。初回ログ`full.log`を保存した。続く全体は`dev-brand.test.ts`の旧predev / prebuild期待値1件が失敗（10,749 passed / 1 failed / 222 skipped）。既存iconを保った新しい厳密なコマンド列へ更新し、stamp前の生成順序assertも追加した。単独30件成功後、最終全体を再実行した。

最終`npm test`は**10,750 passed / 0 failed / 222 skipped、543 passed / 0 failed / 20 skippedファイル（563）**。通常CJSは**155 passed / 0 failed / 0 skipped / 0 cancelled**。前候補153へ注入回帰2件を追加、Vitestのcase / file / skip数は不変。旧期待値の修正以外に既存検査を外していない。型 / buildは同じ実装候補で成功済み。ログ / JSONは`full-final.log` / `full-final.json`、初回の赤2段階は上書きせず保存した。

### 不明なこと

- 修正manifestを実Chromeへ反映後のnative upload受付と画像内容の認識。今回も合成モデルの回答を実認識として数えない。

### 次に確認したいこと

- 開発拡張だけを利用者が再読み込みしたら、専用tabをこちらでreloadし、両worldのhelper・無料vision条件・readのみのrunを確認して最大2送信枠内で採点する。read rootには同じ合成PNGだけを置き、ログやローカル解答はgrant外へ分けた。通常版維持・pushなし。


## 2026-12-01 — 手動PNGの実Venice認識が1送信で成功（VISION-LIVE-20261201-1）

### 分かったこと

- 承認済みの新規合成chat1件・PNG1枚・最大2送信の枠で、**1試行中1回成功・推論送信1回**。追加送信 / JSON修復は0。readのみでwrite / shell / DesktopはOFFのまま行った。
- `d24db9d4`反映後の実panelで640×400 / 11,575 bytesのPNGをpreviewでき、既存のnative File送信経路を通った。モデルは大きな英数字R7Q2、赤色の円3個、青色の正方形2個を全て正答し、action=doneで終了した。解答はローカルの別ファイルに置き、request JSONにも指示にもR7Q2を含めなかった。
- 現行のPrivate GLM 5.3 Flashを、UIのchecked variantとnative GET model catalog（active / usesCredits=false / supportsMultiModal=true / maxImages=10）で再確認した。同名の有料E2EEではなく、送信前後の表示名変更0。modelの切替操作はしていない。
- 実POSTはouterface.venice.aiの`/api/inference/chat/agents/venice`、HTTP 200。recon #1はbody complete / status 200、SSEのresponse.completedあり。binary PNG 11,575 bytesがmultipartの別partに入り、JSON partへbase64を混ぜていなかった。CDPのgetRequestPostDataはbinary multipartをbase64Encoded=trueで返すため、まずdecodeしてpartを分ける必要がある。
- nativeブラウザー本体のJSON正答と、panelの正答step / 失効済み表示をCUAのcropで目視した。スクリーンショットはこのチャットのinline証拠であり、ローカルPNGを新たに保存したとは扱わない。
- 専用rootには同じ合成PNGだけを置いた。実grantはcore/read / core/findのみ、write / shell / screen=false。ローカルtoolは呼ばれていない。canonical履歴はseq1 started → seq2 completedで、正答43文字がそのまま記録されていた。
- Stop後はUIの失効済み / Stop無効化と、永続grantのactive=falseを確認した。完了後のStopでterminalをstoppedへ書き換えない既存契約どおり、canonical結果はcompletedを保持している。通常版8765と開発版8766を維持、push / PR操作0。
- 実ID / chat URL / runtime参照を含む証拠はGit除外の`outputs/venice-vision-live-20261201/result.json`。認証header・生のmultipart / SSEはexportせず、model選択・MIME / bytes・HTTP status・採点・scope / 失効だけを保存した。コード / テストは今回変更しておらず、直前候補の全体10,750 passed / 0 failed / 222 skipped（543 passed / 20 skippedファイル）、CJS155成功と型 / buildの有効な証拠を再利用した。

### 不明なこと

- 今回のmultipart requestにはmodel IDがなく、送信wireから内部model IDを独立に照合することはできなかった。選択modelの根拠はUIのvariantとcatalog照合。請求残高を読んだり、非公開endpointを再送したりしていない。
- Desktop観測画像→自動で次turnへ添付→実モデルが理解する通し経路。macOS native / 合成File検査と今回の手動PNG成功を、この連結の実測に数え直さない。Windows / Linux・他形式・多様な画像の連続成功率も未測定。

### 次に確認したいこと

- ロードマップ10は手動PNGの実モデル受け入れまで進んだが、対象画面の連結が残るため進行中を維持する。専用合成ウィンドウだけを対象とするDesktop読取と、そのPNG / UI文字のVenice送信は新しい具体的な同意範囲を確定してから実施する。今回のDesktop OFFと未使用1送信を根拠に広げない。


## 2026-12-01 — 固定ウィンドウのDesktop画像が実Veniceまで連結（DESKTOP-VISION-LIVE-20261201-1）

### 分かったこと

- 別途承認された新規合成chat1件・最大2送信・read + Desktop読み取りだけで、**1試行中1完走、2送信を使用**。初期画像の手動添付なしで、実モデルのdesktop/observe要求→実native AX / PNG→次turnの自動添付→doneまで通った。write / shell / controlはOFF、JSON修復・追加送信は0。
- 実装`843a4277`はhost専用の`COS_VENICE_SCREEN_WINDOW`を追加する。macOSの一意な完全一致titleをgrant時にID / title / processへ固定し、承認画面にも読み取り専用の対象行を表示する。ブラウザーから指定・上書きできず、screen同意そのものと生きたSee the screenは従来どおり必要。未設定runと既存read / write / shellの契約は変えない。不正な明示設定・曖昧な対象・他OSはfail closed。
- gateway / kernelは固定ID、または完全一致titleをIDへ正規化したwindow / uiだけを許可する。active / 全ウィンドウ一覧 / 別ID / 部分一致を拒否。nativeの結果もID / title / processとwindow captureを照合し、要求画像の欠落・別capture ID・screen fallbackを公開しない。PID固定とは扱わない。
- 実測後の通読で、native findUiのmatch短絡にはidentityを最後に照合する情報がないと分かったため、固定runに限りmatchも拒否した。フルUI snapshotは残し、通常Desktopの検索挙動は変えない。実測したwhat=windowの経路は変更せず、その実測証拠を再利用した。追加assertと最終全体検証はこの拒否を含む。
- 合成画面の正本は`test/fixtures/venice-vision-window.swift`。AppKitの別processなのでElectron自身の観測除外と混同しない。大きい解答コードはcanvasだけに描き、AXは一般的なimage labelとボタン名だけにした。合成read-rootには55-byteの無害なscope markerしか置かず、fixtureソース・解答・ログはgrant外。Swiftでcompileして実際に起動した。
- native結果は**9 controls、640×452 / PNG 55,497 bytes**。実観測PNGを目視し、合成ウィンドウ以外が含まれていないことを確認した。モデルは**H6T9 / 赤い円2個 / 青い正方形4個 / Fixture action**を全て正答。解答コードは両request JSONとAX文字に含まれていない。
- 送信前にnative UIのchecked variantとmodel catalogを照合し、Private `z-ai-glm-5-3-flash`のactive=true / usesCredits=false / supportsMultiModal=true / maxImages=10を確認。同名の有料E2EEは選ばず、model切替なし。今回の2つの推論URLにはagentModelIdがあり、選択IDとの一致も確認できた。前回の手動PNGでwire IDが無かった事実はそのまま残す。
- 実POSTは2件ともouterface.venice.aiの`/api/inference/chat/agents/venice`、HTTP 200 / response.completed。最初は画像なしJSON、2回目はrequest JSON（14,436 bytes）とPNG 1 part（55,497 bytes）のmultipart。本文へbase64を混ぜず、認証headerや生multipart / SSEはexportしなかった。
- canonical履歴はseq1 started → seq2 host_admitted observe（336ms）→ seq3 completed。kernelの実引数が固定numeric IDであることと、正答120文字を確認。開始から完了までは5,273ms。Stop後のUI失効済み / Stop無効と永続grantのactive=falseを照合し、完了をstoppedへ書き換えない既存契約も維持した。
- 実承認画面の限定対象行と、実panelの観測画像 / tool / done / 失効済み表示をCUAで目視した。画像と実ID / chat URL / HTTPの秘匿情報なしの結果はGit除外の`outputs/venice-desktop-vision-live-20261201/{observation.png,result.json}`だけに保存。送信枠の記録も2/2使用済みにした。
- 専用fixtureは私有sentinelで終了し、開発版だけを同じ8766・専用userDataへ、一時window policyなしで戻した。通常版8765と開発版8766の接続、active grant=0を確認。元からONだったglobal screen設定は変更していない。push / PR操作は0。
- 回帰はVitest **10,758 passed / 0 failed / 222 skipped、544 passed / 20 skippedファイル（564）**、通常入口のCJS **155 passed / 0 failed / 0 skipped**。7つのwindow-scopeケースと1つのdialogケースで前回10,750から+8、成功ファイル+1、skip不変。テスト削除・skip追加・assert / timeoutの緩和はない。型・build・対象3ファイル21件も成功。
- 最初の全体も同じ件数で成功し、その後match短絡の拒否を追加したため最終候補の全体を再確認した。両ログを残し、最終の`full-final.log` / `full-final.json`は322.94秒・exit 0。再現の前提・compile / 起動 / cleanupコマンドは`venice-image-input.md`、権限契約は計画§20へ統合した。

### 不明なこと

- 他OS実機、他の画面や画像・モデルでの反復成功率。1/1成功を一般的な成功率へ外挿しない。固定window policyはmacOSだけで、他OSの同じ制限は未実装。

### 次に確認したいこと

- ロードマップ10はmacOS read-only PNG MVPとして完了、11は進行中を維持する。次は多様な合成課題と反復、未確認OSの受け入れを切り分ける。今回の実送信枠は消費済みなので、新しい実送信へ自動で流用しない。通常版維持・pushなしを継続する。


## 2026-12-01 — macOSローカル総合受け入れ（REGRESSION-MAC-20261201-1）

### 分かったこと

- ロードマップ11を継続。アプリ本体は`843a4277`から変更せず、既存harnessだけを`e50e81f8`で補強した。先行の6 call版native連結3/3成功に続き、実stdin / poll / Stop分離を加えた最終版も**3/3成功**。後者が今回の完全版反復としての集計。
- 最終版は毎回read→find→patch→固定Node検査→observeの既存連結に、実stdinの起動→空poll→入力 / 終了、同じcallIdの再取得、別run A / Bの生存processを追加。stdout / stderrを分離し、replayで入力を重ねず、Stop AでAだけが実終了してBが生存、Stop B後にBも実終了した。失効後の新規pollは拒否。
- host側にexact titleのwindow制限を指定して実nativeを通した。毎回640×416 / 46,044-byte PNG、元の6件に追加5件で**canonical tool記録11件**、host_admitted帰属を確認。5 grantは全てinactive。各回の元の`chain.json`は6件の意味を維持し、追加結果を`process-lifecycle.json`へ分けた。合成windowはsentinelで閉じ、processの生存検査も自身が起動してPIDを返した子だけを対象にした。
- 独立headless Chromiumでpanel / patch / exec / stdin / find / popup / Desktop画像 / 通信断の**8検証全て成功**。全HTTPを合成応答またはabortに限定し、個人Chromeやログイン状態は使わない。通信断はfailed履歴→revokeの順とACK後のUI失効を検査するローカル試験で、今回実タブをofflineにしたとは扱わない。
- 実Electronの独立profileで履歴seed / 別process restore、通知の合成clickによる対象選択、共有workspaceの**4フェーズ全て成功**。OS通知の実showは指定せず、既存の実バナー / 実clickの受け入れとは区別した。通知設定は変えていない。
- 最初のpanel画面テストだけが赤。旧期待は4 RPCで、現行agentの2つのnowステップ＋completedの履歴保存3件を数えていなかった。agentとbackgroundの既存history契約を確認し、7 RPCの全順序とURL、historyのindex / name / args / ISO結果 / completed本文、実history transport一致・同一runを検査する形へ更新。任意件数の許容やhistory除外にはしていない。初回ログ`visual-panel/run-first.log`を保持し、修正後の8検証を保存した。テスト削除・skip追加・timeout緩和は0。
- macOS arm64を標準の`npm run dist:dir:mac:arm64`で再生成。MCP・Sharp / libvips・PTY・tree-sitter・Desktop nativeの実ロードと動作、bundle metadata / icon・実行権8件・Mach-O 24件・deployment floor・署名方針のauditが成功した。Developer IDではなくafterPackのad-hoc resource sealである。
- 既存のGUI smokeは引数なしで通常profileを使うため、そのままローカル実行しなかった。第3引数の専用userDataを追加し、既存CIの第3引数なし契約は維持。8878と専用profileでパッケージのapp started / window loaded / renderer state ready、10秒以上の生存を確認して子だけを正常終了した。専用profileのapp.logも実在し、単なるexit code判定ではない。
- 通常版2.1.57 / 8765と開発版2.1.55 / 8766は前後で同じPID・paired=true。パッケージの8878は閉じ、所有するtest window / processの残存0を確認。通常版・開発版の再起動、実Venice追加送信、push / PR操作は0。
- 画像 / JSONはGit除外の`outputs/venice-final-regression-20261201/`へ保存。Chromium / Electronについては各実行後のmtime・存在・非0サイズを確認してから新しい受け入れfolderへ集め、以前の画面を新しいPASSへ流用していない。mobile暗色の観測画像、日本語の通信断／失効、日本語workspaceと保持履歴を実画像で目視した。
- `src/`・`extension/`実装、package設定 / 依存が同一なので、直前の全体**10,758 passed / 0 failed / 222 skipped（544 passed / 20 skippedファイル、564）**とCJS **155 passed / 0 failed / 0 skipped**を再利用。今回全体を再実行した数字とは扱わない。影響する既存packaging **32/32成功**、typecheck、privacy / noticesは今回実行して成功した。
- 受け入れ表・再実行コマンド・初回の赤は`venice-regression-20261201.md`へ集約し、native検証の説明とprogressを更新した。

### 不明なこと

- 実モデルの反復成功率。前回Desktop画像1/1成功と今回のnativeローカル3/3成功は別集計。Windows / Linuxのnative・通知・パッケージ起動もこのMacでは未実行。

### 次に確認したいこと

- 11はmacOSローカル受け入れ通過、全体は進行中。新しい合成chat3件・最大6送信での実モデル反復は利用者が承認した。無料vision model・固定画面読取だけで行い、以前の使用済み送信枠は流用しない。他OSは対応実行環境で継続する。通常版維持・pushなし。


## 2026-12-01 — 実Veniceの合成カード反復3/3成功（VISION-REPEAT-20261201-1）

### 分かったこと

- 新たに承認された新規chat3件・各最大2送信／合計6送信を使用し、**実モデル試行3件中3件成功**。手動の初期添付なしで、各1回のdesktop/observe→PNG自動添付→doneが完走した。JSON修復・model切替・429・想定外のモデルactionは0。read + 固定合成window観測のみ、write / shell / controlはOFF。
- datasetは毎回独立した英数字と、赤い円／青い正方形の個数を変えた合成カード。順にCT5V / 1 / 3、YH5T / 3 / 1、7T6A / 4 / 2を全て正答し、Fixture actionも一致。形のカテゴリは指示に含め、codeと個数は含めない。codeはAX文字・両request JSONに入っていない。解答／source／ログは55-byte markerだけのread-root外へ置いた。
- fixture変更`0f1ecd68`で1〜4の個数を環境変数から指定可能にした。既存の引数・既定の2円／4四角とその位置は保持。Swift compile後に実起動し、各PNGを目視した。全画像640×452、22,235 / 51,300 / 57,911 bytes。
- 毎回native UIのchecked Private variantとその時点のcatalogで、active / usesCredits=false / supportsMultiModal=true / maxImages=10の`z-ai-glm-5-3-flash`を確認。同名の有料E2EEを使わず、6つの推論URLのagentModelIdも全て一致した。POST 6件全てHTTP 200 / response.completed。各2回目はPNG 1枚をmultipart別partにし、本文へbase64を入れない。認証header・生request / SSEはexportしていない。
- 各runでhostが新しいnative window IDを一意titleから解決し、canonical履歴はstarted→host_admitted observe 1件→completed（seq1〜3）。StopでUI失効済み / Stop無効・永続active=false、完了terminal維持を照合した。3chatのURLと3つのwindow IDが独立していることも検査した。
- この限定試験では、tab専用DebuggerでexecuteTool直前に止めてname / argsを読み、許可したexact window観測だけをresumeした。モデル応答・引数の書換え、修正メッセージは0。時間にはこの照合pauseが含まれる。Breakpoint / Debugger / Network観測は各回後に解除した。
- 準備の中断は2件、どちらも0送信として別記録。最初のbackground fixtureはready前に終了したため、compile完了後に前景execセッションで寿命を保持して起動し直した。第3回の自作REPL補助関数では外側handleが旧tabに残り、承認UIのtab ID不一致でdenyした（grant未発行）。明示的な第3tab用handleへ切り替えてから承認。新規chatは合計3件のまま、実送信も各2件を超えていない。
- 第3回のChrome cropは最初黒で不採用。panelを畳む／開く操作後のcropで実PNG・tool / done・失効済みを目視した。黒い画像を表示確認成功として扱わず、Chrome cropをローカル保存したとは記録しない。元の実観測PNGは各trialフォルダーに保存した。
- 全fixtureを私有sentinelで終了し、開発版だけを同じ8766／専用userDataへ一時policyなしで復旧。通常版8765は全工程で同じPID、両者paired=true、active grant=0、fixture残存0を確認。通知／global screen設定は変更していない。push / PR操作は0。
- `outputs/venice-vision-repeat-20261201/result.json`と`trial-{1,2,3}/{result.json,observation.png}`が、実IDを含むGit除外の証拠。送信台帳は6/6使用済み、画像3枚、全grant失効を記録した。ローカル総合記録は別recordのまま保存し、両者を`outputs/venice-final-regression-20261201/acceptance.json`で結び、ローカル0送信と今回6送信を混同しない。
- アプリ実装・設定schema／依存は変更していない。直前の全体10,758成功 / 0失敗 / 222 skip（544成功・20 skipファイル）とCJS155成功、今回の型・packaging32件・12画面フェーズ・実パッケージの有効な証拠を維持した。新しい全体実行や新規unit caseとしては数えない。

### 不明なこと

- 自然画像・別model・無人長時間の成績。今回の合成カード3種での3/3という測定条件を保持する。Windows / Linuxのnative・通知・パッケージ起動はこのMacでは未実施。

### 次に確認したいこと

- 11はmacOSの合成データによる基本経路の受け入れを通過。Windows / Linux実機を残して進行中を維持する。対応環境での受け入れが次の依存。今回の実送信枠は全て使用済みで、追加送信はしない。通常版維持・pushなし。


## 2026-12-01 — WindowsのVenice観測接続漏れを修復（WIN-OBSERVE-20261201-1）

### 分かったこと

- 前回の「残るのはWindows / Linux実機」という整理には実装不足が含まれていた。Windowsの通常Desktop registrarは`get_window_state`を登録するが、Veniceは`observe`だけをadmitするため、対応handlerがなかった。Linuxも通常名は`linux_observe`で契約が異なる。前回のMac受け入れは維持し、他OSを単なる未検証とは扱わない。
- `721b44ed`で観測部分だけを`registerDesktopObservationTool`へ分離し、admission後の`registerVeniceDesktopTools`からMac / Windows共通の既存native ownerへ接続した。分離前後の観測本文は文字単位で一致、Macのcontrol / clipboard本文は不変。通常Windows MCPはWindow2語彙のまま。Veniceではscreen OFF時に登録せず、control / browser / clipboardは公開しない。Mac限定window policyや既存read / write / shellの契約も維持した。
- 新規13ケースと関連既存29ケース、計42件が成功。Windows選択・実gateway/kernel・所有document・失効前後の再取得・attribution・PNG別block・途中のrevoke／screen喪失を検査し、普通のWindows MCP語彙も固定する。Windows nativeはstubで、UIA / WGCの実機検証には数えない。
- 初版の部分mockは、factory内のimportOriginalからnative/kernel循環を経てgateway側の実Mac登録を先に読み込んでいた。Windowsのdispatch記録を必須assertに追加すると空配列で失敗し、見かけだけの成功を検出した。factoryではロードせず、graph読込後に実セレクターを取得する形へ修正し、gatewayが`win32`を選んだことを確認してから成功とした。初回・中間ログは出力folderに保持する。
- 修正後の全体`npm test`を1回実行し、**10,771 passed / 0 failed / 222 skipped、545 passed / 20 skippedファイル（565）**、CJS **155 passed / 0 failed / 0 skipped**。以前の10,758＋新規13＝10,771であり、全ファイル比較で他のcase数・status変化0。削除・新規skip・assert / timeout緩和は0。既存Veniceテストの変更は新しい登録入口にmockのexport名を合わせた1行だけ。
- typecheck / build成功。修正後のMac実native harnessも、固定合成windowだけで11 canonical calls、640×416 / 46,044-byte PNG、stdin / 空poll / 同一call再取得・A StopでB生存・両run終了まで成功した。新PNGは実在し、Fixture action / Fixture textと赤緑のmarkerを目視。通常版は同じPIDで維持し、追加実Venice送信・push / PR操作0。
- 根拠はGit除外の`outputs/venice-windows-observe-20261201/`。`full.json` / `full.log`、`test-count-delta.json`、`targeted.log`、`typecheck-final.log` / `build.log`、`native/{result.json,chain.json,process-lifecycle.json,observation.png}`を残す。Vitest JSONのfile statusは全skipファイルもpassedなので、20 skipファイルはcaseが全pending等のファイルとして集計し、565全てを成功ファイルと誤記しない。

### 不明なこと

- Windowsの実UIA / WGC・通知・パッケージ起動はこのMacで実行していない。Linuxは既存AT-SPI / display screenshot契約をVeniceへ接続する実装がまだない。Linux nativeの起動だけではこの不足は解消しない。

### 次に確認したいこと

- Linuxは既存の独立opt-in、string window ID / process identity、read-only AT-SPIとdisplay画像の範囲を維持して接続する。Windowsは対応OSで実native観測／通知／パッケージ起動を測る。11は進行中。使用済みの実モデル送信枠は再利用せず、通常版維持・pushなしを継続する。


## 2026-12-01 — Linuxのread-only観測をVeniceへ接続（LINUX-OBSERVE-20261201-1）

### 分かったこと

- `0684c558`で`desktop/observe`を既存Linux観測へ接続した。既存schema / handlerを`registerLinuxDesktopObservationTool`へ分離し、Veniceは読取名だけをaliasする。numeric window backendは使わず、`what: snapshot`と文字列`window_id`でAT-SPI文字観測、`what: screenshot, display: 0`で画面全体のPNGとする。モデル向けguideにも違いを反映した。
- 独立したLinux opt-inとscreen同意・live Screen、所有document / run、既存のbrowser / 自アプリ除外、ref検証・エラー伏字を維持する。OFF時はCLI version/nativeに触れる前に拒否する。input / clipboard / browser toolは登録しない。通常Linux registrarのplatform / opt-in guard、`linux_act`のschema / 本文は不変。通常MCPの公開名と画像予算も検査で保持した。
- 新規fail-firstは未接続で16失敗 / 4成功。接続後の画像負例は、3200×1800の圧縮PNGが400万画素を超え、別の合成noise PNGがledger上限で`RESULT_TOO_LARGE`になる2件を再現した。Venice呼出しだけ、元の認可済みPNGを1280 / 960 / 640 / 320 boxで縮小して既存700,000 bytes / 400万画素 / 各辺4096以内へ収める。別のportal要求は出さず、scopeはdisplayのままsource寸法とresizedを返す。
- 既存Linuxのrefusal境界でVeniceのrun authorityも確認する。inventory待機中にrevokeされたら後続snapshotを始めず、portal待機中のrevoke・screen喪失・opt-in OFFは画像を公開しない。これらと文字列ID・誤ったOS引数・不正PNG・別document・再取得・canonical attributionを23件の新規Vitestで検査した。CJSはLinux snapshotの文字配送とdisplay PNGの別添付・本文／履歴へのbase64非混入を2件追加した。
- 最終候補で全体`npm test`を1回実行し、**10,794 passed / 0 failed / 222 skipped、546 passed / 20 skippedファイル（566）**、CJS **157 passed / 0 failed / 0 skipped**。前回10,771＋新規23＝10,794、CJS155＋新規2＝157。全ファイルのcase/status比較で他の変化0。削除・skip追加・assert / timeout緩和は0。既存テストはLinuxの新しいschemaを明示検査する形と、追加したcurrentCall依存をnormal MCPのnull originとしてmockする形へ合わせた。
- typecheck / build成功。Macの既存native harnessも11 canonical calls・stdin / 空poll / replay・A StopでB生存・両run終了、640×416 / 46,044-byte PNGで成功。独立headless Chromiumの画像UIは2合成turn・1 observe・外部通信0、明色／390px暗色と実PNG添付・折畳み・横スクロールを確認した。実画面を目視し、既存のUI・配色は据え置いた。
- 根拠はGit除外の`outputs/venice-linux-observe-20261201/`。初回／画像負例ログ、`full.json` / `full.log` / `test-count-delta.json`、`typecheck-final.log` / `build.log`、`native/` / `visual/`を保存する。通常版は維持し、実Venice追加送信・push / PR操作0。

### 不明なこと

- LinuxのAT-SPI / portal・WindowsのUIA / WGC、両OSのOS通知・パッケージ起動は対応OSで実行していない。Linux backendは合成応答であり、Mac上のcontract成功をnative受け入れへ数えない。Chrome上の開発拡張の再読み込み・実Veniceへの反映も今回行っていない。

### 次に確認したいこと

- 観測アダプターの実装不足は解消した。11はWindows / Linuxのnative・通知・パッケージ実機受け入れを残して進行中。対応環境でread-onlyの範囲を保って実測し、display画像をwindow限定とは扱わない。使用済みの実モデル枠は再利用せず、通常版維持・pushなしを継続する。


## 2026-12-01 — アプリ側のローカル許可一覧と個別取り消し（LOCAL-ACCESS-20261201-1）

### 分かったこと

- 利用者の「一旦実機ないから大丈夫。開発をつづけて」を受け、Windows / Linuxのnative・通知・パッケージ実機は機材待ちの別枠へ延期した。macOSの基本経路の受け入れは完了として日常運用を進める。他OSの合成contract成功を実機成功へ読み替えない。
- `b4689aed`で、Webパネルが反応しない場合にも使える、Electron側のローカル許可一覧と1件ずつの取り消しを実装した。既存の配色・typography・Venice導線を維持し、普段は件数だけに折り畳む。タイトル・短いrun ID・指示冒頭・承認範囲・rootと固定windowタイトルを表示する。
- gatewayの発行済みactive grantが正本。`SessionSummary.veniceRuns`や履歴の完了から権限を推測しない。完了しても許可中なら残し、永続化待ち／失敗は出さない。複製DTOにbrowser / documentの接続情報を含めず、再起動から実行権限を復元しない。
- native main-frame限定の`venice:activeRuns` / `venice:revokeRun`と`venice:runsChanged`を追加した。UUIDだけで既存revokeを呼び、所有コマンドの終了待機を含むACKを返す。HTTP / MCP / ブラウザー向けrouteは増やさない。read / write / shell / screenの既定・共通履歴・通知・Core Stopは据え置く。Venice側の生成停止や適用済み編集の巻き戻しとは区別する。
- 新規21ケース（backend10 / renderer11）を追加した。別renderer／子frameの拒否、厳密payload、未発行／失敗／復元時の非公開、完了と許可の分離、複製と安全な文字表示、失効ACK・失敗の再試行・旧応答・provider切替とja/enの直接登録を検査する。実登録IPC handler＋既存kernel / process ownerを使うテストでは、実NodeプロセスA / Bの生存を確認し、Aの取り消しでAだけが終了しBは生存、新しいAのcallはRUN_REVOKEDとなった。Electronオブジェクトはstubであり、この試験を実ElectronのIPC往復と混同しない。
- 初期表示は常時展開で、旧来の非0矩形チェックでは画面外の「Veniceを開く」を見逃した。折り畳み・既存導線を先・エラーを一覧の前・一覧内scrollへ修正し、Open Veniceとエラーのviewport内包含を必須化した。厳密検査の初回はdockの既存アニメーション途中を読み、raw座標で下端超過を記録した。既存captureのanimation終了処理の後に同じ厳密条件を検査する順へ直した。timeoutや境界値は緩めていない。
- 初回取得失敗の見出しが「0件」となる誤表示も負例で再現した（1 failed / 10 passed、`unknown-first-read.log`）。件数不明の見出しとja/enキーを追加し、既知の最後の行と再試行を保持する形へ修復した。ACK済みの行は、その直後の一覧取得失敗でも許可中として復活しない。
- 最終候補の全体`npm test`は **10,815 passed / 0 failed / 222 skipped、548 passed / 20 skippedファイル（568）**、CJS **157 passed / 0 failed / 0 skipped**。前回10,794＋新規21＝10,815。全ファイルのcase数／status収支で、追加2ファイル以外の変化0。削除・新規skip・assert / timeout緩和は0。共有renderer fixtureへは新APIの空応答と購読解除stubだけを追加した。先行候補の10,814成功後に上記の負例と修復を加えたため、新候補で全体を再実行した。
- typecheck / build成功。既存の実Electron workspace harnessを拡張し、本物のrenderer＋合成backendで英語明色1280px／日本語暗色800px、折り畳み・focus維持・対象だけの失敗→再試行→非表示・最後のOpen Veniceへのfocus復帰・renderer例外0を確認した。通常の共有権限・設定・履歴の検査も保持した。最終PNG6枚とJSONは実在・非0・今回のsource変更後のmtimeを照合し、明色／暗色の実画像を目視した。
- 根拠はGit除外の`outputs/venice-local-access-20261201/`。`full-final.json` / `full-final.log`、`test-count-delta.json`、`targeted-final.log`、`typecheck-current.log` / `build-current.log`、`electron-current.log`と`electron/{artifacts.json,results.json,local-access-*.png}`を保存する。前段の負例／viewport診断ログも保持する。通常版は同じPIDで維持し、8765 / 8766は両方paired=true。通知設定・個人Chrome・実Venice追加送信・push / PR操作は0。

### 不明なこと

- Windows / Linuxのnative受け入れと、今回の新しい許可UIを含むパッケージ版の確認は未実施。旧Macパッケージ／実モデル3/3の証拠は当時のものとして保持する。新機能は別Electronの実描画と実Nodeプロセスを使うIPC handler検査で確認した。
- 多様な自然画像・別model・無人長時間の成績は未測定。今回、実Veniceの送信枠を再利用していない。

### 次に確認したいこと

- Macの日常運用改善を継続する。既存のgrant32件・結果台帳256件・予約512件の上限は変更せず、取り消しで枠が空くとは案内しない。長期利用時の上限到達と回復は、同一callIdの二重実行防止・保存済み結果の再取得を維持する範囲で別に検討する。
- 他OS実機は対応機材が用意できた時点で再開する。通常版を維持し、追加実Venice送信とpushは別の承認があるまで行わない。使い方と再実行手順の正本は`venice-local-access.md`。


## 2026-12-01 — Venice版の初回導線・README・GitHub紹介文（FRONTDOOR-20261201-1）

### 分かったこと

- 元のREADMEはChat On SteroidsのChatGPT版のままで、元プロジェクトのinstaller、削除済みGoal / worker、ChatGPTへの接続を案内していた。Venice版の英語READMEと日本語README、最初の合成ファイル1件のガイド、docs入口へ置き換えた。元プロジェクトと貢献者へのcredit・MITを保持し、旧setup / tool / release文書は元製品の参考資料として区別する。
- UIは既存のtonalな明暗・system font・ferroマークを維持し、Open Veniceを主操作にした。使い方は3ステップのnative dialogへ分離する。許可フォルダー・shellの独立性とフォルダー外／networkへの権限、画面のread-only範囲、Veniceへ送られるデータをREADME・ガイドと揃えた。設計の正本は`DESIGN.md`。Referoの接続toolはなく、既存renderer / 拡張導入画面とbundled copywriting / craft referencesを使った。
- `provider-workspace.ts`は実bridgeの待受可否とportだけを表示し、paired / presentをVeniceの接続成功にしない。`venice-quick-start.ts`は既存Open / 拡張導入のbuttonを使うだけで、grant・送信・設定保存・OS同意を開始しない。新規13キーをja/enへ登録し、他言語は既存fallbackを維持した。
- 実Electronの初版検査で、Esc後のフォーカス復帰漏れを検出した。close時に使い方buttonへ戻し、別dialogが開いているときはそのfocusを奪わない形へ修正した。実画像ではglobal resetでdialogが左上へ寄っていたため、margin / insetで中央へ配置し、主操作を既存ink / page tokenで明確にした。既存の共通UIや配色は作り直していない。
- 新しいharnessの無操作検査は、言語変更に伴う既存3種の文言同期と、保持sessionのtab追跡1件を混同して赤になった。生ログと既存ownerを確認し、setupの4 methodを正確に固定したうえで、ガイド自身の操作は既存Open URLの1件だけと検査する。既存の共有UI・許可取り消しのassertは保持し、timeoutも変更しない。
- 既存のworkspace harnessを専用Electronで実行し、日英・明暗・1280 / 800px、native Escとfocus復帰、拡張導入dialogへの受け渡し、Open URL、bridge停止表示、例外0、ガイドを対象としたaxeのWCAG A / AA / 2.1 AA違反0（日英）を確認した。29枚のfresh PNGと結果JSONを保存し、既存の履歴・共有設定・権限一覧の検査も成功した。
- README用のPNG2枚は、同じ実renderer＋合成backendからの生成物。存在・非0・今回source変更後のmtimeを確認し、`docs/images/venice-quick-start-{en,ja}.png`へ意図して収録した。個人UIやlive chatを含む実fixtureではない。日英READMEをローカルのMarkdownで描画し、1280 / 390px・画像読込・横はみ出し0・外部request0を確認して目視した。Playwright同梱browserが未導入だったため、既存検査と同じインストール済みChromeを隔離headlessで使用した。追加インストールはしていない。
- 新規テストはガイド8件と公開文書4件。旧hostでの非起動、listener重複なし、読み取り専用の待受表示、誤った接続成功表示の禁止、直接カタログ登録、導入／Openへの受け渡し、文書リンク・PNG・About文とpackage metadataの一致、productName / appIdのリテラル比較を固定した。新規fixtureのmock型がTS7でconstructableとのunionになりtypecheckが失敗したため、callable型を推論するconst mockへ修正した。判定は変えていない。
- `package.json`のdescriptionをVenice版へ合わせた。homepageの変更は既存Linux配布metadataの契約に反したため撤回し、元の値を維持する。version・productName・appId・既存更新処理も変更していない。GitHub Aboutの英日説明・Website・Topicsは`docs/github-description.md`の掲載文案までで、GitHub設定・公開ページは未変更。
- 全体初回は10,825成功 / 2失敗 / 222 skip。失敗は`test/packaging.test.ts`の既存Linux metadata / AppImageケースとmacOS最低要件ケースだった。homepage変更を撤回し、READMEへmacOS 13 Ventura以上の宣言を復元した。単独の該当32件で、前者に隠れていたLinuxの`--no-sandbox` / unprivileged user namespacesの説明欠落も検出し、元のsecurity記録に沿って日英READMEへ復元した。元のpackagingテストは変更せず、文書4件を含む36件が成功した。初回全体は`full-first.json` / `full-first.log`に保持し、配布契約を戻した新候補で全体を再実行した。
- UI実装は`7abc8d04`。配布契約とREADMEの不足を戻した最終候補で全体`npm test`を1回実行し、**10,827 passed / 0 failed / 222 skipped、550 passed / 20 skippedファイル（570）**、CJS **157 passed / 0 failed / 0 skipped**。前回10,815＋新規12＝10,827。全ファイルのcase数／status収支で追加2ファイル以外の変化0、削除・skip追加・既存assert / timeout緩和は0。型チェックと最終buildも成功。本文の配布最低要件とLinux fallbackの復元後、READMEの4描画も再確認した。最新結果は`full.json` / `full.log` / `test-count-delta.json`、`typecheck-final.log` / `build-final.log`。
- 根拠はGit除外の`outputs/venice-frontdoor-20261201/`。`electron-acceptance.log`、`electron/{results.json,artifacts.json,*.png}`、`readme-preview-final.log` / `readme/{results.json,*.png}`、`new-tests-final.log`と型／build／全体のログを保持する。初版の型・focus・harness・browser不足の失敗ログも残す。

### 不明なこと

- この新しいUIを含むパッケージ版と、新しいMacの空checkoutからの導入全体は未実施。既存環境でのbuild・実renderer・文書検査と、新規利用者による手動導入は区別する。Windows / Linux実機は引き続き機材待ちの別枠。
- 実Veniceの追加送信、課金modelの検証、GitHubへの公開反映は実施していない。元の実モデル3/3や旧パッケージ起動を、新UIでの新しい受け入れには数えない。

### 次に確認したいこと

- 新しい案内とローカル許可UIがパッケージ版でも使えるか確認する。配布前には同じproductName / appIdと既存更新処理を持つ点を踏まえ、通常版の置換を伴わない形を別に判断する。
- README／GitHub説明を公開する場合は、対象が`atsu6/chat-on-venice`であることと公開内容を日本語で確認する。通常版維持・pushなしを継続し、Chat On Steroidsの公開リポジトリや既存PRは触らない。


## 2026-12-01 — 新しい初回導線の実パッケージ確認（PACKAGED-ACCESS-20261201-1）

### 分かったこと

- アプリ実装`f5cc4e01`を`volta run --node 22.23.5 npm run dist:dir:mac:arm64`で生成した。ad-hoc resource sealとMCP・Sharp/libvips・PTY・tree-sitter・Desktopの実ロードが成功。通常版のインストール先を変更せず、生成物を専用userData・空きポートで起動した。
- `30b2d605`の`test/venice-frontdoor.packaged.cjs`は、本物のpackage main / preload / rendererをPlaywright Electronで操作する手動入口。`app.isPackaged=true`・正しいapp.asarとuserData・ready後・8765/8766以外のportを必須化した。検証用`COS_DEV_BRAND=1`でnative／rendererタイトルは`Chat On Venice (dev)`。日英ガイド・明暗・native Escとfocus復帰・既存拡張導入への遷移・sessionと設定の再起動保持が成功した。
- 自分の新規プロファイルだけをpairし、実認証HTTPのgrant requestから実承認画面を表示した。root未選択ではAllow無効、write / shell / screenはOFF。実Deny→native main-frame IPC→拒否応答→発行済み許可0件を確認した。Veniceへの送信・ツール実行・debug grantは0。本文のVenice URLは送信元の合成metadataで、アクセス先ではない。
- 承認後のA / B取り消しを通す試験ではnativeフォルダー選択が開いたが、自動操作で合成rootへ移動できなかった。初回はexact focus未確認でキー未配送、新しいAXを取得してフォーカス確認後もフォルダー移動画面の表示を確認できず、90秒で期限切れ。2回目も同じpostconditionを確認できず期限切れとなり、規則どおり保留した。同名の通常版／検証版があるため、app名だけのsurface取得もAMBIGUOUS_TARGETになる。native sheet単体はAX elementなしと返った。製品の取り消し不具合とは断定せず、許可を発行する前に終了した。ログは`outputs/venice-packaged-access-20261201/runtime-{WrpVNF,oDN0rb}/`。未実行の取り消し経路を含む試作harnessはコミットせず、成功した独立範囲だけの入口を残した。
- harness作成中にroot名の既存スキーマ、`getSession`の`data.summary.title`、通常ログの保存先を取り違えて失敗したため、実契約に合わせた。Playwright inspectorを接続したまま`app.quit()`のprocess終了を待つと「Waiting for the debugger to disconnect」で止まる。公開`app.close()`がnative `app.quit()`とinspector切断を行う実装を確認し、起動ごとのapp.logのshutdown完了と実exit 0を検査する形にした。製品コードやassert / timeoutは緩めていない。
- Playwrightのpage screenshotは、このMacのElectron標準ズームでnative windowの下端／右端を切り取っていた。ガイド矩形の実測はviewport内だったため、CSSを変えず、検証用PIDに厳密一致する`agent-desktop screenshot`へ証拠取得を変更した。実ウィンドウの5画像を確認し、全成果物・renderer例外0・通常終了の後だけPASSを出す。出力は毎回新規ディレクトリで、前回の画像を使わない。
- 最終結果は`outputs/venice-packaged-frontdoor/{acceptance.log,runtime-kSmnbx/result.json}`。PNGは英語明色1,211,557 bytes、導入1,398,660 bytes、承認既定1,403,651 bytes、日本語暗色1,258,997 bytes、再起動1,266,504 bytes。結果JSONとガイド矩形JSONも保持する。harnessは追跡済みソース、成果物とuserDataは既存ignore内。必要環境と実行コマンドを`venice-getting-started.md`に記した。実画面とOS権限が必要であり、npm test / headless CIに入るとは案内しない。
- branding / quick start / native access / access UI / public docsの5ファイルは**63 passed / 0 failed / 0 skipped**。構文と既存privacy gateも成功。製品コード・依存・既存テストは変更0なので、前段の全体10,827 passed / 0 failed / 222 skipped・CJS157とtypecheck / buildを再利用し、新たな全体実行とは数えない。
- 最終package PID77385 / 77570は通常終了、専用53407 / 53417は閉鎖。通常版PID14820・8765（2.1.57）と既存開発版8766（2.1.55）はbridge15 / paired=trueを維持した。通常版停止・OS通知設定変更・個人Chrome操作・実Venice送信・push / PR操作は0。

### 不明なこと

- フォルダー選択後に発行したrunを、今回のパッケージ画面から個別revokeして実所有processを止める経路は未確認。既存21テストの実Node検査と、合成backendによるrenderer検査を、この受け入れの代用にしない。
- Developer ID署名／notarization、別Macの空checkoutからの導入、Windows / Linux実機は未実施。通常の製品packageで(dev)を出す設定へ変えたわけではない。

### 次に確認したいこと

- native選択の実操作を確認できる状態で、専用合成rootへのA / B承認→Aだけrevoke→A終了／B生存→新規A拒否→通常終了でB終了を再開する。今回と同じ失敗操作を繰り返さず、人によるfolder選択または配送確認付きのnative操作を再開条件にする。
- 実パッケージでは既存の「Chat On Steroids 2.1.57が公開されました」という更新bannerも残っている。Venice版の更新案内とは別で、今回は既存更新処理を変更していない。通常版installerでVenice版を置き換えない注意をはじめ方へ追加し、更新案内のprovider分離を次の改善対象として記録した。


## 2026-12-01 — Venice版を通常版CoSの更新経路から分離（UPDATE-POLICY-20261201-1）

### 分かったこと

- `d7903abd`で実装した。単に配布先を別GitHub URLへ変えるのではなく、確認済みのVenice配布チャンネルが無い現状に合わせ、ソースからの手動更新へ限定した。mainが選ぶproviderを`shared/application-updates.ts`で判定し、provider未指定／ChatGPTの既存callerは従来どおりCoSのrelease更新を使う。
- Veniceでは起動時・Settingsからの確認をno-opにし、CoSのcacheやhandoff記録を読み崩さない。配布URL・install・Update allは拒否し、過去に検証済みだったCoS artifactもquit時に適用しない。待機中の旧release応答がproviderを失った場合もstagingへ進まない。旧更新後にだけ使うChatGPT connector復旧も、intentを消費する前に休止する。共通plugin管理・資格情報・ツール・承認・履歴・通知の条件は変えていない。
- rendererは旧ChatGPT用Update all／接続チェックカードを隠し、共通のActivityログ・診断は残す。日英の手動更新説明を既存i18n経路に登録した。新規2キー・ja/enだけの追加で、他カタログは既存fallbackを維持する。古い拡張だけはこのcheckoutのVenice拡張をreloadする案内を続け、より新しい拡張のdowngradeや、ChatGPT presenceの不在をVenice接続失敗とする案内は出さない。
- 新規backend11件・renderer7件を追加。release fetch／timer／cache削除／handoff消費なし、3 OSのsource-only判断、URL拒否、Update allのconnection・refresh・quit未実行、旧artifactの適用拒否、待機応答の失効、旧providerの正の対照、古いsnapshotのrelease操作非表示、拡張reload保持、日英の直接カタログ登録を検査した。既存テストは変更しない。手動package harnessは追加assertと画像2枚を増やし、従来5枚＋新規2枚＝7枚を厳密に要求する。
- 最終全体は **10,845 passed / 0 failed / 222 skipped、552 passed / 20 skippedファイル（572）**。通常入口のCJSは **157 passed / 0 failed / 0 skipped**。前回10,827＋18＝10,845。case名／statusの全ファイル照合で、追加2ファイル以外の変更0、削除0・新規skip0。関連336件、typecheck、build、既存実Electron workspaceとprivacy gateも成功した。
- 初回全体も10,845成功だったが、その後の実packageで新しい段落が既存footの11pxになっていることを検出した。14px以上を要求するharnessを通すため、新段落のselectorだけを既存token・14pxへ直した。判定を下げず、package再生成・全体再実行で最終候補を確認した。`package-ui-first.log`と`full-first.json` / `full-first.log`を経緯として残す。
- 最終macOS arm64 packageはad-hoc sealとMCP／Sharp／PTY／tree-sitter／Desktop実ロードが成功。実main / preload / rendererでdownload / install / Update allの3 IPCが同じsource-only理由で拒否され、refresh後もcheckedAtはnullだった。新規profileだけをpairし、native承認の既定OFF／Deny・日英ガイド・Esc focus・拡張導入・設定／sessionの再起動保持も成功。Activityの日英案内は実14px・横overflowなしで、両実画像を目視した。実画面7枚・JSONの実在／非0、renderer例外0、起動ごとの通常shutdown完了とexit 0の後だけPASSを出した。
- 最終packageの証拠は`outputs/venice-packaged-frontdoor/runtime-Uo9Vah/`。全体・収支・型・build・通常Electron・package生成と実画面入口のログは`outputs/venice-update-policy-20261201/`。生成物やnative profileはGit除外のまま、harnessの正は`test/venice-frontdoor.packaged.cjs`。新しい更新手順は`docs/venice-updates.md`に記し、起動時は同じuserDataとポートを使う。
- 利用者から実行中タスクが無いことと開発版だけの再起動許可を受け、対象がcom.github.Electron / PID83597の1件であると確認して通常終了した。shutdown完了後、同じcheckout／userDataの旧electron-vite serverだけを終了し、`CLF_BRIDGE_PORTS=8766 npm run dev -- -- --user-data-dir=/Users/atsu/chat-on-venice/outputs/venice-read-live/runtime`をNode22.23.5で再開した。新PID15524、session 12件の欠落0、renderer準備完了、bridge15 / paired=trueを確認。新起動以降に旧CoS release通知は無く、liveのWorkspace画面でも旧bannerが無いことを目視した。開発版は起動したままにする。
- その間に通常版の終了を検出し一度起動し直したが、利用者から自分で通常版を閉じたと確認を受けた。開発版再起動による障害とは扱わず、以降は利用者の手動終了を自動復旧しない。最後の8765は2.1.57 / bridge15 / paired=true。通常版のインストール済みファイルや設定は編集していない。実Venice追加送信・push / PR操作は0。

### 不明なこと

- live開発版のActivityへのAXPressは、フォーカス確認後も画面遷移を確認できなかったため繰り返さない。実Activity表示とその操作は専用の実パッケージで確認済み。以前のnative folder pickerを含め、自動操作の配送結果と製品のUI不具合を混同しない。
- Windows / Linux実機、Developer ID署名／notarization、新しいMacの空checkoutからの導入は未確認。CoSの更新を受けなくしたことで、これらの受け入れが済んだとは扱わない。

### 次に確認したいこと

- 保留中の、実folder選択→A / B承認→Aだけrevoke／実process終了→B生存→quitでB終了の受け入れを、native操作の配送が確認できる状態で再開する。今回、debug grantや合成backendでその保留を完了にしていない。
- 実Veniceの追加送信・公開配布・GitHub説明への反映は別承認。通常版CoSの公開リポジトリ／既存PR用ブランチは触らず、pushなしを継続する。


## 2026-12-01 — Chat On Veniceのソース公開と自動配布の分離（SOURCE-PUBLICATION-20261201-1）

### 分かったこと

- 公開先は利用者本人の`atsu6/chat-on-venice`に限定して承認を受けた。GitHubの実値は`isFork: false`、`parent: null`で、既に独立リポジトリだった。削除・作り直し・履歴再構成は行わず、READMEではChat On Veniceを独立プロジェクトとして紹介し、元のLICENSEと貢献者のクレジットを残す。
- Aboutは`package.json`のdescriptionと同じ英語文を掲載し、APIのreadbackで一致を確認した。WebsiteとTopicsは未変更。`docs/github-description.md`は文案のままという古い状態表示を実際の掲載状況へ更新し、対応テストの期待値も掲載済みの状態へ変更した。リンク・製品identity・データ送信／権限説明の検査は維持する。
- 公開前の確認で、既存Canaryがmainへのpushからパッケージとprereleaseを自動公開することを発見した。インストーラー配布なしという範囲を守るためpush前で止め、利用者の明示承認後に、このリポジトリのCanaryだけをGitHub側で`disabled_manually`にした。通常CIは`active`で、workflowファイル・push条件・workflow_dispatchは変更0。
- ソースの反映は既存mainが現在の開発HEADの祖先であることを確認し、開発ブランチとmainを同じHEADへ通常のfast-forwardで進める。Chat On Steroidsの公開リポジトリ、既存PRとそのブランチは対象外。新しいRelease・タグ・PRは作らない。
- 今回の変更はREADME・掲載記録と、その掲載状態を検査する期待値のみ。公開文書4テストは**4 passed / 0 failed / 0 skipped**、空白検査も成功した。製品コードは変更していないため、直前HEADの全体**10,845 passed / 0 failed / 222 skipped（552 passed / 20 skippedファイル）**、CJS**157 passed / 0 failed**とtypecheck / build・実packageの証拠を再利用する。今回の全体再実行とは数えない。

### 不明なこと

- Developer ID署名／notarization、別Macでの導入、Windows／Linux実機は引き続き未確認。ソースの公開をインストーラー配布や全OSの安定版受け入れと混同しない。

### 次に確認したいこと

- main反映後の実HEAD・README・Aboutと、Canary無効／CI有効を読み戻す。mainのpushで実際に起動したCIの結果は、ローカル検証とは分けて報告する。


## 2026-12-01 — 公開後CIの旧UI前提と1倍表示を修正（HOSTED-UI-20261201-1）

### 分かったこと

- `03c4263e`の公開後CI run `46635286169`は9ジョブ成功・4ジョブ失敗だった。型・privacy・Venice CJSと、Windows / macOS / Linuxの全単体テストは成功。画面側は`verify-composer-context.cjs`の削除済みmodel label参照、`verify-effort-slider.cjs`の廃止済みpicker操作、`verify-recovery-episode.cjs`の廃止済みplugin offer、`verify-settings-layout.cjs`のHealth光学整列が失敗した。
- 旧model / effort / plugin案内は以前に利用者承認で廃止済み。テストを通すためにUIを復活させず、通常UI runnerに4本すべてを残した。effortの旧drag / key / endpoint専用assertを、現行Venice rendererでの廃止DOM不在・3種類10組の記録モデル／effort同一性と正確なlabel・未対応effortの拒否・共有設定保存での既存default保持・探索0件へ置き換えた。チェックの意味の変更は`venice-model-ui-retirement.md`に明記した。偽のsliderをfixtureで作って旧操作を成功させる処置はしていない。
- recoveryの最新理由・時刻／回数・展開順・focus・警告色・狭幅／明暗・復旧後非表示の共通assertは維持した。混在していた廃止カードだけの配置assertは、不在・既存acknowledgement保持・旧answer / reset API無呼出しに置換した。backendのplugin・履歴・権限は変更0。`venice-browser-settings-retirement.md`にも境界を追記した。
- contextの比較相手は削除済みmodel pickerではなく、現在の隣のSendへ変更した。1000 / 640 / 560px × 添付有無の6条件、間隔4〜12px・中心／端の誤差1px未満・dialog可視・overflowなしを維持。退役DOM不在・Sendの右端余白も検査したところ、旧4列gridの空列を発見し、製品CSSを現行3要素の3列へ直した。実測は全6条件で間隔8px、中心／端の誤差0px。Vitestにもbase gridの3列assertを追加した。
- HealthはこのMacの通常2倍表示では修正前から成功し、1倍を指定するとCIと同じ上14.609375px・下16.984375pxで失敗した。`.big`の上paddingだけ12→13pxへ修正し、下15px・横14px・font / line heightと元の2px判定を維持した。修正後は1倍の差1.375px、2倍1.609375pxで、dark / light両方が成功。合計paddingは27→28px。閾値やpixel helperは変更しない。経緯・全数値・再実行方法は`venice-health-alignment.md`へ統合した。
- 全体を1回実行し**10,845 passed / 0 failed / 222 skipped、552 passed / 20 skippedファイル（572）**。通常CJSは**157 passed / 0 failed / 0 skipped**。前回の全体証拠との全ケース照合で、件数・skip状態は不変。差は前タスクで公開状態へ改名したpublic docsテスト1件だけで、削除・新規skipは0。今回、Vitestは既存layoutケースへassertを追加しただけ。
- 隣接4ファイル78件、typecheck、build、修正4 UI入口、既存composer-ui / context-dialog / venice-workspaceも成功。全体テストとnative操作を競合させず、UIは全体終了後に順番に実行した。Healthの1倍・2倍、実composer、Veniceの履歴画面のPNGを確認した。モデルfixtureの許可一覧API不足によるエラー表示も目視で見つけ、0件の正しいAPI応答と、エラーではない空状態のassertを追加した。
- 新harnessの初回はevalのawait構文、次は現行一覧に存在しない旧`.sess-detail`表示の前提で失敗した。生ログで記録モデルのadmission自体は正しいことを確認し、通知を現在のsessionIds契約、照合を残存model moduleの実状態／labelへ直した。タイムアウト5秒やassertの緩和では直していない。失敗ログも`outputs/venice-ci-repair-20261201/`に保持する。

### 不明なこと

- ローカル検証だけではGitHub runnerでの修正成功は確定しない。自分のリポジトリのmainへ通常fast-forwardで反映し、同じ標準CIの完了結果を確認する。Windows / Linuxの利用者実機受け入れとは別の証拠である。

### 次に確認したいこと

- 新HEADのCIが完了するまで追い、失敗があればそのjobの生ログから直す。workflow・push条件・skip / retry・timeout設定は変えず、Canary無効と通常CI有効を維持する。Chat On Steroidsの公開リポジトリ／既存PR、通常版アプリ、実Venice送信は対象外。
