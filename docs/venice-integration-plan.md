# Venice と Electron の接続計画

初回調査日: 2026-11-24。対象: `/Users/atsu/chat-on-venice`、調査時HEAD `ffa8acac`。
同日にA案を採用し、`6cc6823c` を基点にwire型・契約コメントと合成モデルテストを追加した。
現在は `/venice/tools` → host-admitted kernel → `core/read` の縦接続を実装し、Consoleで実測済み。
readの承認UIを実装し、パネルからのgrant要求・ネイティブフォルダ選択・許可・停止まで実測済み（§11）。
同日の先行E2Eでもモデル経由のreadが1回成功した
（`docs/venice-findings.md` の「モデル経由のcore/read E2E」参照）。
以下のパスはこのリポジトリを基準とし、既存ソースの行番号は初回調査時点のもの。

**採用案はA: ブラウザループを残し、ローカルツールだけElectronへRPCする。**
完成したブラウザ操作を保ち、既存のツール実装と権限・記録の境界を再利用する。
現在のbridgeはgrant付き `core/read` と `core/find`（§14）、独立したwrite同意を要する `core/apply_patch`（§12）、
独立したshell同意を要する `core/exec_command`（§13）と `core/write_stdin`（§15）を受ける。Desktopはread-onlyの`desktop/observe`だけを受ける（§20）。クリック・文字入力は公開しない。
`AGENTS.md` の「Electron 統合（A案）の範囲」が変更可能なファイルを定める。
初回のread接続は§10–11、apply_patch接続は§12、exec接続は§13、find接続は§14、stdin / poll接続は§15。
現在地と以降のロードマップは `venice-progress.md` を参照する。
パネルで開始したrunの履歴表示・記録は§16を参照する。

## 1. agent map の要約（8行）

1. Electronがローカルの作業場所・履歴・権限を所有し、モデル実行と会話UIはブラウザ側にある。
2. Core・Desktop・Pluginsは別のMCP surfaceで、拡張用bridgeはさらに別の通信路である。
3. 拡張は会話の観測とブラウザ操作を担当し、ローカルツールの実行結果はmain processが確定する。
4. ツールはregistrar → kernel → 実装を通り、実行時の権限・呼び出し元・workspaceを検証する。
5. ローカルsessionは永続的な作業IDであり、交換可能なproviderのconversation IDと区別する。
6. ファイルの承認root・端末プロセスの所有者・desktopのframe/refは各所有者で検証する。
7. 入力outbox・ブラウザcommand・ACK・記録は、それぞれの所有者と永続化順序を保って扱う。
8. Goal/Loop・worker・Compact & Resumeも既存の状態所有者を持ち、不明な宛先や曖昧な送信を再実行で埋めない。

資料は `docs/chat-on-steroids-agent-map.md`（保存版2.1.35）。現行規則は `AGENTS.md` §§1–22、
wireの事実は現行ソースを優先した。現行はapp 2.1.54 / bridge protocol 15
（`src/main/version.ts:15` と同ファイルの `BRIDGE_PROTOCOL`、`extension/background.js:59`）。
保存版のLinux Desktop非対応という記述は現行のopt-in Linux実装とは異なる。本書のnative調査はmacOSを対象にする。

## 2. 拡張とアプリの既存通信

### 2.1. 待ち受けポートとプロトコル

| 経路 | 現行実装・用途 |
| --- | --- |
| Browser bridge | `src/main/bridge.ts:3218` の `handle(req, res)`、`:6790` の `startBridge`、`:6841` の `prepareBridgeListener`。`127.0.0.1`限定のHTTP/JSON。Autoは8765–8769、次に18765–18769、38765–38769を順に試す。8765・8766・8767は機能別ポートではなく候補。設定の固定指定、`CLF_BRIDGE_PORTS`によるoverrideもある。 |
| DiscoveryとHTTP client | `src/shared/browser-bridge.ts` と `src/main/bridge-ports.ts` が候補を定義。`extension/background.js:32` に同じ探索リスト、`:1234` の `call(path, init = {}, retried = false)` が認証付きHTTPを送る。 |
| Wake socket | `src/main/browser-wake.ts:20` の `attachBrowserWake(...)`。bridgeと同じポートの `ws://127.0.0.1:<port>/wake`。`wake` / `browser-control` / `activity[:conversationId]` とheartbeat用 `ping` / `pong`。通知のみで、command本体・ツール実行・結果配信はHTTPのclaim/receiptが所有する。 |
| MCP | `src/main/mcp/server.ts:268` の `startMcpServer(...)`。別のloopback HTTP listener。通常OS割当ポート、保持済みポートの再利用指定も可能。`/mcp/{core,desktop,plugins}/<surface別secret>` でMCPを受ける。bridge tokenとは別の認証で、ブラウザ拡張用RPCではない。 |
| Local control API | `src/main/control-api.ts:154`付近。別のOS割当loopbackポート。opt-in、起動ごとのtoken。既存状態の参照と限定されたsend/cancel/stop用であり、汎用ファイル・shell実行の入口ではない。 |

**従来のVenice専用ブリッジは作業タブDOM用。現在のlocalTool分岐は§10の経路でElectronへ接続する。**

```text
Venice MAIN: venice-agent.js / runTask → executeTool → callVeniceBridge
  → window.postMessage(__cosVeniceBridge)
Venice ISOLATED: venice-bridge.js
  → chrome.runtime.sendMessage({type: 'cos-venice-bridge', id, op, args})
background.js: handleVeniceBridge(message, sender)
  → 作業タブへChrome APIでDOM操作
  ← {ok:true, result} または {ok:false, error}
```

`extension/background.js:5766`付近で送信元extension ID、top frame、Venice origin、
現在の脳タブURLを検証する。DOM用opは `ensureTab` / `eval` / `activate` / `close`。
local tool用に `localIdentity` / `setLocalRun` / `localTool` を追加した（§10）。
`venice-agent.js` のMAIN側はChrome APIもbridge tokenも持たない。

### 2.2. 認証・ペアリング

- `GET /hello` は未認証の識別用。`{app, version, bridge, compatible, paired, disconnected}` を返す。
- `POST /pair` は対応protocolを要求し、確認コードなしでloopback上の呼び出し元へtokenを発行する。
  `reuse:true` は現世代のtokenを再利用し、明示reconnectはtokenを更新できる。
  `randomBytes(32)` のbase64urlで、appは `secrets.ts` の暗号化保存、拡張は
  `chrome.storage.local` に `{port, token, disconnected}` を保存する。
- それ以外のHTTPは `Authorization: Bearer ...` と `x-extension-protocol: 15`。定時間比較、protocol一致、Origin検証を通る。
  `chrome-extension://` / `moz-extension://`、またはOriginなしを許可する。
  一般web origin・`Origin: null` は拒否する。extension IDの固定allowlistや本人確認コードではない。
- protocol不一致は426、認証拒否は401、過大bodyは413、rate limitは429。
  通常body上限2 MiB、rate limitは共有窓で60秒あたり900リクエスト。route固有の小さい上限もある。
- Disconnectは永続的な失効状態を持ち、自動再pairで解除しない。
  `/wake` は接続後5秒以内の最初のテキストframeをtokenとして認証する。URLにtokenは入れない。
- このpairingは**同一ユーザーのローカルプログラムもtokenを取得できる設計**である。
  ローカルツールの実行同意を意味しない。ファイル・shellを追加するなら、別途app側の明示的なrun許可が必要。

根拠: `bridge.ts:1748–1764, 1895–1901, 3218–3357`、
`background.js:454–455, 1139–1153, 1234–1286, 1341–1376`、`browser-wake.ts:109–169`。

### 2.3. 拡張から来るメッセージと応答

HTTPの成功bodyはrouteごとに異なり、一律の `{ok,result}` ではない。
`background.js::call` が受け手側で `{ok: response.ok, status, data}` に包む。
HTTPエラーは通常 `{error: '<code>', ...}`。下表は `bridge.ts::handle` のroute群。

content→backgroundの既存runtime messageは `background.js:4577` の `HANDLERS` が受ける。
例えば `events` → journal → `/events`、`correlate` → `/correlations`、
`desktop_input` → `/input/*`、`redeem/command_step/ack` → `/commands/*`。
`desktop_input` はapp composerの入力配送であり、native mouse/key実行ではない。
Veniceの `cos-venice-bridge` はこの表とは別の専用分岐である。

| 種類 / route | 拡張から送るもの → アプリが返すもの |
| --- | --- |
| `GET /hello`, `POST /pair` | 識別・protocol / reuse・reconnect → 上記識別情報 / `{token}`。 |
| `/status`（通常POST、GETも受理） | open/stalled conversation一覧、ブラウザ状態 → `{ok, conversations, inputs, stopTurns, commandIds, revivals, repairs, ...}`。command件数と一覧は実行許可そのものではない。 |
| `POST /events` | `{conversationId, events, agent?, agentCommandId?, ...}`。turn開始/終了、user/assistant本文、page tool、tool evidence、model選択、native画像、trace等 → 通常 `{sessionId, stored}`。補助観測のみなら `{ok:true, stored:0}`。 |
| `POST /correlations` | `{conversationId, calls, ...}` の正確なrequest証拠 → `{ok, conversationId, sessionId, requestIds, confirmed, conflicts, complete}`。ChatGPTのrequest-idと会話のjoinで、Veniceにはそのまま使えない。 |
| `/input/*`（POST） | `claim/bind/ack/fail/answer/progress/attachment/opening-unavailable`。入力UUID・ownerと必要な会話/文書情報、結果・添付chunk要求 → claimされた入力/添付データまたはroute固有の受付結果。outboxが権限と遷移を検証する。 |
| `/commands/*`（POST） | `redeem/step/ack/revivals/pending`。command ID、owner、document等のlease、実行step・receipt → 対応command/stepの許可や受付結果。command種別はworker/resume/revive/stop。 |
| `POST /browser-control` | `poll` / `claim` / `check` / `result` とbrowser ID、command ID、epoch等 → pending情報とpolicy / `{command}` / `{allowed}` / `{ok}`。これは**app→拡張のブラウザ操作RPC**を拡張が受領・報告する経路であり、逆向きのOSツールRPCではない。 |
| `/activity`, `POST /activity/detail` | conversation宛ての状態取得、明示的な1呼び出し詳細要求 → appが持つ作業状態・tool詳細。 |
| `POST /repairs/claim`, `/reveal/failed`, `/closed`, `/conversation-deleted`, `/page-note` | 正確な対象・repair token・失敗/閉鎖/ページ注記 → claim可否や受付結果。閉鎖観測と会話削除は別。 |
| `POST /models`, `/chatgpt-projects`, `/project-create`, `/plugin-refresh`, `/browser/preferences`, `/browser/web-chat-title` | アカウントcatalog、project作成、connector更新、設定、titleの観測・receipt → route固有の受付/次の状態。 |
| `POST /usage`, `/core-plugin`, `/image-export`, `/diagnostics`, `/extension/update` | 使用状況、connector存在、画像export、診断、更新準備 → 受付結果、または更新の `{ready, hold?, ...}`。 |
| `/compact`, `/goal/draft`, `/goal/ack`, `/goal/objective`, `/goal/open`（POST）、`/settings`（GET/POST） | compaction、Goal/Loop、限定設定の操作 → 各所有者の状態/受付結果。任意config変更APIではない。 |
| `POST /browser/presence`, `/cos-browser/sign-in`（GET/POST） | 外部browserの存在/ログイン観測、明示的なCoS browserログイン移送 → `{ok}`、transfer offer/受付。Veniceの認証を移送する経路ではない。 |

## 3. ファイル・shell・grepを実行する関数

### 3.1. 呼び出しの共通入口

```text
mcp/server.ts::startMcpServer → tools.ts::buildServer(ctx, surface, ...)
  → kernel.ts::createRegistrar(server, ctx, surface, ...)
  → tools-core.ts::registerCoreTools(reg) の匿名handler
  → kernel.ts::dispatch(...) → 実行時検証 → 下表の実装
```

