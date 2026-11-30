# Generalの旧送信設定とcomposerツアーの整理

比較元は`41d7ca7b`。Generalには、現在のVenice UIから実行できないChatGPT送信の設定が残っていた。
今回はその5設定と、廃止したcomposerを起点にする初回ツアーを所有者ごと削除する。
既存の配色・余白・コントロールを維持し、共通設定を見つけやすいGeneralのまま、無効な選択肢を除く。

## 削除する設定と、維持する値

| 削除するUI | 削除する参照元 | 維持する責務 |
| --- | --- | --- |
| followUp / enterSends | 初期hint、apply、saveのDOM読取、change listener | 保存済みui値と未設定の区別、共通shortcut helper / dialog |
| playfulContinue / mentionCore / mentionPlugins | apply、saveのDOM読取、change listener | config・backup・main / IPCの既存ライブラリ契約 |
| Tour / takeTour / tourOffer / tourCard / tourRing | tour.ts、import / init、readyStartのoffer、replay frame、専用CSS | ローカルProject・Review・履歴の本体、readyStartの画面遷移 |

`save()`の既存`...previous.ui`を使い、廃止した5値はDOMから再計算しない。AppStateで未設定ならrendererのpatchへ既定値を追加せず、既存のfalse / true / queueもそのまま保持する。
`tourDone`も保存値とIPCは残し、rendererから新たなmarkTourDoneを呼ばない。設定の削除・リセット・移行は追加しない。

Follow new output、Show message times、完了通知・音・スマホ通知・quiet hours、省電力、privacy、control API、Tools & accessを維持する。
現行Generalの説明3個をja/enへ登録する。13カタログと英語fallbackは維持し、Generalの旧ChatGPT説明を現行のタイムライン・通知へ合わせる。
Electronのsrc/main / preload、grant・kernel・Core exec / stdin / poll / Stop、ローカルProject、履歴・通知の所有者は変更しない。

## 翻訳は参照元の削除後に整理する

削除したmarkupとsourceから候補を集め、残る製品src / extensionのraw参照とAST文字列参照を照合した。
23キーを全13カタログから削除する（299エントリー）。ja/enの追加はGeneral説明3個ずつ。
他のキー・値が変わらないことは、各辞書を「親−対象23キー＋該当3キー」で比較する。
汎用の`No thanks`や、参照中の短いラベルは残す。

対象キー:

- What you see while ChatGPT answers, and what your messages carry.
- Stay at the end of the chat while answers grow, here and on ChatGPT. Scrolling up pauses it.
- Mention Chat On Steroids Core
- Makes sure ChatGPT can use this app in every chat. Turn it off if ChatGPT starts plain questions with an unneeded tool call. Workers, Goal, Loop and Continue always keep the mention.
- Messages during a running turn
- What a message you send while ChatGPT works does by default. {0} sends it the other way.
- Join the running turn
- Wait until the turn ends
- A notification when a chat's answer is done while this window is in the background. Workers and chats with Goal or Loop on don't notify.
- Send messages with
- Which key sends what you type. With {0}, Enter starts a new line.
- Playful asides in automatic Continue
- Add a random fun fact or meme joke to each automatic Continue, marked for the model to ignore.
- Mention Plugins instead of Core
- Ordinary messages the app sends mention Chat On Steroids Plugins. Goal, Loop, workers and recovery always mention Core. Messages you send in ChatGPT itself are unchanged.
- A one-minute look at the composer, projects and Review.
- New here? Take a 1-minute tour.
- Skip tour
- Take the tour again
- A project is a folder you approve, and its chats start there.
- This panel holds Review, with every change ChatGPT made to your files.
- Write your task here, and pick Normal, Plan or Goal for how ChatGPT works on it.
- The tour choice couldn't be saved, so it may be offered again.

## 混在テストの共有条件は継続する

