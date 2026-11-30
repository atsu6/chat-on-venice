# 旧会話スタイル編集UIと共通Core instructionの分離

## UIだけを削除し、Coreの保存データを残す

Veniceで非表示だったPersonality / Writing style編集UIを、専用の保存・描画・listener・CSSと一緒に削除する。
保存済みui.chatPersonality / ui.chatWritingStyleはCore MCPのserverInstructionsでも使うため、削除・初期化・OFF化しない。
共有設定の保存では欠落・undefined・空文字・カスタム文を区別し、既存値を再正規化しない。

共有のsrc/shared/chat-style.ts、mainのconfig / IPC、MCPのcoding-instructions / instructionsとそのテストは残す。
MCPの初期化で案内を返すことと、クライアントがモデルへ全文を渡すことは別。VeniceのUI送信やモデル設定へ転用しない。
比較元はef7cfc85。ローカルProject・資格情報・権限・承認・ツール・履歴・通知・Core Stopは維持する。

## 編集範囲

rendererのindex / main / chat / provider-workspaceと専用CSS・localeが対象。
旧style専用の4ケースだけを廃止し、共有dirty-field / 検索 / control wiringのassertは現存の共有コントロールで継続する。
全廃止ケースと継続検査は下記を参照。
通常版・個人Chromeは操作しない。依存・CI・main / preload / shared・拡張は変更しない。実Venice送信・push / PRは行わない。


## Coreとの所有境界

- `src/main/mcp/tools.ts`はserver生成時に`serverInstructions(ctx, surface)`を渡す。
- `src/main/mcp/instructions.ts`のCore経路は、保存されたui.chatPersonality / ui.chatWritingStyleを`codingInstructions`へ渡す。
- `src/main/mcp/coding-instructions.ts`は未設定を既定文、空文字をその節の省略、カスタム文をその節の置換として扱う。
- `src/main/session/prompt.ts`の旧送信側も同じinstruction生成器を使うが、この共有生成器を旧rendererと一緒には消さない。

したがって削除対象はrendererのDOM10 ID・textarea2個・編集listener・保存時の再計算と専用表示だけ。
共通Coreの生成器・config / IPCの更新経路・schema・既定文と、その既存テストは変更しない。
編集UIをVeniceのモデル設定へ転用せず、保存値を触らない共有設定の保存だけを続ける。

## 混在テストを維持する

| 旧参照 | 継続する検査 |
| --- | --- |
| focused chatPersonality textarea | commandAllowlistRulesの未保存draft・focus保持。selection rangeも追加で検査。コマンドは実行しない |
| Settings検索の閉じたstyle editor | 共有API key fieldを明示的にhiddenにしたfixtureで検索から除外し、検査後に元へ戻す |
| ⌘Kのwriting style / style検索 | 記録容量へ移し、chat / setting順序・矢印キー往復・dialogが閉じた後のfocus・actionの可否を維持 |
| provider別のstyle UI非表示 | 削除したDOMの不在。composer休止・Venice導線・履歴・共有設定と検索のassertは維持 |
| 実Electronのstyle editor非表示 | 10 IDと旧専用wrapperの不在、共有保存で合成Core personalityと空writing styleが不変 |

## 廃止した4ケース

旧renderer編集UIだけの専用ケース。共通backend・Core instruction・config / IPCの検査は削除しない。