`tools-core.ts` に汎用export `executeTool(name,args)` はない。
`SurfaceRegistrar.invokeNested(name: string, args: unknown, parent: CallContext): Promise<ToolResult>`
（`kernel.ts:1566,1596`）はcode-modeの既存child呼び出し用。
`tools.ts::buildServer` がlive configでregistrarを再構築してこれを使う。
新しい外部RPCへそのまま公開すると、親の呼び出し元証明やtop-levelの記録・結果配信条件が欠ける。

### 3.2. モデル向けhandlerと実行実体

`ToolResult = {content: (text | image)[], structuredContent?: Record<string,unknown>, isError?: boolean}`
（`kernel.ts:262–266`）。引数の細部は各 `toolDeclaration` / Zod schemaが正。
下表の型名は元ファイルの型を参照する。省略記号で新しい呼び出し規約を作らない。

| 操作 | 関数名・シグネチャ | 直接の呼び出し元 / 実体 |
| --- | --- | --- |
| 登録 | `registerCoreTools(reg: SurfaceRegistrar): void` (`tools-core.ts:265`) | `tools.ts::buildServer` とcode-mode child用registrar構築。 |
| 読む | 登録名 `read`、匿名 `async ({paths, start_line, end_line, max_bytes}) => Promise<ToolResult>` (`tools-core.ts:327`) | registrar → `readOne`。pathsの展開、capability、総量制限、部分失敗の扱いを所有。 |
| 1対象を読む | `readOne(requested: string, options: ReadOneOptions): Promise<{text:string; bytes:number; image?:{data:string; mimeType:string}}>` (`tools-core.ts:2413`) | `read` handler → `resolveIn` → `read-backend.ts::statInfo/listDirectoryLevel/readTextFile` または画像経路。private関数。 |
| テキスト読取 | `readTextFile(realPath: string, opts: {startLine?:number; endLine?:number; maxBytes?:number; fs?:ProjectFs} = {}): Promise<ReadTextResult>` (`codex/read-backend.ts:236`) | `readOne`、`project-files.ts:496,542`。`ProjectFs.readFileStream`で範囲付き・上限付き読取。 |
| 書く/作る | 登録名 `apply_patch`、匿名 `async ({patch}) => Promise<ToolResult>` (`tools-core.ts:729`) | registrar → `runParsedPatch`。create/edit/move/deleteを別々に判定。 |
| patch検証と記録 | `runParsedPatch(args: {patch:string; hunks:Hunk[]; workdir:string\|null; environmentId:string\|null}, roots: readonly Root[], base: {real:string; virtual:string}, caps?:Capabilities): Promise<ParsedPatchRun>` (`tools-core.ts:1903`) | `apply_patch` handler、`exec_command`の明示apply_patch intercept。path解決・検証・checkpoint・失敗時rollback・変更記録 → `executeApplyPatch`。 |
| patch実行 | `executeApplyPatch(options: {patch:string; cwd:string; updateFileMode?:ApplyPatchFileUpdateMode; resolvePath?:PatchPathResolver; fs?:ProjectFs}): Promise<ApplyPatchExecution>` (`codex/apply-patch/index.ts:479`) | `runParsedPatch` → `applyPatchWithMode(patch, updateFileMode, cwd, stdout, stderr, resolvePath, fs)` (`:185`) → `ProjectFs.writeFile/remove/createDirectory`。 |
| shell | 登録名 `exec_command`、匿名 `async (input) => Promise<ToolResult>` (`tools-core.ts:807`付近) | `cmd`または`cmds`の片方、`workdir`, `tty`, `yield_time_ms`, `max_output_tokens`, `shell`, `login`。cwd、command policy、shell/rg正規化、プロセス所有者 → manager。 |
| プロセス開始 | `UnifiedExecProcessManager.execCommand(request: ExecCommandRequest): Promise<ExecCommandToolOutput>` (`codex/unified-exec.ts:816`) | `tools-core.ts:997` の `unifiedExecManager.execCommand` → `UnifiedExecProcess.spawn(params: SpawnParams): Promise<UnifiedExecProcess>` (`:335`) → PTYまたはchild process。singletonは `codex/manager.ts`。 |
| stdin/続きの取得 | 登録名 `write_stdin`、匿名 `async (input) => Promise<ToolResult>` → `UnifiedExecProcessManager.writeStdin(request: WriteStdinRequest): Promise<ExecCommandToolOutput>` (`tools-core.ts:1168`, `unified-exec.ts:934`) | `session_id`, `chars`, `yield_time_ms`, `max_output_tokens`。handlerで所有者/現在workspaceを検証してから送る。数字のprocess IDだけでは権限にならない。 |
| 検索 | 登録名 `find`、匿名 `async ({query,path,mode,include,exclude,case_sensitive,regex,max_results}) => Promise<ToolResult>` (`tools-core.ts:607`付近) | commandが無効でsearchが有効な場合に公開。`mode:'content'`がgrep相当。folder → `search`、file → `searchOneFile`。 |
| folder検索 | `search(req: SearchRequest): Promise<SearchOutcome>` (`search.ts:357`) | `find` handler (`tools-core.ts:691`)。ローカルcontent検索はbundled ripgrep優先、利用可能な条件でbounded JS walkへ。regexにはrgが必要。 |
| file検索 | `searchOneFile(realPath:string, virtualPath:string, req: Pick<SearchRequest,'query'\|'mode'\|'include'\|'caseSensitive'\|'regex'\|'maxResults'\|'deadline'\|'server'>): Promise<SearchOutcome>` (`search.ts:491`) | `find` handler (`tools-core.ts:625`)。サイズ上限とinclude判定後に検索。 |
| ローカルFS最下層 | `readFile(path:string, maxBytes:number = MAX_READ_FILE_BYTES): Promise<Buffer>`、`readFileStream(path:string): AsyncGenerator<Buffer,void,undefined>`、`writeFile(path:string, contents:Buffer\|string): Promise<void>` (`codex/filesystem.ts:179,215,252`) | `remote/project-fs.ts::localFs` → read-backend / patch runtime。権限検証済みの上位から使うprimitiveで、外部RPCへ直接公開しない。 |

補足:

- commandが有効な通常構成では独立した `grep` toolはなく、`exec_command`でbundled `rg`を使う。
  `ripgrep.ts::locateRipgrep` と `tools-core.ts` のnormalizer/binderを再利用する。
- `fsops.ts` の `replaceTextFile(realPath, content)` / `appendTextFile(realPath, content)` /
  `editTextFile(realPath, edits)` / `editTextFiles(files)` は存在するが、現行Coreの書込handlerはそれらを呼んでいない。
  `exec.ts` の `runPowerShell(script,cwd,timeoutMs)` / `runCommand(command,args,cwd,timeoutMs,env?)` も
  現行 `exec_command` の起動経路ではない。古いhelper名を新しいgatewayの入口にしない。
- `exec_command` の `max_output_tokens` はschema上受理するが、このhandlerは固定上限を使う。
  RPCで実効値の意味を変更しない。textとstructuredContent、実exit code、benign exit、process/session情報を保つ。
- file sandboxはファイルツールの制限。**shellはログインユーザー権限の任意コードで、承認root内にOS隔離されない。**
  shell権限を単なる「承認フォルダ内の操作」と説明して許可を取ってはいけない。

## 4. native Desktopの入口

macOSの公開toolは `mcp/tools-desktop.ts::registerDesktopTools(reg)` →
`guardDesktopTools(reg)` → `tools-desktop-macos.ts::registerMacOSDesktopTools(reg)`。
`observe`（`:185`付近）と `computer`（`:388`付近）が入口で、screen/control/clipboardを個別に検証する。
`mcp/desktop-caller.ts::desktopCallerRefusal` は既定で既知のsession/conversationを要求する。
Veniceのために `desktopUnattributed` を有効にして回避しない。

```text
observe / computer
  → computer/index.ts::screenshot / getWindowState / act / actAndCapture
  → exclusiveな取得/操作 → runHelper → sendHelperRequest
  → packaged macOS: sendMacOSAddonRequest → Electron Worker
  → addon.initialize(library) / addon.handle(JSON.stringify(request))
  → native/macos-desktop-addon/addon.cc::Initialize / Handle
  → Swift dylib: cos_desktop_handle_json → response(for:) → handle(_:)
```

`MACOS_ADDON_WORKER_SOURCE` は `computer/index.ts:592` に埋め込まれている。
別のworkerファイルではない。開発用などの別経路は、同じSwift実装をstandalone helperとして使い、
stdin/stdoutの1行JSONで通信する。native helperに8765付近のTCP listenerはない。

| 目的 | JS入口 | nativeの入口・実行関数 |
| --- | --- | --- |
| screenshot | `screenshot(opts:{window?:number;full?:boolean;maxWidth?:number;crop?:Rect}): Promise<Screenshot>` (`computer/index.ts:1221`)。`observe`やcapture付き操作から呼ぶ。 | Swift `handle(_ request:JSONObject) throws -> JSONObject` (`main.swift:1587`) の `op:'capture'` / `'snapshot'` → `capture(_ request:JSONObject, forcedWindow:CGWindowID? = nil) throws -> JSONObject` (`:1493`)。ScreenCaptureKit。 |
| click | `act(actions:Action[], opts:{frameId?:number;window?:number;ownerWindow?:number;app?:string;ownerApp?:string} = {}): Promise<ActionResult>` (`computer/index.ts:1428`)。結果capture/verify付きなら `actAndCapture` (`:1444`)。 | `op:'act'`, action `'click'/'double_click'` → `click(_ point:CGPoint, button:CGMouseButton, count:Int, targetWindow:CGWindowID? = nil) throws` (`main.swift:815`)。ref操作は `actUI` / AX経路。 |
| key/text | 同じ `act` / `actAndCapture` に `{type:'keypress',keys:string[]}` / `{type:'type',text:string}`。 | `op:'act'` → `pressKeys(_ names:[String], targetWindow:CGWindowID? = nil) throws` (`:1022`) / `typeText(_ text:String, targetWindow:CGWindowID? = nil) throws` (`:1081`)。CGEvent、対象focusを再検証。 |

C ABIは `main.swift:1779–1795` の `cos_desktop_handle_json` / `cos_desktop_free_json`。
N-API exportは `addon.cc:85–91` の `initialize` / `handle`。
nativeの成功は `{ok:true,...}`、失敗は `{ok:false,error_code,message,...}`。
部分実行したbatchはcompleted/failed index等の証拠を上位で保持する。
frame ID・AX ref・window geometry・helper generationの検証と、パッケージアプリ自身の
Screen Recording / Accessibility権限を保つ。新しいnativeコードは不要という設計見込みである。

## 5. A/B共通で必要な接続契約

以下は**ローカルツールを使うrunの提案**。現行route・型・実装と混同しない。
runTaskのブラウザ専用の直接利用は従来どおり。現在のパネルは今回の指定により、全実行でread grantを先に要求する（§11）。

1. **runの許可はappが所有する。** 既存Electron UIで、local session / project、Veniceの脳タブ、許可tool、
   データをVeniceへ渡す範囲をユーザーが確認する。MAINから来た `postMessage` は同じwebページも作れるため、
   origin検査とpairingだけでOS権限を与えない。bridge tokenはMAIN・モデル本文へ渡さない。
   runIdはMAINに保持する照会キーであり、単独では権限にならない。
   backgroundがChrome由来のtab/document IDを付け、appは許可時のbinding/epochと照合する。
2. **専用gatewayから既存handlerへ入る。** 例えば `/venice/tools` と専用wire型を追加する。
   clientはrun ID / call ID / surface / tool / argsを送り、app内の許可記録からcaller・session・cwdを決める。
   clientの自己申告session IDやモデル出力から `CallContext` を作らない。
3. **kernelの共有検証を正規に再利用する。** `createRegistrar` にhost-admitted top-level呼び出し口を設ける案とし、
   `call-context` / recorderのoriginにapp許可済みVenice runを区別して導入する。
   `invokeNested`へ偽のparentを渡すだけの接続はしない。schema、live capability、read-only、Block/Trust、workspace、
   shell policy、秘密のshield、記録・publicationを通す。ChatGPTの既存request証明方式はそのまま維持する。
