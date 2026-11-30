# renderer fixtureへ実DOM APIを渡す

Plan整理後の全体verifyは0 failedだったが、renderer-state.part1のpin操作がCSS is not definedをstderrへ5回出していた。
Node環境で動くjsdom fixtureが、製品コードのCSS.escapeに対応するwindow.CSSをglobalへ渡していなかったため。
同じ不足はrenderer-timelineのquote選択でNodeFilterにも発生しており、そちらは0951398bで修正済み。

renderer-state.harnessの既存global注入へ、jsdom自身のw.CSS / w.NodeFilterを追加する。
本体の例外を握り潰す、CSS.escapeをno-opへ置き換える、イベントやassertを削る対応はしない。
既存のpin 5件をすべて実行し、各操作の後に更新済みmenu buttonへfocusが戻るassertを追加した。
case数、timeout、skipは変更していない。

再実行: Node22.23.5でnode node_modules/vitest/vitest.mjs run test/renderer-state.part1.test.ts。
関連するtimeline fixtureのpin・quoteと、製品の実Electron検査は別に継続する。

## Window例外をログだけで成功させない

2つの既存fixture（renderer-state / renderer-timeline）はWindowのerror eventを保持し、各testの終了時に空であることをassertする。
setDomで独自windowを渡すstateケースも同じ対象にする。preventDefault・console抑制・例外の握り潰しは行わない。

負の対照としてtimeline fixtureのNodeFilter注入だけを一時的に外し、既存の
「keeps finished paragraphs of a streaming answer as the same nodes while it grows」をそのまま1件実行した。
本文のassertを変えず、afterEachの「No unhandled renderer window exceptions」がNodeFilter is not definedを検出して非0で失敗した。
APIはfinallyで復元し、復元の現物も再確認した。恒久的なskip化・既存test削除・assert / timeout緩和はない。
負例の121件は-tによる対象外であり、カタログやテスト定義をskipへ変更したものではない。

復元後は2 fixtureの推移的consumer全22ファイル・826ケースが826 passed / 0 failed / 0 skipped。typecheckも成功した。
最終全体verifyの同じ22ファイルと各case数が一致し、新規・廃止ケースは0。
製品コード・依存・CIの変更は0のため、未変更部分の全体0 failedとnativeの有効な証拠は再利用し、全体を安心のために重ねて実行しない。
証拠はGit除外のoutputs/venice-dom-error-guard-checks/（negative.log / negative-result.json / consumers.json / consumers.log / count-accounting.json）。

再実行はconsumers.jsonにある22ファイルをnode node_modules/vitest/vitest.mjs runへ渡す。
通常のnpm test / 標準verifyでも同じafterEachが実行され、追加の別コマンドだけに検査を隔離していない。