| ファイル | テスト名 |
| --- | --- |
| `test/renderer-state.part3.test.ts` | saves Personality and Writing style from their editors: own text, left out when empty, default again on Restore (#1856) |
| `test/renderer-state.part3.test.ts` | says a chat style was restored only when that save went through (#1856, CodeRabbit) |
| `test/renderer-state.part3.test.ts` | keeps a chat style editor open with the typed text when its save is refused, and closes it once saved (#1856, CodeRabbit) |
| `test/renderer-state.part3.test.ts` | closes a chat style editor when its text was stored although a later step of that save failed (#1856, CodeRabbit) |

新規`venice-chat-style-retirement.test.ts`は6ケース。
英語・日本語のDOM不在と共通管理への導線2件、共有保存におけるキー欠落・明示undefined・空文字・カスタム文の保持4件を検査する。
共通の資格情報・権限・Goal / compaction保存も同じassertで確認する。新規skip・assert / timeout緩和はない。

## 翻訳と静的保持の監査

専用14キーを全13カタログから削除した。追加キー0、残存キーの既存訳変更0。
Coreのprompt内部にある英語のPersonality / Writing style見出しは翻訳カタログではなく共有instruction本文で、そのまま残す。
Edit prompt / Close prompt / Restore defaultは汎用語彙としてカタログへ残す。
UI見出しのTools説明には既存の「どのチャットがこのコンピューターのツールを使えるか」を使い、provider独自の上書き処理をなくした。

mainは89→88関数でchatStyleDraftを削除、save / applyだけ変更し86関数の本文は不変。
chatは353→352関数でwireChatStylesを削除、initChatだけ変更し351関数は不変。
id付きinput / select / textareaは106→104、残存開始タグ変更と追加controlは0。
src/main / src/preload / src/shared・拡張・依存・CIの差分は0。Health整列の既知UI課題は今回の変更対象ではない。

## 初期の失敗を切り分ける

- 新規6ケースのfail-firstは4 failed / 2 passed。旧DOMと、共有保存が欠落keyを作る／カスタム文を再trimする現状を捉えた。
- 初回対象6ファイルは183 passed / 2 failed。失敗はrenderer-state.part1の⌘K混在テスト2件で、旧style検索語を使っていたため。
  判定を保持して記録容量へ移し、再実行4ファイル168件はすべて成功した。原因調査のための全体反復はしていない。

## 再実行

Node 22.23.5。worktreeごとに独立した`npm ci`を実行し、依存ディレクトリを共有しない。
worktreeを実行ディレクトリにする。正本のチェックアウトは`/Users/atsu/chat-on-venice`。

```sh
npm test -- test/venice-chat-style-retirement.test.ts test/renderer-state.part1.test.ts test/renderer-state.part3.test.ts test/renderer-layout.test.ts test/venice-provider-workspace.test.ts test/coding-instructions.test.ts
npm test -- test/renderer-state.part1.test.ts test/renderer-i18n-source.test.ts test/renderer-i18n.test.ts test/main-texts.test.ts
caffeinate -i npm run verify
npm run build
npm run verify:ui -- venice-workspace
npm run verify:ui -- accessibility
npm run verify:ui -- settings-search
```

実Electronは隔離userData・合成backendを使う。en / ja・1280px / 800pxで旧DOMの不在と、共有キー・checkout管理、履歴・設定・検索を確認する。
Core instruction値は合成文字列だけで、Veniceへ送信しない。通常版と個人Chromeは操作しない。
ログとPNG / JSON、retired-cases / catalog-audit / preservation-audit / count-accountingはGit除外の`outputs/venice-chat-style-checks/`へ保存する。
基準は親10,785件から専用4件廃止・新規6件追加。最終全体logの全ファイルを照合する。


## 最終結果

- 標準verifyは全体1回、**10,787 passed / 0 failed / 222 skipped、536 passed / 0 failed / 20 skippedファイル**（556ファイル）。
  通常群10,781 / 198、native直列群6 / 24の合計。10,785 − 4 ＋ 6 = 10,787。
  親555→556ファイルの全件照合で説明不能な増減0、ファイル削除0、skip不変。
- 通常npm test入口のCJSは別集計で142 passed / 0 failed / 0 skipped。typecheck / build、privacy / notices / native source metadata / ripgrepも成功。
- 実Electronのvenice-workspace / accessibility / settings-searchが成功。ja/en・1280px / 800pxで共有管理と旧UI不在を確認した。
  実rendererの共有保存で合成Core personalityと空writing styleを保持し、異なるproviderへの送信を開始しない。
- PNG23枚と結果JSON2件はすべて存在・非0サイズ。実画像を開き、共有Toolsの既存構成・日本語の折返しとcheckout操作を確認した。
- 通常版・個人Chromeは未操作。常用開発版の受け入れ、パッケージ生成、Windows / Linux実機と実Venice送信は未実施。
  既知のHealth整列課題は前段の記録を引き継ぎ、今回は再検証・修正していない。push / PRなし。