4. **provider IDを偽造しない。** 現行 `bridge.ts:2401` のconversation parserはChatGPT向け。
   Veniceのchat ID形式は本調査で未確認。app発行のlocal session/runとprovider名、観測したopaqueなchat keyを分ける。
   `shared/session.ts` / store / recorderで既存ChatGPT sessionの既定値・復元契約を保ち、Veniceを記録する。
   Venice側の一意bindingが証明できないときは、runを開始しない。
5. **副作用を重複させない。** gatewayはcall IDを一度だけ受理し、同じ内容の再取得には同じ記録結果を返す。
   実行受付を副作用前に永続化し、完了結果は既存のcanonical tool記録を参照する。app再起動後に受付だけ残ったcallは
   成否不明として停止し、command/clickを自動再実行しない。別sessionからの結果・stdin取得は拒否する。
6. **返す形式と停止条件を保つ。** appはcall ID / state（pending/completed/unknown）と元の `ToolResult` を返す。
   HTTP受付成功と `isError:false` を区別する。長いshellは既存 `exec_command` のyield/sessionと `write_stdin` を使う。
   HTTPが先に期限に達したら同じcallを照会し、新規実行しない。現行MAIN bridgeの45秒deadlineを無限待ちにしない。
   Stop・脳タブ再読込/別chat遷移・disconnect・app終了はrunを失効させ、次のtool/turnを開始しない。
   実行済み副作用は戻さない。2026-11-24の第4段階の指定により、Veniceのshellはそのrunの生存プロセスをkillする（§13）。
   通常のChatGPT向けStopや、他runのプロセスには適用しない。
7. **画像をtextへ偽装しない。** 現行 `sendViaUi(text)` と `buildTurn` はtext専用であり、MCP image blockは渡せない。
   画像はapp/ISOLATEDでサイズを制限し、明示許可後にVenice UIの添付として送るmedia adapterを別途設計する。
   image blockはapp/ISOLATEDで扱い、MAINへはtext/structured情報と添付受付の参照を返す。
   base64をpromptのJSONへ埋め込まない。添付selector・UI受付の証拠・利用モデルのvision対応は未確認。
   AXのtext観測とローカルの画像previewまでは分けて検証できるが、それを画像を見たモデルのdesktop操作完了とは扱わない。

Core/desktopでsurface境界を維持し、初回公開のallowlistは `core/read` のみ。
その後に `apply_patch`, `exec_command`, `write_stdin`, 構成に応じた `find`、macOSの `observe` / `computer` を
段階的に追加する。任意IPC、Plugins、agents、Goal/Loopを一括公開しない。
新namespaceの対応確認を行い、未対応appなら明示的に停止する。現行ChatGPT protocol 15の意味を変更しない。

### 5.1. wire型と受付の状態遷移

`src/shared/venice-integration.ts` は主要wire型の下記3つと、承認UI用の `VeniceGrantPending` / `VeniceGrantReply` をexportする。実行時のvalidator・定数・関数は持たない。

| 型 | フィールド |
| --- | --- |
| `VeniceToolCallRequest` | `runId: string`, `callId: string`, `surface: 'core' \| 'desktop'`, `tool: string`, `args: Record<string, unknown>` |
| `VeniceToolCallResponse` | `callId: string`, `state: 'pending' \| 'completed' \| 'unknown'`, `result?: unknown`, `error?: string` |
| `VeniceRunGrant` | `runId: string`, `sessionId: string`, `tabId: number`, `documentId: string`, `tools: string[]`, `roots: string[]`, `write?: boolean` |

grantはappが同意後に発行・保存する記録であり、clientから受け取って権限を作るデータではない。
`tools` は `core/read` のようなsurface付きの名前を保存する。`roots` はファイルツールの承認rootで、
shellの隔離境界ではない。requestは本人証明やgrantを含まず、送信元のtab/documentを実際の拡張contextから別途検証する。
TypeScriptの型はwire入力を検証しないため、将来のgatewayには実行時のschema・許可照合が必要になる。

受付はcall IDを最初のrun / surface / tool / argsに結び付ける。最初のawaitより前に予約し、
同時に届いた同じ要求は同じ受付を待つ。引数または所有者を変えた同じcall IDは、既存記録を変えずに拒否する。

```text
未受付 → メモリ上でcall IDを予約 → 受付を永続化 → pending → 最大1回の実行
                                                         → 結果を永続化 → completed
                                        再起動等で成否不明 → unknown（自動再実行なし）
```

- `pending` は受付の永続化後だけ返す。受付の保存失敗では実行しない。
- `completed` は結果が確定・永続化した状態。tool自体の失敗や、受付後・実行前のrun失効による実行拒否も含む。
  `result` は元toolのcontent / structuredContent / isErrorを保ち、受付成功とtool成功を混同しない。
- `unknown` は未受付の拒否または受付後の成否不明。`error` で理由を区別し、自動再試行の根拠にしない。
  合成テストでは `RUN_REVOKED`, `RUN_NOT_AUTHORIZED`, `CALL_ID_CONFLICT`,
  `ACCEPTANCE_NOT_DURABLE`, `RESULT_NOT_DURABLE` という理由を使う。実HTTP error mappingは次段階。
- 同じcall IDの再取得は、現在のpending/completed/unknown記録を返すだけで、新規実行しない。
  run失効は新規受付を拒否する。受付の永続化待ちの後にも失効を再確認し、実行前なら止める。
  失効前の結果を再取得する場合も、元の所有者を独立して認証する。失効したrunをclientの要求で復活させない。

`test/venice-integration.test.ts` はこの遷移の実行可能な仕様である。
メモリ上の疑似journal、遅延できる保存応答、実行回数spyで契約を検証する。
このモデル自体はappのgatewayや実ディスクを検証しない。後続の実装テストとConsole実測は§10を参照。

## 6. A案とB案の比較

### 6.1. 同じ完成範囲で比べる

範囲は、既存ブラウザ操作の維持、appでのrun許可と記録、file読書き、shellと継続stdin、grep相当、
macOS screenshot/click/key、モデルへ画像を渡すUI transport、失効・重複防止まで。
依存追加、新アプリ、ChatGPTのGoal/worker/compactionをVeniceで全面再現する作業は含めない。

| 比較 | A: ループは拡張、local toolをRPC | B: ループはsrc、拡張はadapter |
| --- | --- | --- |
| 状態の所有者 | `venice-agent.js::runTask` がstep/stopを所有。appはrun許可・local toolとその結果のみを所有。 | 新しい `src/main/venice-runner.ts` がstep/stopを所有。拡張はsend/応答観測/ブラウザ操作を依頼どおり行う。 |
| 経路 | 既存MAIN → ISOLATED → background → 新gateway → registrar/kernel → 既存tool。browser toolは現状維持。 | app runner → provider adapter → bridgeのoffer/claim/result → background → Venice UI。model actionをappが解析してlocal toolを呼び、browser toolだけ拡張へ返す。 |
| コード変更ファイル数の基準見積り | **19ファイル**（新規含む）。下記共通候補のみ。 | **25ファイル**（共通19 + 追加6）。 |
| テスト・文書を含む基準見積り | test 6 + docs 2を加え **27ファイル**。 | test 8 + docs 2を加え **35ファイル**。 |
| 実行実体の再利用率 | 下記10実行moduleの **10/10 = 100%を改変せず利用する設計**。 | 同じ **10/10 = 100%**。loopを移すだけでは既存toolの再利用率は上がらない。 |
| Veniceの既存3機能単位の維持率 | loop、UI sender/SSE、作業タブDOM実行の **3/3**。RPC分岐は追加する。 | sender/SSE、DOM実行の **2/3**。loopは移設し、panelをapp状態の表示に変える。 |
| 壊れやすさ | 比較的小さい。ただしMAIN再読込でloop状態は失われ、appの許可・結果との照合が必要。切断後は停止し、勝手に復元しない。 | 比較的大きい。UI transportのclaim/receipt、outbox、stop、session開始・promptとloop所有者を同時に変更する。appにloopがあっても曖昧な送信を自動再送できるわけではない。 |
| 使い方 | 現行パネルを残し、local toolを使うrunだけapp側の許可を追加する。browser-only taskは従来どおりappなしでも動く。 | appを起点にし、パネルは進捗/停止adapterにする。基本構成はbrowser-onlyでもappが必要になる契約変更を伴い、B採用時の明示承認が必要。app不要の利用も維持する場合は、旧loop互換モードの追加設計と所有者の排他が必要。 |
| 実装順 | 共通契約 → textのreadだけ縦接続 → patch → shell/stdin/rg → DesktopのAX/画像添付 → 回帰検証。 | 共通契約 → 合成providerでrunner → browser send/receipt adapter → outbox/session/panelの接続 → local tool → Desktop/media → 既存loopの撤去と回帰検証。 |

**数え方と確度:** 実装前の候補ファイルに基づく基準値で、実測diffやLOC再利用率ではない。
添付UI・provider sessionの詳細と型依存で増減する。テストは6/8の直接対象ファイルを見込み、
追加の既存回帰test修正は別に増え得る。画像添付を後回しにして最初のtext縦接続を作っても、上の完成範囲は変えない。
Bの数にはapp不要の旧loop互換モードを含めていない。現行のapp不要という利用条件を保つ場合は追加見積りが必要。
初回見積りの26/34から、今回追加した契約モデルtestの1ファイル分を両案に加えた。コード候補19/25は変わらない。

共通19ファイルの候補:

1. `extension/venice-agent.js`, `venice-bridge.js`, `background.js`, `venice-panel.js`（4）: local RPC・sender証明・stop/失効。
2. `extension/venice-media.js`（新規）、`extension/manifest.json`（2）: 画像添付adapterの登録。具体的なUI実装は要確認。
3. `src/main/bridge.ts`, `src/main/venice-tool-gateway.ts`（新規）、`src/shared/venice-integration.ts`（新規）（3）: route・run許可/receipt・wire schema。
4. `src/main/mcp/kernel.ts`, `src/main/mcp/call-context.ts`, `src/main/session/recorder.ts`, `src/main/session/store.ts`, `src/shared/session.ts`（5）: 正規callerと記録のprovider境界。
5. `src/main/ipc.ts`, `src/preload/index.ts`, `src/renderer/chat.ts`, `src/renderer/index.html`, `src/main/index.ts`（5）: 固定IPCのrun許可操作・UI・終了時の失効配線。

Bの追加6ファイル候補:

- `src/main/venice-runner.ts`、`src/main/venice-provider.ts`（新規2）: loopとbrowser往復の所有者。
- `src/main/session/input.ts`, `start-input.ts`, `prompt.ts`、`src/shared/input.ts`（4）: providerに応じた入力配送とprompt。
  `goal.ts` のChatGPT固有automationをそのままVenice loopへ転用しない。

共通の10実行module: `codex/read-backend.ts`, `codex/filesystem.ts`, `codex/apply-patch/`, `search.ts`,
`ripgrep.ts`, `codex/unified-exec.ts`, `codex/manager.ts`, `computer/index.ts`,
`native/macos-desktop-helper/main.swift`, `native/macos-desktop-addon/addon.cc`（先頭8つは `src/main/` 基準）。
permission/identity/recording層はこの「無改変再利用」の分母に含めていない。

直接対象testの見積りは、既存 `test/venice-agent.test.cjs`, `test/venice-bridge.test.cjs` と、
今回の `test/venice-integration.test.ts`、今後のgateway/session/mediaの3ファイル。Bはrunner/providerの2ファイルを追加する。
docs 2は本書と `docs/venice-findings.md`。

## 7. 採用A案の最初の3ステップ

1. **契約を固定する（今回）。** A案とAGENTS.mdの変更対象は承認済み。wire型・状態遷移・合成モデルtestと
   run同意の文言案を作る。最初の実接続はreadのみとし、Venice認証ヘッダやprivate endpointを調べ直さない。
2. **textのreadを1本つなぐ。** appで許可したsessionから、既存panel/loop → ISOLATED/background → gateway →
   live registrar/kernel → `read` → 元の `ToolResult` → 次の合成model turn、まで通す。
   未pair、許可なし、別tab/document/session、期限切れ、root外、read無効、再読込後の呼び出しを拒否する。
   browser-only taskがappなしでも継続して使えることも検証する。
