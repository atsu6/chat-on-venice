# Healthの数値を上下に整列する

## 既存の実ピクセル失敗をCSSで直す

前段の隔離した比較元・候補の両方で、dark / lightのHealth figuresは上17.1015625px・下14.4921875pxだった。
差2.609375pxは既存native検査の2px以内という条件を満たしていなかった。
比較元の記録はoutputs/venice-agent-settings-checks/ui-settings-layout-baseline.log。

src/renderer/styles.cssの.bigのpaddingを13px 14px 14pxから12px 14px 15pxへ変更した。
合計27pxと横padding・font / line heightを維持し、数字とラベルのまとまりを1px上へ移した。
既存のscripts/verify-settings-layout.cjsの判定条件は変更しない。
測定値JSONとdark / lightの実PNGだけを既存harnessへ追加し、成功判定後にJSONを保存する。

修正後は両themeとも上16.1015625px・下15.4921875px、差0.609375px。
既存の2theme / 2width / 2zoom・共通ページ / 長いpath・dock状態・glyph整列を含む検査が成功した。
実PNGを目視し、数字・ラベルの可読性とcardの高さ・dividerの位置を維持した。

再実行はnpm run buildの後、npm run verify:ui -- settings-layout。
測定JSONと実画像はoutputs/venice-composer-plan-checks/native/settings/のhealth-insets.jsonとdark-health-centered.png / light-health-centered.png。
通常版・実データは操作しない。実機画面への反映・パッケージ検査とは別の合成Electron表示検証である。
