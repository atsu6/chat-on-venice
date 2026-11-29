# 旧ChatGPTページ実装の廃止と共通検査の継続

## 削除するもの、残すもの

比較元は`43b7eb31`。`extension/content.js`、`fiber.js`、`chatgpt-dom.js`を削除する。
これらを再注入するbackgroundのrestore / repair、usage差し替え、ブラウザー再起動時のrevival復旧も、呼出し元と一緒に削除する。
空の互換関数や旧実装のfixtureコピーでは残さない。

ユーザーは廃止機能専用テストの整理を承認し、追加確認で混在テストの旧DOM部分だけの分離も承認した。
`app-palette.js`、`overlay.css`、共通配色の12件・in-page lookの10件は変更しない。
承認・記録・plugin台帳・kernel・履歴・通知の製品実装、通常版アプリは対象外。

## 専用13ファイルを廃止する

件数は比較元の成功した標準verifyログから取得した、パラメーター展開後の実件数。
`vitest list --json`は定義の一覧であり、`it.each`の実行件数とは異なるため集計に使わない。

| 専用ファイル | 廃止ケース数 | 廃止した機能 |
| --- | ---: | --- |
| `test/chatgpt-dom-input.test.ts` | 226 | 旧ChatGPTページのDOM・Fiber・送信・モデル／plugin UI |
| `test/branch-in-new-chat-dom.test.ts` | 8 | 旧ChatGPTページのDOM・Fiber・送信・モデル／plugin UI |
| `test/shell-compat.test.ts` | 176 | 旧ChatGPTページのDOM・Fiber・送信・モデル／plugin UI |
| `test/model-picker-state.test.ts` | 104 | 旧ChatGPTページのDOM・Fiber・送信・モデル／plugin UI |
| `test/edit-question-dom.test.ts` | 6 | 旧ChatGPTページのDOM・Fiber・送信・モデル／plugin UI |
| `test/model-catalog-workflow.test.ts` | 14 | 旧ChatGPTページのDOM・Fiber・送信・モデル／plugin UI |
| `test/content-script.test.ts` | 1093 | 旧ChatGPTページのDOM・Fiber・送信・モデル／plugin UI |
| `test/chatgpt-project-list-dom.test.ts` | 5 | 旧ChatGPTページのDOM・Fiber・送信・モデル／plugin UI |
| `test/plugin-refresh-dom.test.ts` | 85 | 旧ChatGPTページのDOM・Fiber・送信・モデル／plugin UI |
| `test/plugin-refresh-workflow.test.ts` | 77 | 旧ChatGPTページのDOM・Fiber・送信・モデル／plugin UI |
| `test/temporary-mode.test.ts` | 3 | 旧ChatGPTページのDOM・Fiber・送信・モデル／plugin UI |
| `test/fiber.test.ts` | 160 | 旧ChatGPTページのDOM・Fiber・送信・モデル／plugin UI |
| `test/conversation-load-failure.test.ts` | 2 | 旧ChatGPTページのDOM・Fiber・送信・モデル／plugin UI |
| 合計 | 1,959 | いずれもskipなし |

専用の実画面harness `verify-shell-runtime.cjs` / `verify-overwrite-layout.cjs`も廃止する。
CSSだけを使う`verify-goal-status-layout.cjs`は残す。テスト／UIの重み表から廃止ファイルだけを外す。

## 混在ファイルの検査を分離する

| ファイル | 比較元 → 今回のケース数 | 処置と継続する検査 |
| --- | ---: | --- |
| agents | 259 → 257 | 旧ChatGPT draftのwake読取り2件を廃止。Core接尾辞の共通assertは既存のcomputer命名ケースへ移し、MCP・run・worker台帳を残す |
| approval-wait | 19 → 13 | 旧DOMカード検出6件を廃止。共通承認の状態・拒否・期限・置換は同じassertで残す |
| extension | 392 → 359 | DOM adapter、旧Fiber、再注入・復旧専用の33件を廃止。残るdispatcher / storage / bridge / cookie等は変えない |
| extension-i18n | 6 → 4 | content専用のplural／fallback2件を廃止。全カタログ・placeholder整合・現行popupの検査は残す |
| user-prompt | 5 → 3 | 旧DOM表示2件を廃止。共有のUnicode・境界・厳密frame・Markdown／entity読戻しを残す |
| desktop-input-maintenance | 233 → 222 | 旧ChatGPTエラーページのrecorder再注入・backoff復旧11件だけを廃止。他のmaintenance検査は残す |
| shell-agent-roundtrip | 1 → 1 | 旧ページ実装の動的読込みを外し、合成証拠から実recorder・HTTP MCP・受領・起床・履歴・外部caller拒否の全assertを残す |
| bridge | 852 → 851 | 旧page側のredeem定数との照合1件を廃止。main側の期限と実行／拒否の検査は変えない |
| venice-chatgpt-isolation | 6 → 5 | 旧再注入関数の互換6件を廃止。不在3件・空shimなし1件・共有資産保持1件を追加 |
| continuation-marker | 19 → 19 | 共有parserの全assertを維持し、削除済みpage readerとの重複照合だけを外す |
| request-agent-ownership | 18 → 18 | DOM/Fiberによる証拠抽出は廃止。合成transport証拠を実recorderへ渡し、所属・親子関係・inbox・不明caller拒否の全assertを残す |
| plugin-refresh | 86 → 86 | 旧pageクリック実行は廃止。実claim / complete APIで同じ権限拒否・durable保存・schema・再取得禁止を検査する |

shell-agent-roundtrip / request-agent-ownership / plugin-refreshは旧ChatGPTページからのE2E検査ではなく、共通所有者の統合検査として継続する。
抽出・旧クリックに属するassertは廃止対象、共通所有者のassertは維持する。製品の判定・timeoutを緩めない。
定義一覧と復旧ケース本文はGit除外の`outputs/venice-page-retirement-checks/`に保存する。

## 件数収支

専用13ファイルの1,959件と、混在ファイルの旧機能63件、計2,022件を廃止し、不在回帰を5件追加する。
最終全体実行で確認した成功件数の収支は **13,136 − 2,022 ＋ 5 = 11,119**。skipは218のまま。
成功ファイルは545から13減って532、skipファイルは20のまま。最終実行の結果はfindingsに記録する。

## この単位で残したものと後続作業

この単位では共有palette / stylesheet、既存カタログのcontent翻訳、休止中の旧dispatcherを残した。
後続の`venice-goal-catalog-retirement.md`でcontent翻訳と独立した旧Goal 3 RPCを整理する。
settings / journalとdurable互換は引き続き所有境界の確認対象で、保存設定や履歴を消さない。