3. **同じ入口でpatchとshell/stdin/rgへ広げる。** 一時的なテスト用workspaceで、書込後read、遅いcommandのyield/poll、
   別sessionのstdin拒否、途中の権限取消、受付後の通信断・同じcall ID再取得を検証する。
   その後、同じcaller経路でDesktopのAX観測・frame/ref付きclick/key・画像添付を実装し、実アプリで受け入れる。
   画像をモデルが実際に見られるまではDesktop全体を完了扱いにしない。

Bへ移る判断点は「脳タブ再読込をまたぐtask継続」や「appのoutboxをVenice操作の唯一の起点にする」が
実際に必要になった時。Aのgatewayとcaller契約はそのまま使い、loop所有者だけを後から移せる形にする。

## 8. 初回調査の証拠と残る確認

- 今回の証拠はソース読取。ポート値は設定/実装値で、稼働中listenerを実測したものではない。
- `pwd` と直近logは依頼どおり確認した。`ffa8acac`、`6d99720a`、`9ccfaecd`。
- 文書の参照先、主要関数の行番号、見積り集計、diffを確認した。実装test・build・native操作・実送信は未実施。
- `src/` の変更対象は現在AGENTS.mdのElectron統合節で承認済み。今回の契約作成に続く実接続はreadのみ。
  画像添付DOM、vision対応、Venice chatの一意bindingは未確認。
- private endpointの403原因、attestation/認証の要否、規約解釈、provider側の履歴保持、既知のContent-Type問題は
  未解明のまま引き継ぐ。ADRのprivate endpoint再送停止を維持し、今回の調査で送信再開は承認しない。

## 9. 契約定義段階の変更対象と承認UIの文言案

### 型・契約定義段階の4ファイル

| ファイル | 今回の内容 |
| --- | --- |
| `src/shared/venice-integration.ts`（新規） | 3つのwire型と受付・重複・失効の契約コメント。 |
| `test/venice-integration.test.ts`（新規） | 型の使用例と、テスト内だけの状態遷移モデル。疑似保存待ち中の重複、失効、保存失敗等。 |
| `docs/venice-integration-plan.md` | 採用状態、wire契約、対象ファイル、段階、文言案。 |
| `docs/venice-findings.md` | 分かったこと / 不明なこと / 次に確認したいこと、実際の検証結果。 |

次回のread接続で実装する候補は§6の19ファイルのうち、次の範囲である。今回の変更対象には含めない。

- 拡張: `extension/venice-agent.js`, `extension/venice-bridge.js`, `extension/background.js`（Venice分岐）, `extension/venice-panel.js`。
- 入口とwire: `src/main/bridge.ts`, `src/main/venice-tool-gateway.ts`（新規）, `src/shared/venice-integration.ts`。
- callerと記録: `src/main/mcp/kernel.ts`, `src/main/mcp/call-context.ts`, `src/main/session/recorder.ts`,
  `src/main/session/store.ts`, `src/shared/session.ts`。
- 許可と失効: `src/main/ipc.ts`, `src/preload/index.ts`, `src/renderer/chat.ts`, `src/renderer/index.html`, `src/main/index.ts`。
- 画像用の `extension/venice-media.js` とその `extension/manifest.json` 登録は後段階。
  patch/shell/grep/Desktopも後段階とし、read接続のために先行して有効化しない。

### 初回のread許可

**見出し:** 「Veniceによるファイルの読み取りを許可しますか？」

**本文:** 「このrunでは、選択したフォルダー内のファイル内容を読み取り、Veniceへ送信できます。」

**表示する対象:** ローカルsession / project、承認フォルダーの実際の一覧、対象Veniceタブ、許可tool「ファイルの読み取り（core/read）」。
モデルやwebページが申告した値で表示内容を上書きせず、appの許可対象を表示する。

**ボタン:** 「このrunだけ許可」 / 「許可しない」。許可はrun単位とし、全体の権限設定を広げない。

### shellの独立した同意（第4段階で追加）

初回readの既定ではshellを許可しない。第4段階で、ファイル読取・書込とは別の未選択の項目を追加した。

**項目名:** 「コマンドの実行も許可する」

**説明:** 「あなたの権限でコマンドを実行できます。選択したフォルダー内に隔離されず、その外のファイルやネットワークにもアクセスできます。」

既存のコマンド許可ルールも適用する。日本語は上の指定文言をそのままカタログに保持する。

書込は作成・編集・移動・削除を、Desktopは画面画像のVeniceへの送信とマウス・キー操作を別に示す。
shellの許可を「承認フォルダー内だけの操作」と説明したり、readの許可から自動的に追加したりしない。

**Venice shellの停止:** 第4段階の指定により、runの許可を失効させ、run所有の生存プロセスも終了する。
初期計画の「開始済みのコマンドは自動終了しません」は、このVenice shellには使わない。

readの見出し・本文・ボタンは§11の承認UIでそのまま使用する。readまたはwriteの許可だけではshellは有効にならない。

## 10. core/readの縦接続（2026-11-24実装）

```text
MAIN executeTool('core/read', args)
 → ISOLATED venice-bridge.js → backgroundのlocalTool分岐
 → 認証済みPOST /venice/tools {sender:{tabId,documentId}, request:VeniceToolCallRequest}
 → venice-tool-gatewayの予約・永続化
 → createRegistrar(...).invokeHostAdmitted('read', args, appが作ったorigin)
 → 既存read schema/handler → 既存sandbox → ToolResult → 既存の{ok,result}/{ok,error}
```

browser IDは既存の認証付きextension headerから、tab/document IDはbackgroundのChrome MessageSenderから取る。
MAINが指定したsenderは転送しない。gatewayはその3つとappのgrantを照合し、`core/read`以外を拒否する。
host-admitted originは既知のローカルsessionへ帰属し、履歴のattributionは `host_admitted`。
ChatGPTのrequest-idを捏造せず、ChatGPTのinbox・自動継続・Desktop経路へは入らない。
ファイルのschema・capability・read-only適用・canonical root/symlink検証は既存実装を再利用する。
user/managed Skillの暗黙rootや別chatの学習cwdはこの経路へ持ち込まない。

### 初期検証用の一時IPC（通常パネルは§11）

`api.debugVeniceGrant(...)` は `venice:debugGrant` という1つのIPC channelだけを使う。
非packagedかつElectron-vite development、app本体のmain frameだけが呼べる。
`grant` と `revoke` の2操作を持ち、production/packaged/別sender/iframeは `venice_debug_disabled` で拒否する。
shell許可・設定変更・rootの新規承認は行わず、すでに承認済みのnamed root全体を選ぶ。
sessionはChatGPTに結び付いていないローカルsessionに限定し、未作成の合成debug session IDなら作成する。

実測では通常アプリを終了し、次のように専用profileで起動した。`--`以降をElectronへ渡すことが必要。
`ELECTRON_CLI_ARGS`環境変数だけの指定はelectron-vite CLIに上書きされたため使わない。

```sh
CLF_BRIDGE_PORTS=8766 npm run dev -- -- --user-data-dir=/Users/atsu/chat-on-venice/outputs/venice-read-live/runtime
```

ソース拡張を読み込んだVeniceタブのConsoleで、実際のsenderを取得する。モデル送信は行わない。

```js
await window.__cosVeniceAgent.localIdentity()
```

その戻り値をElectron Consoleの変数 `sender` に設定してから、grantを発行する。
以下のroot名と合成session IDは実測用。root名は使用する既存の承認rootに合わせる。

```js
const granted = await api.debugVeniceGrant({
  action: 'grant', sessionId: '2026-11-24-11111111', roots: ['/venice-test'], sender
});
// granted.ok === true のときだけ granted.data.runId を次のConsoleへ渡す。
```

Venice Consoleでapp発行のIDを `runId` に設定してから読む。

```js
await window.__cosVeniceAgent.setLocalRun(runId)
await window.__cosVeniceAgent.executeTool('core/read', {
  paths: ['/venice-test/small.txt']
})
```

同じcall IDの再取得を手動確認する場合は、MAINのbridge関数を同じrequestで呼ぶ。

```js
const request = {callId: crypto.randomUUID(), surface: 'core', tool: 'read',
  args: {paths: ['/venice-test/small.txt']}};
await callVeniceBridge('localTool', request)
await callVeniceBridge('localTool', request) // 同じ記録。readを再実行しない。
```

Electron Consoleで `await api.debugVeniceGrant({action:'revoke', runId})` を実行すると、新規callは `RUN_REVOKED` になる。
既存の同一要求の結果取得は、同じ認証済みbrowser/tab/documentだけに許可する。
通常のexecuteToolは最初にcall IDを作り、transport失敗/pending時には同じIDで1回だけ再取得する。
unknownは停止理由として返し、新しいcall IDを作ってやり直さない。

### 状態の所有者と現在の制限

- gatewayの `state/venice-tools.json` が受付とresponse cacheを所有する。受付保存前は実行せず、完了保存後に応答する。
  再起動時のpendingはunknownにし、再実行しない。grantはプロセス内のみで、再起動後の新規実行権限として復元しない。
- 保存上限は256 call、プロセス内予約512件、grant32件、1結果のJSONは1,000,000 bytes。
  上限到達は明示的な拒否/エラーとし、過去のcall IDを忘れて再実行できるようにはしない。
- grantの明示revoke・bridge Disconnect・app終了で新規実行を止める。別documentは以前のrun設定を継承しない。
  現在のパネルは§11の承認UIとStop失効を使う。完了後もrunIdを保持し、完了自体では失効させない。
  session/providerの全面統合は後段階。
- このread段階では `desktopUnattributed`を有効にせず、shell・patch・find・Desktop・画像添付を公開しなかった。patchの追加は§12を参照。
  テキストreadの縦接続までを確認し、画像をモデルが見られるという扱いにはしない。

## 11. パネルからrun単位でreadを許可する（2026-11-24実装）

パネルの指示と最大ステップ数を設定して「実行」を押す。Electronの承認ダイアログで対象を確認し、
「フォルダを選ぶ」から読み取り対象を選び、「このrunだけ許可」を押す。拒否・時間切れならステップ欄に理由が出て、モデル送信は始まらない。
完了後も「停止」を押すと、このrunの新しいreadを拒否する。runIdと実行済みステップは保持する。

モデルとのやり取りは、Chrome拡張と外部アプリへ実行要求を渡すJSONプロトコルである。
CONTRACTは、列挙したツールがVenice内蔵ではないこと、返されたJSONを外部側が実行し次のメッセージへ結果を返すこと、
grant・root・ツール別の権限を実行側が検査することを明示する。モデル自身が実行済みだと主張する必要はない。
この説明はツール登録・権限・JSON形式・再試行回数を変更しない。

パネルの「最大送信数」は任意。空欄は従来どおり最大ステップ数×2（JSON形式の再試行を含む）。
指定した場合は1〜80回で、初回送信とJSON再試行を同じ予算で数え、次の送信前に上限を検査する。
上限到達は終了理由として履歴とパネルに残す。ツール実行や権限の上限とは別であり、grantを広げない。
旧agentが上限を黙って無視しないよう、readyの対応表明がないと指定上限での実行を拒否する。

送信しないナビゲーション診断は、テストタブだけで`?cos_venice_diagnostics=1`を指定して使う。
パネルの既存メッセージ欄にagentProtocolRevision・workerRevision・recording・直前のnavigationDiagnosticsを表示する。
既存のlocalIdentityは引数なしなら従来のbrowserId / tabId / documentIdの3項目だけを返す。
診断指定時だけ付加情報を返し、1タブ・直近16件・workerメモリ内に限ってChromeイベントのstatus / path / pendingPathと通った分岐を記録する。
query・hash・credential・指示・回答は記録しない。診断モードのON/OFFは失効判断を変えない。
`?cos_venice_diagnostics=off`で直前の記録を表示してrecording=falseにし、最後に通常URLへ戻す。
タブを閉じた時も記録を消す。worker再起動で消えた記録を、観測済みとは扱わない。



- 拡張は `/venice/grant/request` へ `{tools:['core/read'],instructionSummary}` を送り、backgroundが
  requestIdとChrome MessageSender由来のtab/document/URLを付ける。browser IDは既存認証headerを使う。
  appは承認までHTTP応答を保留し、`{runId}` または `{error:拒否理由}` を返す。
