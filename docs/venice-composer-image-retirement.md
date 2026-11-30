# 旧ChatGPTの画像生成コマンドと共通画像機能を分離する

## 対象

非表示composerに残る組み込み/image、入力先への文字列挿入、pictureRequestForフラグとsendInputのimageRequest生成だけを外す。
これはChatGPTの画像生成機能を使うためCore mentionをその1送信で外す経路で、Veniceの画像入力ではない。
実Skillとしてimageが登録されている場合の選択、普通の入力・画像添付、記録済み画像の表示・保存とCoreの画像返却は残す。
main / preload / sharedのimageRequest型・saved receiptや旧backendの既存ライブラリ契約は維持し、保存データを消す移行は行わない。

## 手順と受け入れ

参照と既存テストを確認してからrendererの所有者をcallerごと除去する。
専用のmenu / bare-imageの1ケースだけを廃止し、普通の入力が余計なimageRequestを持たない検査とactual Skillの検査は残す。
共通の承認・ツール・履歴・通知・ProjectとCore Stopは変えない。通常版・個人Chromeの操作、実送信・push / PRはしない。
新規skip、assert / timeout緩和、汎用のImage翻訳や画像CSPの削除で代用しない。

## 分離したもの・保持したもの

pictureRequestFor、typed commandの特別解釈、menuのdraft書換え、sendInput時のimageRequest生成、APP_COMMANDSのimageだけを削除した。
専用の説明1キーを全13カタログから削除し、汎用Imageや添付・保存画像の説明は残す。
未登録の/imageはrendererが勝手に削らず、既存のSkill / 入力経路へそのまま渡す。mainのSkill存在確認・拒否は既存の責務。

廃止ケースはtest/renderer-timeline.part5.test.tsの
「puts /image in front of the draft when picked from the menu, and sends nothing for a bare /image」1件だけ。
同ファイルのtyped image検査は、prefix不変・imageRequestなしと次の普通の入力に余計なflagがないことを検査する形で継続した。
専用画像生成フラグを付ける契約は廃止し、共通入力のassert / timeoutを緩める変更はない。
新規venice-composer-image-retirement.test.tsは、組み込みimageの不在1件と、/image / /prompt imageによる実Skill保持2件。
修正前に1 failed / 2 passedとなり、実装後に不在条件を満たすことを確認する。
mainのimage-request / holdout / languages、session-inputのimageRequest互換検査、rendererの画像履歴・保存・CSPとCoreのimage結果は削除しない。

## 再実行

Node22.23.5、checkoutごとの独立node_modulesと隔離userDataを使う。リポジトリ直下で次を実行する。

```sh
node node_modules/vitest/vitest.mjs run test/venice-composer-image-retirement.test.ts test/renderer-timeline.part5.test.ts test/renderer-state.part1.test.ts test/renderer-skills.test.ts test/renderer-i18n-source.test.ts test/renderer-i18n.test.ts test/image-storage-ui.test.ts test/renderer-csp.test.ts test/session-input.test.ts
npm run verify
npm run build
npm run verify:ui -- composer-ui
npm run verify:ui -- venice-workspace
```

実Electronのcomposerでは実際の/一覧を読み、Reviewが存在しPlan / imageが不在であることと、既存のファイル添付・モデル・Goal / queue / Core plan・Stop等の検査を継続する。
現行Veniceは合成backendで確認する。追加実Venice送信、通常版の操作、push / PRは行わない。

静的保持監査の比較元は0c550e67。chatの343関数中、sendTypedCommand / runSlashCommand / sendComposerの3関数だけを変更し、340関数の本文は不変。
retryPlannedInput・共通controls / process表示とStopの本文は不変。main / preload / shared・拡張・依存・CIの差分0。
13カタログは専用1キーの削除のみで、新規キー0・残存訳変更0。

## 完了時点の検証

関連9ファイル625 passed / 0 failed。typecheck / buildと実Electronのcomposer-ui / venice-workspaceは成功した。
実/一覧のReview保持、廃止Plan / image不在と、共通のファイル添付・モデル・Goal / queue / Core plan・Stopの既存検査を確認した。
標準verify全体1回は10,771 passed / 0 failed / 222 skipped、538 passed / 0 failed / 20 skippedファイル（558ファイル）。
通常群10,765 / 198とnative直列群6 / 24の合計。比較元10,769 − 専用1 ＋ 新規3 = 10,771。
全557→558ファイルの照合で説明不能な増減0・既存skip不変・テストファイル削除0。ReferenceErrorの出力0。
CJS6ファイルはこの変更の対象外で、前段の142 passed / 0 failed / 0 skippedの証拠を再利用する。
出力はGit除外のoutputs/venice-composer-image-checks/。実Electronは隔離userData・合成backendで、通常アプリや実Veniceの受け入れとは区別する。
