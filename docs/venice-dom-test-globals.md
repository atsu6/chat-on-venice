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