- gatewayが保留要求（最大8件、120秒）とgrantの所有者。固定IPC `venice:grantPending` が一覧を通知する。
  app main frameだけの `venice:grantPick` / `venice:grantAnswer` が選択・承認を行い、
  `venice:context` はappで選択したsessionだけを伝える。ロード時は同じ固定IPCから保留一覧を取得する。
- sessionはappの選択済みローカルsessionを使う。未選択・終了済み・ChatGPTに紐付くsessionなら、
  appが新しいVeniceローカルsessionを作る。元sessionがあればそのprojectを継承する。
  ダイアログのsession/projectはappの保存情報、VeniceタブはChrome由来、toolはapp固定allowlistから表示する。
  instructionSummaryは別の「ブラウザからの指示」としてtextContentで表示し、対象情報を上書きしない。
- ネイティブpickerの選択を既存sandboxのvalidateNewRootでcanonical化し、実パスを表示する。
  選択はrun専用rootsで、全体configの承認rootを追加・変更しない。フォルダ未選択はUIとmainの両方で許可を拒否する。
  grant内のRoot snapshotで既存resolvePathを通し、core/read schema・live read capability・read-only・shield・記録を維持する。
  初期debug IPCだけは従来どおり、config内の既存named rootを選ぶ。
- app発行のgrantを `state/venice-grants.json` に永続化してからrunIdを返す。
  このファイルは保存記録であり、再起動時に実行権限として復元しない。app終了時は全grantを失効し、保存をdrainする。
- パネル停止は `/venice/grant/revoke` で同じ認証済みbrowser/tab/documentのgrantと保留要求を失効する。
  MV3のsession storageにdocument bindingとChrome由来の開始URLを保持し、未確認のloading・別chatへのURL変更・タブ閉鎖で失効を通知する。
  例外は、承認済みrunの空の`/chat/agent`が最初の送信で`/chat/agent/<id>`になる初回確定だけ。
  ChromeはhistoryApiでloading+URLに続けてURLなしのloadingも発火する。そのどちらも、既存scripting権限で承認時のdocument IDを指定し、
  ISOLATEDで`location.href`だけを読む。変更URLが無い時はイベントに含まれるChromeのtab URLを照合対象に使い、保存済みURLだけで同一と判断しない。
  ChromeのInjectionResultがframeId=0・同一documentId・対象URLを返し、イベント時と照合後のtab URLも一致しpendingUrlが無い場合だけ、
  初回確定または同じdocument / URLを保持する。証明失敗・新document・別chatは失効する。承認前・開始URL不明・他originには例外を適用しない。
  ISOLATEDのpagehideも同じdocumentのrunを失効させる。これは離脱中でも受け付け、遅延した旧documentから新documentの承認は取り消せない。
  pagehideの通知が届かない場合もpending navigation・document不一致・新documentの起動通知を失効の根拠にする。
  照合中はtab queueを占有せず、Stopや新しい承認を優先し、古い照合結果でbindingを復活・失効させない。
  新documentの起動通知 `/venice/grant/document` も旧documentのgrantを失効させ、別documentがrunを引き継ぐことはない。
  grantを待つHTTPはtab操作queueを占有せず、Stopが承認待ちの後ろで詰まらない。
- 保存済みcall結果の同一所有者による再取得は従来契約どおり。失効後に同じrunIdで新しいcallIdを送ると `RUN_REVOKED`。
  readの承認UIは日本語の指定文言を使用する。既定ではshell・書込・Desktopの権限を含まない。独立したwriteの追加同意は§12。

今回の実測: configにない合成フォルダをネイティブ選択して許可し、パネルのcore/readとdoneがともにok:true。
停止後もrunIdは同じで、新規readはRUN_REVOKED。gateway・sessionの実行記録は各1件、モデル通信は2回ともHTTP 200。
詳細はfindings「grant要求・承認UIとrun失効」を参照する。

2026-11-27の新規chat受け入れでは、`a8715da4` / worker=`document-loading-3`で空agent画面からread → doneを2送信で完走した。
初回ID確定と続くURLなしloadingの両方で同一documentを保持し、実read1件・正解一致・completed履歴・Stop後の失効を照合した。
詳細と送信しない再照合コマンドは`venice-mvp-check.md`の「累計9送信枠で新規チャットの受け入れ成功」を参照する。


## 12. runのwrite同意とcore/apply_patch（2026-11-24）

パネルの「実行」から既存の承認画面を開き、対象フォルダーを選ぶ。
書き込ませる場合だけ「書き込みも許可する」をチェックして「このrunだけ許可」を押す。
未チェックなら従来どおりreadのみ。チェックは別の承認要求に引き継がない。
説明は「選択したフォルダー内のファイルの作成・編集・移動・削除を許可します。」。
見出し・readの本文・ボタンの日本語は変更せず、新しい文言も既存i18n経路の全カタログで翻訳する。

- `venice:grantAnswer` の任意の `write` は既定false。app本体main frameからだけ受け、
  gatewayが `write:true` と `tools:['core/read','core/apply_patch']` を同意記録に保存する。
  既存のread grantは変更しない。ページからのgrant要求は引き続きread要求だけで、writeを自己申告できない。
- `/venice/tools` の本適用は既存のcallId受付・永続化・結果cacheを使う。
  gatewayとhost-admitted kernelの両方でread/patchだけをallowlistし、patchには明示writeを要求する。
  handler・schema・patch parser・sandbox・rollback・記録は既存実装を再利用する。
  実行時のRead-onlyとcreate/edit/move/deleteの個別capabilityも適用する。
- Veniceの作業基準はgrantの最初のroot。別chatの学習cwdやsessionのグローバルprojectから借りない。
  全source・destination・move先をgrantのcanonical rootsで解決し、root外・traversal・外向きsymlinkを拒否する。
  checkpointの待ち時間が終わった直後にも、失効とlive capabilityを検証してから本適用を始める。
- プレビューは同じ `/venice/tools` に `{sender,request,preview:true}` を送る。
  同じwrite grant・sender・root・schema・patch検証に加えてread capabilityを必要とする。
  既存patch engineのwrite/remove/mkdirをメモリ上のoverlayに向け、実ファイルの変更、checkpoint、実行記録は作らない。
  既存 `unifiedDiff` で `---` / `+++` と行番号付きhunkを作り、shield適用後の `{diff}` を返す。
- パネルは差分をtextContentで先に描画する。12行または1,200文字を超えると先頭8行・最大1,200文字を表示し、
  全文を未展開のdetailsに保持する。preはキーボードでスクロール可能。新しいラベルは拡張の全13カタログに登録する。
  DOMへ挿入したことの通知を受けてから本適用を送る。5秒以内に表示通知が来ない差分は適用しない。
  これは自動の表示通知であり、呼び出しごとの承認UIは増やさない。
- プレビューと本適用のrequestは同じcallId・tool・argsを使う。プレビューは実行ledgerを消費しない。
  本適用が通信断/pendingになった場合だけ同じcallIdで従来どおり1回再取得し、unknownから新しい実行を作らない。
  プレビュー後に失効したrunの本適用は拒否する。完了済みの同一要求は失効後も元の所有者だけが再取得できる。
- プレビューは表示時点の読取snapshotであり、本適用は改めてpatchのcontextとpathを検証する。
  別プロセスとの排他的な編集lockは取らない。差分はUTF-8で1,000,000 bytesまでとし、超過時は明示拒否する。
  受理した差分の全文を黙って切り捨てることはしない。
- 追加の実装境界は `src/main/mcp/tools-core.ts` のVenice限定分岐と、
  `src/main/venice-patch-preview.ts` のメモリoverlay。通常のChatGPT handler・shell・Desktopは変更しない。

検証はユーザー指定どおり実Venice送信なし。`test/venice-apply-patch*.test.ts` は実kernel・HTTP route・一時フォルダーと
合成DOMを検証し、`node test/venice-apply-patch.visual.cjs` は通信を全てローカル応答/abortにしたheadless Chromeで
既存のMAIN/ISOLATED bridgeと承認・差分の描画を確認する。実測値・完了commitはfindingsとprogressに記録する。


## 13. exec_command（2026-11-24 実装）

- ユーザー承認の第4段階。read / writeとは独立した既定OFFのshell同意を追加する。
- 既存のkernel、exec_commandハンドラ、コマンド許可ルール、UnifiedExecProcessManagerを使う。
  stdout / stderrの分離とspawn直後のrun所有登録が必要なため、`src/main/codex/unified-exec.ts`には
  任意指定の出力・生存期間コールバックだけ追加する。未指定の既存呼び出しの動作は変えない。
  run別の上限・出力保持・失効時killはVenice専用の所有者が担う。
- cwdはgrant先頭rootが既定。明示cwdも同じcanonical / symlink検証を通し、root外を拒否する。
  shell自体はフォルダー内に隔離されない。ファイルread/writeの承認とは別の権限として説明する。
- Venice shellに限り、revoke / Stop / app終了でそのrunの生存プロセスをkillする。
  既存のread / writeの失効契約や、通常のChatGPT向けStopの動作は変更しない。
- 出力は1プロセス64KiBまで先頭を保持し、stdout / stderrを分けて省略を表示する。
  実行中の出力取得は同じgatewayで元のsender / run / callIdを照合する観測のみとする。
- waitは`yield_time_ms`、既定10,000ms・最大30,000ms。時間切れでkillせずprocessIdを返す。
  `write_stdin`の継続操作は§15を参照。
- 入力は単一の`cmd`と任意の`workdir` / `yield_time_ms` / `shell` / `login`。
  stdoutとstderrを分離するためpipeモードを使い、`tty:true`と`cmds`は拒否する。
  既存の通常CoSのTTY / batch / 出力形式は変更しない。
- 戻り値の`structuredContent`は`processId` / `exitCode` / `running` / `stdout` / `stderr` / `output` /
  `truncated` / `omittedBytes`を含む。完了時も元のprocessIdを保持し、exitCodeを返す。
  同じcallIdの再取得は初回の確定済み応答を返し、後の終了状態に書き換えない。
- `{sender, request, output:true}`を同じ`/venice/tools`へ送ると、同一の受理済みexecだけを観測する。
  read/writeや新規execを実行せず、stdinも送らない。現在のgrant、sender、run、callId、tool、argsを全て照合する。
  通常のexec戻り値と同じ全体/プロジェクト設定のsecrets shieldを通し、maskが文字数を増やしても64KiBに収める。
  MAINは250ms間隔で重複なしに観測し、パネルのステップへtextContentで表示する。
  yield後・モデルのdone後も生存プロセスは観測を続け、Stopまたは新規runで観測を止める。
- spawn待ちも3本の枠に含め、spawn直後の生存期間・出力コールバックでrunに所有させる。
  killは既存のプロセスツリー終了を使う。StopのHTTP応答とapp終了は終了処理を待つ。
- 第5段階はこのrun所有者とprocessIdを使って接続する（§15）。
  既存managerのstdin-closed既定を保つため、空入力pollと明示的に開いたstdinへの非空入力を区別する。

検証は実Venice送信なし。`test/venice-exec.test.ts`は実kernel・実プロセス・一時フォルダー・認証HTTP、
`test/venice-exec-ui.test.ts`は承認状態と全カタログ、`test/venice-exec-panel.test.ts`はMAIN / ISOLATEDの合成経路を使う。
`node test/venice-exec.visual.cjs`はネットワークを全てローカル応答/abortにして、既存CSS / i18nの承認画面、
分離出力、改行、横スクロール、省略、完了後の継続観測、Stop、日本語/ドイツ語、PC/モバイル、axeを確認する。


## 14. core/find（2026-11-24 実装）

新しいパネルからrunを開始して読み取りを許可すると、同じroot内を検索できる。
既存runの許可を自動で広げないため、旧read-only grantでfindを使う場合は新しい承認を取る。
書き込み・shellのチェックは不要で、既定OFFのままにする。

