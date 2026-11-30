# 旧ChatGPT用Setup画像ガイドの整理

比較元は`a179e9da`。Veniceでは非表示だったChatGPT / OpenAIの画像ガイドと、専用の拡大表示・承認説明を削除する。
共通の資格情報・権限管理と現行Venice画面はそのまま維持する。

## 削除したものと、残す責務

| 削除対象 | 維持する責務 |
| --- | --- |
| setup-guide.ts / tool-approval.tsとmain.tsのimport / init | 共通main初期化・APIキー保存・tunnel profile・権限・通知 |
| signin / external-browser / tunnel / key / pluginの画像ホストと拡大dialog | 資格情報フォーム、共有の言語選択、optional Desktopの開閉・保存値 |
| ChatGPT / OpenAIページ画像・manifest、専用の画像取得スクリプト | ブラウザー拡張の導入図・manifestとextension-pictures / setup-browser |
| 専用ガイドのCSS、空になったpluginMoves / step-side | phase-number・導入手順の番号・共通permission / dialog / fieldのCSS |
| 旧ChatGPTの承認案内 | Venice grantのread / write / shell承認、CoreプロセスStop |

画像34個とmanifest1個、計35ファイル・1,365,242 bytesを削除した。生成元は旧画像専用の`capture-setup-pages.mjs`なので一緒に削除する。
旧ローカルacknowledgementや資格情報を削除する移行は追加しない。画像と同名のcos-browser-sign-inページのJS / CSSは、共通ブラウザーの別entryなので維持する。Electronのsrc/main / preload、configとIPCの契約も変更しない。

renderer/main.tsはimport / initの2行削除だけ。92関数の本文は不変で、HTMLのinput / select / textarea全156個も親と一致する。
削除したIDは画像専用pluginMovesだけ。Setupのフォーム・profile・権限とconnector cardは残す。
ブラウザー導入用の78画像とmanifestの計79ファイルも親とbyte一致する。
現行Veniceの履歴・Tools & access・通知、ローカルProjectとCore exec / stdin / poll / Stopの所有者は変更しない。

## 翻訳は専用19キーだけを削除する

全13カタログから同じ19キーを削除した（247エントリー）。他のキー・値を変えず、言語選択と既存の英語fallbackを維持する。
候補は削除したmoduleの文字列から集め、残る製品src / extensionのASTとraw参照を確認した。
Review extensionは残るブラウザー導入UIが参照するので維持する。Close / Got it等の汎用短文も対象外。

- Setup screenshot
- Enlarge image
- Example of a ChatGPT tool approval prompt
- ChatGPT tool approval
- One last step in ChatGPT
- If the first tool call pauses, check its approval prompt.
- Pick your ChatGPT workspace
- Copy the tunnel ID
- Pick your project
- Paste the name exactly
- Green dot: the app is connected
- Picture {0} of {1}
- {0}: {1} and {2}
- {0}, then your tunnel ID
- {0}, then {1}
- Where the plugin offers permissions: allow all tools
- First tool call: allow it, always for this plugin
- Review the action, then allow it, always for this plugin.
- This is separate from the plugin’s permissions, and this reminder does not approve a tool call.

## 専用検査と共有検査を分ける

- renderer-state.part2の画像・provider表示専用2ケースとtool-approval-notice専用ファイル2ケース、計4ケースを廃止した。
- 混在するoptional Desktop検査は、開閉・connector表示・state push後の開状態・無保存を維持する。旧画像だけを外し、同じcredential inputのnode / 値が保持される検査を継続する。
- 他のrenderer-state.part2の53定義は本文同一。新規skip、共通assert / timeoutの緩和は行わない。
- 新規はja/enのガイド不在・共有フォーム保持2件、既存APIキー保存entryとprofile所有者1件、専用資産不在と導入図保持1件、計4ケース。
  APIキーの試験は合成文字列とmock backendだけを使い、実資格情報を読まない。

廃止したケース:

### test/renderer-state.part2.test.ts

- shows ChatGPT's own screens and words in the app's language, and the Platform's English ones
- names ChatGPT's sign-in button by the label ChatGPT shows in the app's language

### test/tool-approval-notice.test.ts

- keeps the real reminder in the ChatGPT step of Setup and only shows once after acknowledgement
- does not require local storage and never uses a browser or approval action

## 実Electronの継続検査

既存の`verify-setup-guide.cjs`という入口は残し、共有headerの25 layout・空の必須fieldの表示・native keyboardによる言語選択と保存・optional Desktopの開閉を継続する。
廃止したcarousel / 専用画像のdecode・枠・pin・拡大modalだけを外す。旧PNGのmetadata検査は対象資産が無くなったため廃止した。
`verify-browser-setup.cjs`も同じbrowser moduleと導入図を検査する。両方ともPNG / JSONの実在・非0サイズを検査後にPASSを出す。
`verify-venice-workspace.cjs`は変更せず、現行Veniceの履歴・Tools & access・Generalと旧設定値の保持を検査する。
いずれも隔離userData・合成backendまたはUI-only fixtureで、通常版・個人用Chrome・実Veniceには接続しない。

Node 22.23.5、各worktreeに独立したnpm ciを用意する。

```sh
npm test -- test/venice-setup-guide-retirement.test.ts test/renderer-state.part1.test.ts test/renderer-state.part2.test.ts test/renderer-state.part3.test.ts test/renderer-i18n.test.ts test/renderer-i18n-source.test.ts test/main-texts.test.ts test/venice-provider-workspace.test.ts test/venice-grant-ui.test.ts test/venice-notifications.test.ts test/venice-exec.test.ts test/venice-write-stdin.test.ts
caffeinate -i npm run verify
npm run build
npm run verify:ui -- setup-guide
npm run verify:ui -- browser-setup
npm run verify:ui -- venice-workspace
```

確認済みPNG37枚・結果JSON3件と、全ログ・source / 件数監査はGit除外の`outputs/venice-setup-guide-checks/`へ保持する。
現行Venice画面の受け入れと、旧互換Setupをfixtureで強制表示する検査は区別する。
狭幅の旧browser headerには文字の重なりが残る。Veniceではこの経路は非表示であり、今回のガイド削除と別の残件として保持する。

## 残る接続案内の境界

非表示のSetup本体とブラウザー選択には、旧ChatGPTの接続案内と共通profile / APIキー・拡張導入が混在するため、今回はそのフォームや制御を削除しない。
次は専用の接続・ブラウザー選択の参照所有者を、残す資格情報・権限・拡張導入から切り分ける。
