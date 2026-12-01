# GitHub掲載情報 — Chat On Venice

対象は **atsu6/chat-on-venice**。2026-12-01に利用者の承認を受け、下記Aboutの説明だけを掲載済みです。
WebsiteとTopicsは候補のまま、未変更です。
Chat On Steroidsの公開リポジトリや既存PRは対象外です。

## Aboutの説明（英語、掲載済み）

```text
A Venice browser workspace for local files, commands and read-only desktop observations, with native approval and history.
```

`package.json`のdescriptionと同じ文面です。

### 日本語で掲載する場合

```text
Veniceからローカルファイルの読み書き・検索・コマンド実行・画面の読み取りを行う開発用ワークスペース。許可と履歴はデスクトップアプリで管理。
```

## Website候補

[このリポジトリのREADME](https://github.com/atsu6/chat-on-venice#readme)。独立した製品サイトは案内しません。
ここでのWebsiteはGitHubのAbout欄です。package.jsonのhomepageや自動更新先の変更ではありません。

## Topics候補

`venice-ai` · `electron` · `typescript` · `browser-extension` · `local-tools` · `developer-tools` · `macos` · `human-in-the-loop`

## 紹介文で揃えること

- Chat On Steroidsを基に開発した独立プロジェクトで、Venice／Chat On Steroidsの公式リリースではない。元のLICENSEと貢献者のクレジットを維持する。
- 現在はmacOS開発プレビュー。Windows／Linuxの接続実装はあるが、実機受け入れは未完了。
- Desktopは読み取り専用。コマンドはフォルダー内に隔離されず、許可したデータはVeniceへ送信され得る。
- Goal／worker、attestation直接送信、恒久無料、安定版の全OS対応は宣伝しない。
- 元プロジェクトの配布物をChat On Veniceのダウンロード先にしない。

掲載・push・GitHub設定変更を行う際は、対象リポジトリと公開内容を日本語で確認してから実行します。

## ソース公開と自動配布

- ソースとREADMEの反映先は、このリポジトリの`main`。開発ブランチも同じHEADへ通常のfast-forwardで更新する。
- GitHubの実値は`isFork: false`、`parent: null`。リポジトリの削除・作り直しや履歴の切断は不要。
- `main`へのpushでインストーラーを自動公開する既存のCanaryは、利用者の承認によりGitHub側で無効化した（`disabled_manually`）。CIは`active`のまま。workflowファイル・push条件は変更していない。
- 今回はソース公開のみ。インストーラー、Release、タグ、PRを作らず、Chat On Steroidsの公開リポジトリや既存PR用ブランチも変更しない。