- 新しい承認要求は`tools: ['core/read', 'core/find']`。従来の`['core/read']`も受け付け、旧grantのtool配列は変えない。
  appの承認画面は新しい要求に「ファイルの読み取りと検索（core/read、core/find）」を表示する。
  `core/find`とreadの両方がappの許可リストにあり、現在のread / search capabilityが有効な場合だけhost_admittedで実行する。
- 既存find handlerのschemaとsearch guardを使い、Veniceのregistrarだけ`exposedFind: true`にする。
  通常CoSでfindとexecが排他的になる既存の登録条件・動作は変えない。
  `src/main/venice-find.ts`は既存の`search()` / `searchOneFile()`を呼ぶVenice専用の結果整形で、検索engine自体は変更しない。
- 引数は既存どおり`query`, `path?`, `mode?`, `include?`, `exclude?`, `case_sensitive?`, `regex?`, `max_results?`。
  Veniceは`mode: 'content'`、`max_results: 200`を既定とし、上限は既存schemaの500。
  通常CoSの既定name / 50件は維持する。contentは既存のripgrep経路を使用し、runtime不在時は明示エラーにする。
- path省略時はgrantの全root、相対pathはgrant先頭rootが基準。virtual / nativeの明示pathも既存resolverで検証し、
  root外・traversal・外向きsymlinkを拒否する。配下走査でsymlinkを追わない既存searchの動作を使う。
  デフォルト除外・include / exclude・大文字小文字・regexも既存実装に従う。
- ユーザーの上限より1件多くまで取得してから切り詰める。200件ちょうどで探索終了ならtruncated:false、
  201件以上なら200件とtruncated:trueを返す。複数rootで全体上限と10秒のdeadlineを共有する。
- `structuredContent`は`matches: [{path, line?, text?}]`, `count`, `limit`, `truncated`, `stoppedBecause`, `binaryPolicy`。
  contentのlineは1始まり、textは既存searchの最大300文字の抜粋。nameモードではpathだけを返す。
  件数・時間・ファイルサイズ等で探索を打ち切ったときは理由を含める。0件も空のmatchesとして返す。
- contentでbinaryを除外する。明示ファイルは既存の先頭8KiBのbinary判定を併用し、UTF-16 BOM付きテキストは検索する。
  これはripgrepが明示binaryファイルから部分的なmatchを返すケースを避けるため。
  `binaryPolicy`はcontentなら`skip`、nameなら`names-only`。NULは出力時に空白へ置換する。
- 結果は既存secrets shieldとcallId台帳を通す。失効後の新規検索は拒否し、検索中に失効した場合も結果は渡さない。
  完了済みcallIdの再取得は元の認証済み所有者だけが行い、検索を実行し直さない。
- MAIN / ISOLATEDを通してパネルのステップ欄へpath・行番号・抜粋をtextContentで表示する。
  preは改行を保ち、長い行を折らず横スクロールできる。0件と打ち切りを明示し、preはキーボードでも操作できる。
  新しい表示文言は方針どおりja / enだけを必須カタログとして登録した。

検証は実ファイルとripgrep、実kernel / gateway / 認証HTTPに加え、合成モデル応答のパネル経路を使う。
`node test/venice-find.visual.cjs`で既存承認UIとパネルをheadless Chromeで確認し、外部通信は全てローカル応答またはabortにする。
実Venice送信は行わない。根拠commit・検証結果はprogressとfindingsに記録する。

## 15. core/write_stdin（2026-11-25 実装）

時間のかかるコマンドは、`exec_command`が返した`processId`を`session_id`として継続する。
空の`chars`は出力をpollし、非空の`chars`は明示的に開いたstdinへ送る。

```js
// Venice gatewayのargs。通常のCoS向けexec schemaにはstdin_openを追加しない。
{cmd: 'node interactive-script.js', stdin_open: true, yield_time_ms: 1000}
// 上の実行から返ったprocessIdを使う。
{session_id: 1234, chars: '', yield_time_ms: 1000}    // poll
{session_id: 1234, chars: 'hello\n', yield_time_ms: 1000} // input
```

- 新しいshell grantは`core/exec_command`と`core/write_stdin`を含む。read / writeだけではどちらも使えない。
  承認チェックの追加は不要で、既存の独立shell同意・警告文・既定OFFをそのまま使う。
- `/venice/tools`、host_admitted、既存UnifiedExecProcessManagerを通す。runのleaseとmanagerの所有者の両方を照合し、
  別run・別document・未知のprocessIdからはstdinも出力も操作できない。数値のprocessIdだけでは権限にならない。
- 既存のexec既定は変更しない。stdinは閉じたままで、pollは使えるが非空入力は拒否する。
  Veniceで`stdin_open: true`を明示したときだけpipeのstdinを開き、stdout / stderr分離を維持する。
  この引数はgatewayで検証してhost originへ渡し、通常のCoSのexec schemaやPTY既定は変えない。
- 1プロセスのpoll / inputは既存のinteraction lockで直列化する。待機中に失効やcommand permission変更が起きた場合も、
  lock取得後に再検証してから入力する。Read-only中も拒否する。Stop / revoke / app終了の既存killを引き継ぐ。
- waitは既定10秒・最大30秒。空pollは既存managerどおり最低5秒の待機枠を取り、出力か終了が届けば早く返る。
  出力が届いた瞬間はまだrunningの場合があるため、終了確認が必要なら新しいcallIdで再pollする。
  pipeへの`chars: '\u0003'`は文字を書き込まず既存のプロセスツリー割り込みを使う。
- 応答は元のexecの`callId` / `processId`と累積stdout / stderr、running / exitCodeを返す。
  wire応答のcallIdは各継続呼び出しのもの。累積出力は同じ64KiB上限・省略表示・secrets shieldを通す。
  MAIN / ISOLATED bridgeはこのsnapshotを既存パネルの同じプロセス行へtextContentで反映する。
- 同じ継続callIdの再取得は確定済みの応答を返し、入力を二度送らない。失効後も元の所有者による確定応答の再取得は可能だが、
  新しいcallIdでのpoll / inputは拒否する。終了済みprocessへ非空入力は送らない。
  managerが保持している終了済み出力は空pollで読める。保持期間を超えて破棄されたIDは再実行せず拒否する。

検証: `test/venice-write-stdin.test.ts`で一時フォルダー・実kernel・実プロセス・認証HTTPを使う。
`test/venice-write-stdin-panel.test.ts`は実MAIN / ISOLATED bridgeと合成モデル応答を通す。
`node test/venice-write-stdin.visual.cjs`はビルド不要、Node 22.23.5・lockfile依存関係・macOSのChromeを前提とし、
外部通信をローカル応答/abortに限定してPC/モバイル表示、改行、安全な文字列表示、横スクロールを確認する。
ログと画面は`outputs/venice-write-stdin/`。実Venice送信は行わない。

## 16. Veniceタスクの履歴UI（2026-11-25）

承認画面で示されたローカルsessionをElectronのチャット一覧から開くと、指示・実行結果・終了理由を追える。
既存タイムラインの折り畳み行を使い、再表示や再起動でツールを実行し直さない。

- 開始時の指示、DOM等のページ側ステップ、完了・失敗・停止・再起動中断を、既存sessionの`note`へ保存する。
  `note.venice`のrunId / phaseを表示用に使う。ChatGPTのmessage / turn / conversation IDは作らない。
- `core/*`の成功は既存kernel / recorderの実記録を再利用する。`call.venice`へrunIdとwire callIdを添え、同じ結果をページ報告として二重表示しない。
  gatewayで拒否された呼び出しとDOMステップはページ報告として残し、UIで「Veniceページからの報告」と区別する。
  この報告はツールの実行証明や権限には使わない。
- 承認要求の任意`instruction`に元の指示を載せる。従来の`instructionSummary`だけの呼び出しも受け付ける。
  新しい指示は最大1,000,000文字、ステップ引数・結果・終了報告はそれぞれ最大64,000文字。
  ページ側で切り詰めた報告は明示する。既存のinline上限を超えるテキストはassetへ保存し、通常の`StoredText`で参照する。
  既存の秘密値パターン除去とNULの空白置換を、inline / overflow保存前に適用する。
- `/venice/run/event`は既存bridgeの認証とChrome由来のsender / document、app発行のrunを照合する。
  受け付けるのはstep / completed / failedの表示データのみ。クライアントがsessionを選んだりgrantを新造したりする入口はない。
  未終了runの同じstep indexの同じ報告は再保存せず、内容が変わった再利用は拒否する。
  最初の終了を保持し、終了済みrunへの後続報告では履歴を変更しない。
- 各ステップの保存ACKが来てから次のmodel turnへ進む。ACKを失った場合の再試行は同じ履歴報告だけで、ツールを再実行しない。
  保存不能はパネルに表示して次のステップを止める。生存プロセスは既存のStopで終了できる。
- Stop / navigation / disconnect / app終了で失効したrunには停止を記録する。
  すでに完了・失敗したタスクを、残ったプロセスの停止で別の終了状態へ書き換えない。
  起動時は過去のgrant記録を履歴照合にだけ使い、開始だけ残るrunに中断を記録する。grant・stdin所有権・処理は復元しない。
- `SessionSummary.veniceRuns`は未終了のタスクID一覧。複数runを独立に更新し、ローカルVenice sessionの作業中表示に使う。
  通常のconversation付きsessionは従来の判定を保つ。タスク終了と生存shellプロセスの終了は別であり、grantや同時実行枠の判定には使わない。
- 履歴記録は既存の`recordingEnabled()`に従う。2.1.55では旧configのrecord:falseも正規化され、記録は常時ONという現行仕様を保つ。
  新しいUI文言はja / enに登録し、他言語は既存の英語fallbackを使う。

検証は実store / kernel / 認証HTTPと合成ページ応答を使う。実Veniceへは送信しない。
実Electronの確認はビルド後、repoルートから次を実行する。Node 22.23.5、lockfile依存関係とmacOS GUIセッションが前提。
各コマンドは別のElectronプロセスで、正のharnessは`test/venice-history.visual.cjs`。ソースを文書へ複製しない。

```sh
volta run --node 22.23.5 npm run build
env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron test/venice-history.visual.cjs --seed
env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron test/venice-history.visual.cjs --restore
```

専用userDataに合成履歴を作り、別プロセスでディスクから復元する。外部HTTP(S)は遮断し、通常アプリや開発サーバは再起動しない。
英語・日本語、折り畳み、文字列の安全な表示、復元後の作業中表示、入力送信0を確認する。ログ・画像は`outputs/venice-history/`。
対象はローカルのタスク履歴で、Veniceサーバの過去チャット取り込みではない。

## 17. 通知 — macOSの通常パッケージまで受け入れ完了

作業が完了・失敗したとき、またはフォルダー承認を待つときに、既存のElectron通知・サウンド・スマホ通知へ渡す。
ネイティブ通知のクリックで対象のローカルsessionを開き、承認待ちならその要求IDを選ぶ。

- gatewayが新規に保存できた終了報告と、appが所有する承認要求だけを通知する。履歴の再読込・再起動中断・Stop・各ツールの失敗は通知を増やさない。
  同一runの終了と同一承認IDは重複通知しない。通知配信が失敗しても、保存済みの終了報告は取り消さない。
- 完了のデスクトップ通知は既存の`ui.turnNotifications`に従う。失敗・承認待ちは既存のneeds-you通知と同じく独立扱い。
  生存している全ウィンドウを調べ、どれかがフォーカス中ならデスクトップ通知を抑える。サウンド・スマホは既存の同意、quiet hours、頻度制限を使う。
- OS非対応なら無音のno-op。設定・フォーカス・重複による抑制は理由だけをログへ出し、タイトルやsession IDは含めない。
  同じ対象・通知種別・承認要求の同一タイトルを5分間抑制する。別session、完了後の失敗、別承認要求は隠さない。
  キャッシュ読書き失敗時は通知する（fail-open）。OSの`failed`と同期例外はログへ出し、失敗した配信の重複予約を解除する。
