# 旧ChatGPTの接続案内・ブラウザー選択の整理

比較元は`4b1a0570`。rendererの旧接続案内を削除し、共通の資格情報・権限と拡張導入は維持する。
main / preload / shared、Venice gateway・kernel・記録・通知・CoreプロセスStopの契約は変更しない。

## 操作の所有者を分ける

| 整理したもの | 残すもの |
| --- | --- |
| Setupの実行ブラウザー選択・ChatGPTログイン/ログアウト・二段階ナビゲーション | 拡張の導入ブラウザー選択・キーボード操作・各ブラウザーの図と手順 |
| `chatBrowser` / `cosBrowserMinimize`のDOMと保存時の再計算・change listener | 保存済み値と未設定の区別、共通bridge port / Disconnect、既存API |
| ChatGPTでプラグインを作成する最後のSetupステップとworkspace admin案内 | APIキー・profile・tunnel ID、名前の接尾辞とコピー可能なMCP接続情報 |
| plugin libraryのChatGPTへの追加・再読込リンク/説明 | インストール・有効化・ツール公開、OAuth・静的資格情報・接続設定・失敗と再試行 |
| ChatGPTのログイン/サイト権限を拡張導入の完了条件にする処理 | external-onlyのpair・version・永続導入proof。liveな旧versionはproofで救済しない |
| 実行ブラウザー選択専用の`browser-icons/cos.png`とCSS | Chrome / Edge / Brave / Firefoxの導入アイコン、拡張の79資産 |

Venice画面の「ブラウザー拡張を導入」と更新通知のボタンから、同じ導入DOMをdialogで開く。
コピーやフォルダーを開く操作は既存APIのまま。導入先の選択はローカル表示だけで、実行ブラウザー設定は保存しない。
ブラウザーを変えた後は「コピーしました」を解除し、openがtrueで成功したときだけ表示する。別ブラウザーへの切替後に遅れて返るopen応答でも誤表示しない。

導入の完了は、ChatGPTログインやVeniceタスク成功の証明ではない。
MCPの待受・クライアント接触・ツール呼び出しは観測値を区別して表示する。永続proofのrequestAt / toolCallAtも残す。
Setupは共有6ステップの設定完了を示す。旧ChatGPTへの追加ステップとそのinstalledAt判定は廃止する。
`bigRequest`は従来どおりlastRequestAtなので「最後のMCPリクエスト」とし、tool callに意味を変えない。

## 共通テストを継続し、廃止ケースを記録する

廃止した専用ケースは次の5件。skipやtimeout・assertの緩和ではなく、対象UIの所有者と一緒に外した。

| ファイル | 廃止したテスト名 |
| --- | --- |
| renderer-state.part1.test.ts | saves the ChatGPT browser choice from its settings control and restores it on state push |
| renderer-state.part2.test.ts | names every connector ChatGPT never called, joined in the UI language |
| renderer-state.part2.test.ts | counts a plugin ChatGPT used in an earlier run, so a restart does not reopen Setup |
| renderer-state.part2.test.ts | reports each path’s own sign-in, whatever the other browser says, and keeps a logout a logout |
| renderer-state.part3.test.ts | offers where the built-in browser minimizes to, only while it is the chosen browser, and saves the tray |

混在ケースでは旧ログイン・ブラウザー選択・廃止ステップだけを外す。external-only、version不明/旧版、pair不在・bridge停止、
永続proof・0フォルダー時の権限判定、Desktop・APIキー・profile・保存のassertは継続する。
Readyの件数は廃止ステップ分だけ7から6へ変更した。共通の資格情報ページを明示的に外部ブラウザーで開くassertは新規ファイルへ移した。
plugin UIは29ケースを維持し、ChatGPT向けリンクの期待だけを共通MCP表示・設定の期待へ置き換えた。
共通i18nの強調・翻訳除外・言語切替検査は、削除したpluginガイドの代わりにテスト所有のサンプルを使う。
`runtime-enable-and-extension`のZIP / preload / IPC / 固定release契約は維持し、旧Continueのassertだけを廃止とdialog導線のassertへ変更する。
`icon-font`テストは変更せず、使わなくなったsign-in / sign-outのCSS定義2行を除く。フォント本体は維持する。

`venice-connection-ui-retirement.test.ts`に8ケースを追加した。
ja/enの専用DOM不在と共有フォーム、旧設定の値/未設定保持、導入とログインの分離、dialogの開閉/再利用、
遅延open応答とコピー失敗の表示、共通資格情報ページの外部openを検査する。

新規コピー34キーはja/enへ登録する。他言語は既存の英語fallbackを使う。
所有者が無くなった` · {0} available in ChatGPT`の複数形を含む1キーだけ13カタログから削除し、その他の既存値は変えない。
参照中・動的な旧説明を、この作業だけで一括削除しない。

## 実行と証拠

Node 22.23.5、worktreeごとに独立した`npm ci`を用意し、そのworktreeで実行する。

```sh
npm test -- test/venice-connection-ui-retirement.test.ts test/renderer-state.part1.test.ts test/renderer-state.part2.test.ts test/renderer-state.part3.test.ts test/plugins-ui.test.ts test/renderer-i18n.test.ts test/renderer-i18n-source.test.ts test/main-texts.test.ts test/venice-setup-guide-retirement.test.ts test/venice-provider-workspace.test.ts test/venice-grant-ui.test.ts test/venice-notifications.test.ts test/venice-exec.test.ts test/venice-write-stdin.test.ts
caffeinate -i npm run verify
npm run build
npm run verify:ui -- browser-setup
npm run verify:ui -- setup-guide
npm run verify:ui -- setup-access
npm run verify:ui -- venice-workspace
```

実Electronのbackendは合成で、隔離userDataを使う。実Venice・個人用Chrome・通常版へは接続しない。
導入図のブラウザーと言語、狭幅の見出しと選択肢の分離、dialog開閉・フォルダーを開くAPI、
共通資格情報・権限・履歴・Generalを検査する。旧Setup fixtureでの表示と現行Veniceからの導線は区別する。
UI-only fixtureの検査は、実拡張のインストールや実サーバーとの通信確認を意味しない。

証拠はGit除外の`outputs/venice-connection-ui-checks/`に保持する。PNG / JSONの実在と非0サイズを確認してからPASSを出す。
実行結果と件数収支、実装commitはprogress / findingsへ追記する。
