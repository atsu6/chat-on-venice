# 旧ChatGPTポップアップの廃止範囲

## 何を残し、何を廃止したか

2026-11-29、ユーザーが廃止機能専用テストの整理を承認した。比較元は`ba3521c2`。
`extension/popup.html`と`popup.js`を削除し、録画・ChatGPT配送状況・明示pair・cookie転送・Overwrite操作を廃止した。
配色・変更競合・OSテーマ追従・整数ピクセル調整は`popup-shell.js`へ抽出し、Veniceの実popupで使う。
共通の12件のappearanceテスト、10件のin-page look、manifest/i18n・fallback・サイズ検査は維持する。
各言語の`popup_`名前空間だけを削除し、13カタログと他の全キー・値・書式は残す。
共有ブラウザーhostのactionは、固定ファイル名ではなく読込済みmanifestのdefault_popupに従う。

## 廃止した15ケース

| ファイル | ケース | 廃止理由 |
| --- | --- | --- |
| `test/extension-i18n.test.ts` | names the fallback label after a colon in every language, never inside a clause | 削除したpopup専用翻訳 |
| `test/extension-i18n.test.ts` | names the app's Open extension folder button as the app shows it in each language | 削除したpopup専用翻訳 |
| `test/extension-popup.test.ts` | reports only app reachability from compatible health and pairing | 旧ChatGPT録画・配送・pair・cookie転送UI |
| `test/extension-popup.test.ts` | requests cookie permission from the transfer click and reports denial without sending a session | 旧ChatGPT録画・配送・pair・cookie転送UI |
| `test/extension-popup.test.ts` | explains manual mismatch recovery with both versions | 旧ChatGPT録画・配送・pair・cookie転送UI |
| `test/extension-popup.test.ts` | requires this chat session receipt before claiming delivery even with global delivery success | 旧ChatGPT録画・配送・pair・cookie転送UI |
| `test/extension-popup.test.ts` | distinguishes queued, received, owner confirmed and recorded tool activity for the current ID | 旧ChatGPT録画・配送・pair・cookie転送UI |
| `test/extension-popup.test.ts` | keeps blocked delivery distinct from network unreachability and requires pairing too | 旧ChatGPT録画・配送・pair・cookie転送UI |
| `test/extension-popup.test.ts` | says a ChatGPT page that is not a chat (a Dot, the library) is not followed, instead of waiting for a first message | 旧ChatGPT録画・配送・pair・cookie転送UI |
| `test/extension-popup.test.ts` | marks the recording, chat, request and app rows as not applicable on a Dot page, and as a new chat at the start page | 旧ChatGPT録画・配送・pair・cookie転送UI |
| `test/extension-popup.test.ts` | enables Try again again when the pairing call fails | 旧ChatGPT録画・配送・pair・cookie転送UI |
| `test/extension-popup.test.ts` | names a fallback attribution in the language current when it is painted | 旧ChatGPT録画・配送・pair・cookie転送UI |
| `test/extension-popup.test.ts` | shows a dash for page sends the page did not report | 旧ChatGPT録画・配送・pair・cookie転送UI |
| `test/extension-popup.test.ts` | shows a dash for queue counts the worker could not read | 旧ChatGPT録画・配送・pair・cookie転送UI |
| `test/extension.test.ts` | ships Overwrite on by default and exposes one persistent toggle that refreshes immediately | 削除したOverwrite / timeトグルUI |

## 検査の継続と新しい受け入れ

- `extension-popup.test.ts`: 15件から11件。共通3件を維持し、ja/enでの表示、英語fallback、status専用、例外後の再確認、重複click抑止等へ8件を追加した。
- `extension-i18n.test.ts`: 8件から6件。削除popup専用2件を廃止し、pluralの最低件数ではなく残るcontentの全10キーを厳密一致で検査する。
- `extension.test.ts`: Overwrite操作UIの1件だけを廃止。他のbridge / 録画・配送 / browser-control検査は変えない。
- `extension-action-popup.test.ts`: 新規5件。manifest指定ページと、未指定・自拡張以外を開かないことを検査する。
- `venice-popup-retirement.test.ts`: 新規3件。削除済みファイル、共有依存、全カタログ、Firefoxの実stageを検査する。
- 既存3件の維持と新規16件、専用15件の廃止で、全体テストの期待差分は+1。skipやtimeoutは変更しない。
- `verify-cos-sign-in.cjs`は旧popupの英語・ポルトガル語2画面だけを廃止し、browser host側の残る検査は保持する。
- macOSパッケージから旧2ファイルが消え、新popupと共有helperが存在すること、既存のnative runtime smokeを確認する。
- 既存の安定ディレクトリへの更新で旧2ファイルが消え、ディレクトリinodeが維持されることも合成データで確認する。

## 次の削除単位

content / fiber / ChatGPT DOMと再注入所有者は第四段階で削除済み。台帳と共通検査の継続先は`venice-page-retirement.md`。
共有palette / stylesheetと、休止中の旧background dispatcher・durable互換はまだ残している。
共通のbrowser-control / 承認 / kernel / 履歴 / 通知から切り分けて順に削除する。
通常版アプリ、提出済みPR、push・公開条件はこの整理の対象外。