- Windowsではインストーラと同じ`com.chatonsteroids.app`を`setAppUserModelId`で起動直後・`whenReady`前に設定する。
- クリック先は全OSでローカルsession。Settingsからもタイムラインへ切り替え、一覧ページ外のsessionは既存の取得経路で開く。
  `show()` → `focus()` → 対象への転送の順で開く（最小化時はその前にrestore）。
  承認済み・失効済み要求や削除済みsessionへのクリックは無視し、他の作業に振り替えない。クリックで同意・送信はしない。
  ネイティブフォルダー選択中は、通知による承認要求の切り替えを選択終了まで待つ。
- スマホへは`provider: 'venice'`を渡す。標準では状態だけ、既存の詳細表示設定をONにした場合だけタイトルを追加する。
  生の指示・回答・エラー本文は送らず、ChatGPT URL、Telegram返信先・Deny操作は付けない。既存のChatGPTイベントは従来どおり。
- 通知の文言は既存のmain-texts配信とja / enカタログを使用する。他言語の英語fallbackを維持する。

### 再実行する

repoルート、Node 22.23.5、lockfileの依存関係、ビルド済みpreload / rendererとmacOS GUIセッションが前提。
正のharnessは`test/venice-notifications.visual.cjs`。通常のCoS / 開発サーバは再起動しない。

```sh
volta run --node 22.23.5 npm run build
env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron test/venice-notifications.visual.cjs
```

専用userDataの実store・gateway・preload・rendererを使う。合成の完了・承認・失敗から、ネイティブ通知オブジェクトへ合成clickを渡して遷移を確認する。
英語・日本語、対象session / 承認ID、Settingsからの復帰、失効クリック、送信・自動承認0を確認する。外部HTTP(S)は遮断し、スマホ送信・サウンドはstubにする。
ログ・画像はGit対象外の`outputs/venice-notifications/`。この通常コマンドはOSへバナーを送らない。

OS通知が許可された環境で実クリックを試す場合は、`--native`を付ける。
合成確認の後に検証ウィンドウを隠し、別の完了通知「Notification owner A」を1件だけOSへ送る。
90秒以内にそのバナーまたは通知センターの通知を実際にクリックする。この1件には合成clickを使わない。
実クリック、ウィンドウの可視・フォーカス、対象session、送信・自動承認0を検査してから`PASS`を出す。
成功時は`native-result.json`と`native-click.png`、失敗時は理由を含む`native-result.json`を保存し非0で終了する。
`result.json`の`syntheticClicksPassed`と`realNativeClickPassed`を別々に読む。OSの`show`だけでは実バナー・クリック成功としない。
通常コマンドのスクリーンショット3枚は`completed.png`、`approval-en.png`、`approval-ja.png`。
追加の`--inspect`は検証用ウィンドウを閉じるまで待つ。通常アプリを終了する必要はない。