- renderer-state.part2のGeneral所属検査は、旧playfulContinue / mentionCoreだけを外す。followOutput、playfulStatus、privacy、developerMode、control APIの所属と、実保存のassertは維持する。
- renderer-shortcutsはMac / Windows、ドイツ語・フランス語の組合せを維持する。フランス語は旧hintを介さず、同じprimaryShiftShortcut / Enter訳を直接比較する。
  削除したhintのHTML / main登録検査だけを外す。共通shortcut moduleとdialogはそのまま検査する。
- 初期化だけで設定保存やmarkTourDoneを発行しないこと、ja/enのUI / Settings検索に旧設定が残らないことを追加する。
- 未設定／保存済みの2通りでstate push後に共有設定を保存し、5設定とtourDoneの値・own-propertyの有無を比較する。

renderer/main.tsの89関数、renderer-state.part2の55定義・part3の75定義、shortcutsの1定義は親と本文同一。
renderer/main.tsの変更関数はshowTab / save / applyだけで、他は専用初期化の削除。新しい代替関数・停止flagは作らない。
共通assert / timeoutの緩和や新規skipは追加しない。

## 廃止した専用ケース

旧Generalの2ケース・ツアー統合3ケースと専用ファイル10ケース、計15ケースを廃止する。新規回帰は4ケース。

### test/renderer-state.part3.test.ts

- offers the follow-up behavior, starting at joining the running turn, and saves waiting
- offers the tour after Setup only while it was never taken, and replays it from Settings
- cancels a tour replay that has not started yet when the person leaves the chat screen
- offers the tour no second time in this window once answered, and says when that answer could not be saved
- offers which key sends, starting at Enter, and saves Cmd/Ctrl+Enter

### test/renderer-tour.test.ts

- offers the tour without starting it, and No thanks is final
- walks three steps beside the real controls, one sentence each, and ends in the composer
- goes back and forth with the keys, Escape skips, and nothing is clicked or sent
- leaves out a step whose control is not on screen (a collapsed sidebar)
- leaves out a control hidden by style or outside the window, and leaves the composer's keys alone
- drops a later step hidden by a resize while the current step stays, and Next skips a control that left
- counts only the steps still on screen after Next skips one that left without a resize
- drops the current step when its control left without a resize, going back or forth
- ends quietly when the person leaves the chat screen, without counting that as Skip or Done (CodeRabbit)
- rounds the ring around each control like the control itself, so the corners stay parallel (2.1.47 round)

## 再実行と画面確認

Node 22.23.5、worktreeごとに独立したnpm ciを使う。通常版・個人用Chrome・実Venice送信を検査対象にしない。

```sh
npm test -- test/venice-general-retirement.test.ts test/renderer-state.part2.test.ts test/renderer-state.part3.test.ts test/renderer-shortcuts.test.ts test/renderer-shortcuts-dialog.test.ts test/renderer-i18n.test.ts test/renderer-i18n-source.test.ts test/main-texts.test.ts test/venice-provider-workspace.test.ts test/venice-notifications.test.ts test/venice-exec.test.ts test/venice-write-stdin.test.ts
caffeinate -i npm run verify
npm run build
npm run verify:ui -- venice-workspace
```

既存の実Electron検査へGeneralの英語／日本語、1280 / 800pxの画面と、共有設定の保存・旧6値の維持を追加する。
履歴・Tools & access・Venice導線・旧送信の未呼出しの既存assertも残す。PNG5件と結果JSONの実在・非0サイズを確認した後にPASSを出す。
これは隔離userData・合成backendでのproduction renderer検査。常用開発アプリへ反映した実機受け入れとは区別する。
証拠はGit除外の`outputs/venice-general-tour-checks/`へ保持し、最終件数とcommitはfindings / progressに記録する。

## 残るSetupは別の所有境界

非表示のSetup wizardにはAPI key / tunnel profile・共通権限・plugin管理の参照が混在しているため、今回まとめて削除しない。
setup-guide / setup-browserの画像・ガイドや残る専用設定は、共通credential保存・外部MCP管理から分離してから整理する。
翻訳だけを先に消さず、保存値と共通のローカルProject・承認・ツール・履歴・通知・Core Stopを維持する。
