<p align="center"><img src="artwork/app-icon-source.svg" width="80" height="80" alt="Chat On Veniceのferroマーク" /></p>

<h1 align="center">Chat On Venice</h1>
<p align="center"><strong>Veniceで指示。手元のファイルとツールで作業。</strong></p>
<p align="center">macOS向け開発プレビュー。許可・履歴・停止を、デスクトップアプリで管理します。</p>
<p align="center"><a href="README.md">English</a> · <a href="docs/venice-getting-started.md">はじめ方</a> · <a href="docs/README.md">ドキュメント</a> · <a href="docs/venice-progress.md">ロードマップ</a></p>

Chat On Veniceは、Veniceの会話からローカルファイルを読み、検索・編集し、コマンドを実行するためのアプリです。
ブラウザーの**Chat On Veniceパネル**で指示し、Electronアプリで許可を選び、実際のツール結果を確認します。

[Chat On Steroids](https://github.com/totec448-spec/chat-on-steroids)を基に開発した独立プロジェクトです。送信先はVeniceのWeb画面で、旧ChatGPT送信・Goal・workerの専用UIは整理済みです。

![実Electronの使い方ガイド](docs/images/venice-quick-start-ja.png)

*実際のrendererを合成データで表示した画面です。個人ファイルや実Veniceの会話は含みません。*

## ブラウザーとアプリの役割

**Veniceのページ内パネル**：指示を入力し、ツールのステップ・差分・コマンド出力・最終回答を確認します。

**デスクトップアプリ**：許可フォルダーと権限を選び、履歴を確認し、タスクのローカルアクセスを取り消します。Webパネルが反応しないときも、アプリ側から取り消せます。

## できること

- **読む・探す**：許可フォルダー内のファイルを読み、該当行を検索。
- **編集する**：`apply_patch`で作成・編集し、差分をパネルに表示。
- **コマンドを動かす**：stdout/stderr分離、出力上限、stdin入力、結果poll、run単位のプロセス停止。
- **画面を読む**：UI要素の文字とPNGを使った画面認識。Venice向けにはクリック・文字入力を公開しません。
- **振り返る**：指示・実行・結果・停止理由を保存し、再起動後も履歴を確認。
- **許可を管理する**：読み取り・書き込み・コマンド・画面の権限を分け、アプリ側から1件ずつ失効。

macOSは基本経路の総合検証、通知バナー／クリック、パッケージ起動まで確認済みです。実Veniceによる合成画面の認識も成功しました。
Windows／Linuxは接続実装と合成テストまでで、実機受け入れは機材待ちです。自然画像・別モデル・無人長時間の成績は未測定です。[検証の範囲 →](docs/venice-regression-20261201.md)

## 開発版を始める

macOSのソースcheckout向けです。パッケージの最低要件は**macOS 13 Ventura以上**です。Node **22.23.5**を使用します（Voltaで固定）。各checkout／worktreeで独立した`node_modules`が必要です。

```sh
npm ci
npm run rg
CLF_BRIDGE_PORTS=8766 npm run dev -- -- --user-data-dir="$PWD/outputs/dev-runtime"
```

既に開発版が動いている場合は二重起動しないでください。専用userDataとポートで、起動中の通常版CoSと分離します。
パッケージのproductName／appIdは互換性のため据え置きなので、パッケージ版は別アプリIDによる併存ではありません。

1. アプリの**ブラウザー拡張を導入**から、このcheckoutの`extension/`を拡張として読み込む。フォルダーをWebページとして開く操作ではありません。
2. 拡張ポップアップの接続先ポートと、アプリの**ローカル接続の待受ポート**を照合。
3. **Veniceを開く**からログインし、通常のチャット入力欄ではなく**Chat On Veniceのパネル**を使う。
4. 最初は合成フォルダーの読み取りだけを許可。書き込み・コマンド・画面は別に許可するまでOFF。
5. 終了後はパネルの**Stop**、またはアプリの**ローカルの許可 → ローカルアクセスを取り消す**で失効させる。

Web画面経由の送信にOpenAI APIキー・公開トンネル・Venice APIキーは不要です。モデルは自分のVeniceアカウントで利用できるものを選び、利用枠や費用を確認してください。画像には画像対応モデルが必要です。
画面読み取り用のOS権限・native helperと、最初の合成タスクは[はじめ方](docs/venice-getting-started.md)を参照してください。

## 許可と送信されるデータ

| 許可 | 範囲 |
| --- | --- |
| 読む・探す | runで許可したroot内。pathとsymlinkも検査。 |
| 書き込み | root内のpatchを別に許可。 |
| コマンド | 別に許可。あなたの権限で動き、**選択フォルダー内には隔離されません**。外のファイルやネットワークにもアクセス可能。 |
| 画面 | 別の同意とOS権限が必要。読み取り専用。フォルダー外にあるアプリの画面画像・UI文字が含まれ得ます。 |

許可したファイルの内容・パス・ツール結果・選択した画像はVeniceへ送信され得ます。履歴をローカル保存することと、データがPCの外へ出ないことは別です。最初は合成データを使ってください。

取り消しは、新しいローカル呼出しを拒否し、所有コマンドを終了します。Venice側の生成停止や適用済み編集の巻き戻しではありません。[許可管理の使い方 →](docs/venice-local-access.md)

## パッケージの注意点

macOSの成果物はad-hoc署名で整合性を保つもので、**Developer ID署名・notarizationはありません**。productName／appIdと配布metadataは元の値を保っています。通常版CoSとは別IDのアプリとして扱わないでください。

Linuxの既存AppImage launcherは、ホストでunprivileged user namespacesが無効な場合に`--no-sandbox`を付けることがあります。このfallbackはChromiumのrenderer隔離を弱めます。許可フォルダーがプロセスのsandboxになるわけではありません。Linux実機受け入れは未完了です。[継承した制約 →](SECURITY.md#expected-limitations)

## 開発と現在地

```sh
npm test
npm run typecheck
npm run build
npm run verify:ui -- venice-workspace
```

UI検査は専用Electronと合成backendを使い、実Veniceには送信しません。
ソースのversionは**2.1.55**のまま、Chat On Steroids 2.1.56／2.1.57の共通修正を選択的に取り込んでいます。両リリース全体の移植ではありません。[ロードマップ →](docs/venice-progress.md)

attestation付きの直接送信は**保留**です。現在動いているWeb画面経由の送信に必須ではありません。[状態と理由 →](docs/venice-attestation-status.md)

## 元になったソフトウェア

Electronシェル・ツール・承認・記録・通知は[Chat On Steroids](https://github.com/totec448-spec/chat-on-steroids)と[貢献者](CONTRIBUTORS.md)の成果を基にしています。[MITライセンス](LICENSE)。

VeniceやChat On Steroidsの公式リリースではありません。自分が扱う権限を持つファイル・アカウントを使い、サービスの利用条件に従ってください。拒否や警告が出た経路は止め、別経路で制限を回避しないでください。