2026-11-25の実測では、npm同梱Electronは通知設定をONにしても`UNErrorDomain 1`で拒否された。
このruntimeはlinker署名のみで、Info.plistの束縛とbundleのresource sealがなかった。
通常パッケージが使う既存の`afterpack-macos-adhoc-seal.mjs`を検証用コピーに適用すると、4件全てでOSの`show`を受け取れた。
[Electronの公式通知仕様](https://www.electronjs.org/docs/latest/tutorial/notifications#macos)にも、macOS通知にはコード署名が必要とある。
開発用の検証は次のコピーで再現できる。元のElectronや通常アプリを署名し直さず、証明書・notarizationも使わない。

```sh
mkdir -p outputs/venice-notifications/sealed-runtime
ditto node_modules/electron/dist/Electron.app outputs/venice-notifications/sealed-runtime/Electron.app
volta run --node 22.23.5 node --input-type=module -e "import seal from './scripts/afterpack-macos-adhoc-seal.mjs'; await seal({electronPlatformName:'darwin',appOutDir:'outputs/venice-notifications/sealed-runtime',packager:{appInfo:{productFilename:'Electron'}}});"
env -u ELECTRON_RUN_AS_NODE ELECTRON_OVERRIDE_DIST_PATH="$PWD/outputs/venice-notifications/sealed-runtime" ./node_modules/.bin/electron test/venice-notifications.visual.cjs --native
```

Electronの通知許可を変更する場合は利用者の同意を得て、検証後に元へ戻す。今回の設定は元のOFFへ復元した。
OS受付と実バナーの描画・クリックは別に確認する。2026-11-25の再確認も90秒で実クリック未確認となり、非0で終了した。
GUIツールでは通知センターのAX取得がタイムアウトした。署名済みコピーはDeveloper IDのないad-hoc署名のため弱い検証であり、
この専用harnessの成功だけでも、通常パッケージのmainからの通知を検証したことにはならない。
2026-11-26は利用者の実クリックで専用runtimeのclickイベント、対象session、可視・フォーカスの検査が成功した。
画像保存後の再取得でJSONのfocus値が変わったため、検査時の値を固定して保存するようharnessを修正した。
初回のJSONを成功値へ書き換えてはいない。その後、下記の通常パッケージ経路でも実機受け入れが成立した。
イベント種別が増えた時点で合流・全体レート制限を検討する。現在は所有対象ごとの5分抑制までとする。
実Venice送信、attestation再送、スマホへの実送信は行っていない。

### 通常パッケージの通知を確認する

macOS arm64、Node 22.23.5、`agent-desktop`のAccessibility権限と、Nodeから解決できる既存のPlaywrightが前提。
`node -p "require.resolve('playwright')"`と`agent-desktop status`で確認する。プロジェクトの依存追加や通常アプリの再起動は行わない。

```sh
volta run --node 22.23.5 npm run dist:dir:mac:arm64
volta run --node 22.23.5 node test/venice-notifications.packaged.cjs
```

正のharnessは`test/venice-notifications.packaged.cjs`。署名やmainを差し替えず、生成した`.app`を専用userDataで起動する。
準備中のUI操作だけを専用のloopback CDP接続で行い、通常アプリ・Chromeの接続やprofileには触れない。
既存bridgeの`/pair`から専用profileのtokenを取得し、表示・保存せずメモリだけで使用する。

1. `ready: true`が出たら、別アプリを前面にする。harnessはOSのwindow情報で自分のPIDだけを照合し、送信直前の非フォーカスを検査する。
2. OS設定で「Chat On Steroids」の通知を一時ONにする。同じappIdの通常版にも適用されるため、利用者に説明・確認してから変更する。
3. 端末へ`request`を入力する。認証済みloopback bridgeへ承認待ちを1件発行し、以後はクリック・任意IPC・focus命令を送らず最大90秒待つ。
4. OSの「Packaged notification owner A」を実際にクリックし、PASSが出るまで対象ウィンドウのまま待つ。
   Settingsから対象sessionと承認要求へ戻ったこと、OS上の可視・フォーカス・非最小化、write / shell未許可を検査する。
   フォルダーは選ばず、最後に実UIの「Do not allow」で拒否し、HTTP応答でもアクセス未許可を確かめる。
5. OS設定を元へ戻す。harnessは成功・失敗とも、自分で起動した子プロセスだけを終了する。loopback CDPも同時に閉じる。

成果物は`outputs/venice-notifications-packaged/runtime-*/`の`before.png`、`after.png`、`before-window.json`、
`approval-response.json`、`result.json`。検査と成果物保存の後にだけPASSを出す。
確認前の`stop` / EOF、HTTP失敗、実クリック未確認は非0で終了する。単なる起動成功は通知成功にしない。
UI待機を含む全体の上限は10分。外部モデルへの送信・file tool実行・自動承認は行わない。


### 2026-11-26の実機受け入れ結果

通常パッケージのmainから出した通知を利用者が実クリックし、harnessは終了コード0、
`PASS packaged native interaction, focus and pending approval selection; folder access remains denied.`となった。
証跡は`outputs/venice-notifications-packaged/runtime-nOBI12/`。OSの非フォーカスから可視・フォーカスへの変化、
対象sessionと承認画面への遷移、write / shell未許可、最後のHTTP 200による拒否応答を確認した。
最小化状態は前後ともfalseであり、最小化からのrestoreを実測した結果ではない。
バナー表示と「Chat On Steroids」の通知OFFへの復元は利用者が確認した。
ad-hoc署名による弱い検証という条件を付して、通知のmacOS受け入れを完了とする。Windows / Linuxの実機確認は総回帰で扱う。


## 18. 通常版とVenice開発版を同時に使う

通常版CoSを8765で動かしたまま、Venice開発版を専用userData・8766固定で起動できる。
Veniceのローカル通信は、通常版の接続port / tokenを借りない。

- `GET /venice/hello`は識別専用。既存`/hello`の6項目に`veniceGateway: 1`を加える。
  roots、token、実行権限は返さない。通常の`GET /hello`の応答は従来の6項目から変えない。
- `extension/venice-app-transport.js`がVenice用の接続を所有する。
  初回は8766を優先し、既存候補ポートのうち専用hello・app名・protocolが一致する相手だけを選ぶ。
  通常版の専用helloが失敗しても、その通常版へのpairやツール送信は行わない。
- 接続先とcredentialはbackgroundだけの`chrome.storage.session`へ、`cosVeniceAppConnection`として保持する。
  MV3復帰後も同じ接続先を先に確認する。ページやモデルへtokenを返さない。
- backgroundの`/venice/`分岐と専用popupの識別がこの接続を使う。Veniceだけのmanifestでは旧ChatGPT bridgeの自動起動・探索・復旧を休止する。
  ChatGPT対応manifestでは従来の探索順とtokenを保持する。Veniceアプリ側のDisconnectは専用helloと401で尊重し、自動的に解除しない。
- pairingは既存`POST /pair {reuse:true}`を使う。401は実行前の拒否として、この接続だけを1回再取得する。
  ネットワーク例外、429、実行結果不明ではtransportからツールを再送しない。再取得は既存callId台帳を使う。
- 接続先の識別と、runのファイル・write・shell同意は別。正しいアプリに接続できても、runのroot承認まではツールを実行しない。

再実行は`venice-mvp-check.md`を参照。拡張のソースを変えた場合は、開発用拡張自体の再読み込み後、検証用Veniceページも再読み込みする。
通常版の終了や、Consoleからのtoken取得・debug grantによる代用はしない。

### 2026-11-29: 拡張のChatGPT起動・復旧を休止

`chatgptBridgeEnabled()`は既存manifestを唯一のprovider判断にする。Veniceだけのビルドでは、
worker起動・install / startup / alarm・ChatGPTタブイベント・旧runtime要求から通常bridgeや復旧を開始しない。
旧token / journal / revivalをVeniceへ採用せず、保存値そのものは残す。
`cos-venice-status`は自拡張の`venice-popup.html`だけに公開し、専用helloで識別する。popupを開くだけでpair / grantは送らない。
Veniceのgrantライフサイクル・作業タブDOM・kernel・履歴・通知は維持する。詳細は`venice-chatgpt-cleanup.md`。

旧`popup.html` / `popup.js`と専用`popup_`翻訳は削除した。共有配色・OSテーマ追従・整数サイズ調整は
`popup-shell.js`として現行popupへ移す。i18n helperを先、識別処理を最後に読み、定期pollや追加権限は導入しない。
埋込みブラウザーのactionも読込済みmanifestのdefault_popupに従い、自拡張内のページだけを開く。
同意・API・履歴形式は変更しない。廃止専用テストの一覧と共有検査の継続先は`venice-popup-retirement.md`。

続いてcontent / fiber / ChatGPT DOMを物理削除し、backgroundの旧reader再注入・修復・usage差し替え・ブラウザーrevival復旧も削除した。
Veniceのmanifest、status・run権限・tool API、汎用browser-controlは変更しない。共有palette / stylesheetは残す。
旧ChatGPT対応manifestへ変更するだけでページ機能を復元できる契約は終了する。共通main側ライブラリの既存契約とは区別する。
混在テストは旧DOM抽出／クリックだけを外し、実recorder・承認・plugin台帳の検査を残す。詳細は`venice-page-retirement.md`。

独立した旧goal_open / goal_objective / goal_ackと専用待機budget、未使用content翻訳は削除した。
旧composer専用のgoal_draft / settings_get / settings_setも呼出し元不在を確認して削除した。
Electronのsettings:save IPC・mainの/settings・通常journal配信と保存データは維持する。
Goal専用journal優先待機だけを外し、通常の2枠・fairness・ACK barrierを残す。所有境界は`venice-composer-rpc-retirement.md`。
拡張description / action titleはja/enへ現行Veniceの文言を登録し、他11言語は既存default_locale=enで解決する。
共通i18nのgrammar検査は小さなテスト専用サンプルへ分離する。製品のcatalog登録とは別に検査し、配布しない。
範囲・混在検査の継続先は`venice-goal-catalog-retirement.md`。

旧model_catalog / project_catalog / plugin_refresh / core_pluginと、それを完結させるモデル・設定観測用の補助タブ所有者も削除した。
mainのmodel / Project API・plugin claim / complete台帳、外部MCP manager、汎用browser-controlは維持する。
inputのdocument / epoch / idle proofを残し、モデル観測専用guard / handoff / load wakeだけを外す。
保存済みmodel / plugin owner・Core identityは消去しない。範囲は`venice-catalog-plugin-retirement.md`。

旧project_create / project_unavailable / desktop_inputと、Project補助タブ・Web入力配送・高速retryの拡張所有者も削除した。
ローカルProject管理、Core stdin / poll / Stopと通知は変更しない。旧inputの保存済みACK再送とProject紐づけは、新しい入力配送とは別の互換責務として維持する。
inputOpenings / projectCreateOwnerは消去せず、共通描画lease・更新時sending guard・journalを保持する。範囲と廃止ケースは`venice-project-input-retirement.md`。

旧redeem / ack / command_step / compact / defer_revival / forget_revival / stop_redeem / stop_ackと、successor配置・native Stop・revivalの専用所有者も削除した。
status / activityは旧publicationから新しい配送を開始しない。保存済みACKの再送、通常journal、Project provenance、共通表示・描画保護は残す。
保存済みmarkerは消去しないが、旧revival markerだけを理由に専用retryを維持しない。CoreのプロセスStopとは別の削除である。範囲は`venice-command-retirement.md`。

旧ページ観測・表示補助の8 RPCと、login / presence / repair / export / title / archive / keep-awake・activity page wakeの所有者も削除した。
共通接続・browser-control・設定保存とreceipt・記録・安全な更新guardは残す。診断のpage / tabとsignInOfferはnullで形を維持する。
rendererの未参照専用説明36キーを全13カタログから削除する。参照中・動的・共通文言、言語選択と英語fallbackは維持する。
範囲・混在検査・全廃止ケースと再実行は`venice-page-ui-retirement.md`。

Generalの旧送信5設定とcomposerツアーも、DOM・初期化・保存時の再計算・専用CSSから削除した。
保存済みui値と未設定の区別、tourDone / IPC、共通設定・shortcut・Project・権限・履歴・通知・Core Stopは残す。
未参照になった23キーを13カタログから削除し、現行Generalの説明3キーはja/enへ登録する。範囲は`venice-general-tour-retirement.md`。

非表示の旧Setup画像ガイドとChatGPTのtool approval説明を、module・画像・生成元ごと削除した。
共有資格情報・profile・権限フォーム、拡張の導入図、言語選択とVenice grant承認は維持する。
renderer/mainのimport / initだけを外し、共通処理・保存値とIPCは変更しない。検査と資産台帳は`venice-setup-guide-retirement.md`。

旧ChatGPTの接続・ログイン・実行ブラウザー選択のrenderer所有者を削除した。
共通profile / APIキー・権限とMCP接続設定、保存済みui値と未設定、既存APIは維持する。
拡張導入は同じDOMをVeniceからdialogで開き、ブラウザー選択を保存しない。pair / versionの導入proofをproviderログインと混同しない。
旧ChatGPTへの追加ステップを除く共有6ステップの設定完了と、実Veniceタスク成功は別の状態。
範囲・廃止ケースと継続検査は`venice-connection-ui-retirement.md`。

旧BrowserページのChatGPT向け動作設定とrendererのpreference / refresh presentersを削除した。
共通のport / Disconnect・記録容量は同じrouteの「接続と履歴」へ残す。設定検索からも到達できる。
共有保存は旧ui値と未設定、sessionsの閾値・compaction設定を再計算しない。record=true / retainDays=0の不変条件と既存APIは維持する。
境界・専用11ケース廃止と新規7ケースは`venice-browser-settings-retirement.md`。

旧Goal / Models / Workers設定ページと専用catalog / roster presenterを削除した。
共有ToolsへAPIキー管理と既存checkoutの明示review・確認付きcleanupを残し、旧page routeもToolsへ解決する。
共有保存は旧ui / goal / compaction / multiAgentの値・optionalの未設定を保持する。secret IPCはSettingsPatchと分離したまま。
ページ遷移でモデル探索やworker resetを開始しない。main / preload / sharedとVenice送信・grant・履歴・通知・Core Stopは変更しない。
範囲と専用40ケース廃止・新規7ケース、共通assertの継続先は`venice-agent-settings-retirement.md`。

非表示の旧Personality / Writing style編集UIとrendererの専用保存・描画・listenerを削除した。
保存済み値は共通Core MCPのinstruction生成にも使うので、ui値の欠落 / undefined / 空文字 / カスタム文と既存config / IPC・生成器を残す。
共有設定保存で旧style値を新たに追加・trim・既定文へ戻さない。Coreから返すinstructionとモデルの全文受領は別の事実。
共通dirty-field / 検索 / paletteのassertは残存コントロールで継続する。境界と廃止4ケース・新規6ケースは`venice-chat-style-retirement.md`。

非表示composerのPlan生成・stage編集・専用送り出し、/planとChatGPTの/image画像生成コマンドをrendererから削除した。
Core update_planのagentPlan表示・human userRequests・保存済みstages / objectiveのretry、履歴・process表示 / Core Stopは保持する。
Skillとしてのplan / imageと共通画像添付・記録 / 保存・CSP、main / preload / sharedの既存API・ui.planBackendは変更しない。
旧生成状態を消すデータ移行は行わない。境界と全廃止ケースは`venice-composer-plan-retirement.md` / `venice-composer-image-retirement.md`。

### 2026-11-29: Electronの専用起動を休止

実アプリは`src/main/index.ts`でready前にVeniceを選び、main所有の`chatProvider`をAppStateへ載せる。
旧ライブラリ呼出し・profileの無い古いfixtureの契約はChatGPTのまま。rendererはmainの選択に従い、保存設定から逆算しない。
旧Goal / worker / command / continuationの保存値は消さず、復元・再送・モデル探索・予約実行を開始しない。
実行所有者とIPCも旧送信・Goal / worker起動を拒否し、旧HTTP routeは認証・protocol検証後に410を返す。
`/hello`・`/venice/hello`・`/pair`・`/venice/*`・汎用browser-controlはそれぞれ既存の認証・権限検証へ進む。
共通設定保存でもVenice bridgeを維持する。フォルダー追加はChatGPT Project作成を伴わない。

Electronのcomposer・Goal / worker / compact再開UIは非表示にし、ページ内パネルから指示する「Veniceを開く」に置き換える。
履歴・Tools & access・承認・背景プロセス停止・通知は維持する。詳細と再実行は`venice-chatgpt-cleanup.md`第二段階。

### 2026-12-01: rendererのGoal / Loop UIを保存状態から分離

旧editor・生成 / cancel・専用進捗とapp commandはrendererから削除した。main / preload / shared・拡張の既存APIとprovider拒否は変更しない。
新規の普通のcomposer入力はobjective / automation / loopAfterTurnを付加せず、保存済み設定・InputEntry / receiptをOFF化・削除・再送しない。
Core plan / human requests・本文draft・保存済みretry・履歴・Core process Stopと、共通エラーの動的翻訳3キーを保持する。
独立したqueueAtFinishは既存sendOptionsへ移した。旧Goal専用のgenerationだけを残す空のmode menuは作らない。
範囲・廃止27ケースと共通assertの継続先は`venice-goal-ui-retirement.md`。

## 19. 推論応答の通信失敗を早期に終了する

- reconは元fetchのPromiseをそのまま返し、cloneだけを読む。新しいチャットrecordの`fetch-rejected` / `response-not-readable`、
  または本文の`body-read-failed`を`chatProgress().lastChatNetworkError`へ渡す。成功・空の進捗の形は変えない。
- UI senderは送信開始時のbaselineより新しいrecordだけを見て、既存の500ms pollの次回に`VENICE_UI_NETWORK_ERROR`で失敗する。
  過去の失敗・helper通信は今回の失敗にしない。拒否後のEnter nudge・自動再送・別輸送へのfallbackはしない。
  応答が来ない／完了しないだけの場合の90秒上限と、正常SSEの`response.completed`要件は維持する。
- パネルへまず通信エラーを通知し、新しいrunの開始はまだ許可しない。所有runの出力pollを止め、既存の失敗履歴保存を試みてから失効を要求する。
  先に失敗履歴を保存するのは、失効によるstoppedで失敗理由を置き換えないため。履歴ACKが無くても同じイベントだけを既存の1回再取得し、失効へ進む。
- appの`revoked: true`を確認して初めてパネルで失効を表示する。失効エラー／ACKなしは明示し、Stopを残す。
  Stopによる再試行もACKなしを成功扱いにしない。履歴保存も確認できなければ、その不足を別に表示する。
- 対象は通信失敗した所有runだけ。正常done後のgrant保持・生存execのpollは維持する。Stop・navigationとの競合時は別runを失効させない。
- ローカル検証は`node test/venice-network.visual.cjs`。全通信をローカル応答／abortへ限定し、ja/enの描画、
  早期表示→failed履歴→失効ACKを製品のMAIN/ISOLATED経路で確認する。実Chromeへの反映・実Venice試験とは区別する。


## 20. read-only Desktop観測とPNGのUI添付（2026-12-01）

- 既定OFFのscreen同意をread / write / shellから独立させ、main所有のrun / senderと生きた「See the screen」を双方検査する。
  `/venice/tools` → host-admitted kernel → 既存native observeを再利用する。操作・clipboard・browser controlへ昇格しない。
- kernelの定数を参照するDesktop schemaは、gatewayのeager importではなく、admission後に読み込む。通常Core callの起動graphへDesktopを引き込まない。
- パネルの手動画像入力はPNG1枚・700,000 bytes・400万画素まで。実行前にpreview / Removeと送信先の説明を出す。
  native observeの画像は次turnに別添付し、prompt / ブラウザーの履歴へbase64を入れない。appのcanonical画像記録は既存ownerへ残す。
- UI送信はnative File inputと可視receiptを検証する。未知selector・upload未確認は失敗し、imageにはEnter nudgeを使わない。
  準備中 / submit直前にもStopを確認し、未確定添付が残るdocumentでは次の送信を拒否する。JSON修復で同じ画像を再添付しない。
- macOSの実native AX / PNGと、全routeローカルの実Chromium File受付・light / dark / 390px表示を検査した。
  その後の`VISION-LIVE-20261201-1`で、手動合成PNGは実VeniceのPrivate GLM 5.3 Flashへ1送信で全項目正答。HTTP 200 / SSE完了・canonical履歴・Stop失効を照合した。
  別承認の`DESKTOP-VISION-LIVE-20261201-1`では、新規合成chat・read + Desktop読取のみでnative observe→PNG自動添付→実モデル認識を2送信で完走した。画像だけの英数字と赤青の図形 / 個数、AXのボタン名が正答。HTTP 2件全200 / SSE完了・canonical記録・Stop失効を照合し、10のmacOS PNG MVPを完了とする。他OSや一般成功率へは広げない。
  再現手順・実測・制限は`venice-desktop-observation.md` / `venice-image-input.md`、最終収支は`venice-overnight-20261201.md`。

- 合成画面だけを許可する場合は、host専用の`COS_VENICE_SCREEN_WINDOW`で正確なtitleを指定する。screen同意の前に対象を表示し、macOSのnative一覧で一意のID / title / processへ固定する。read / write / shellの既定や、未設定runのDesktop挙動は変えない。
  gateway / kernelはwindow / uiと固定ID（または完全一致titleのID化）だけを通し、active / 全一覧 / 別ID / 部分title / identityの返らないmatch短絡を拒否する。native結果のidentityとwindow captureも検証し、screen fallbackは公開しない。不正な明示設定・他OSはfail closed。
