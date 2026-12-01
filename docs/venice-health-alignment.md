# Healthの数値を1倍・2倍表示の両方で整列する

Healthの数字とラベルを、カード上端と下のdividerの間に光学的に揃える。
既存の実ピクセル検査の条件は、上・下の余白差が**2 CSS px以内**。閾値や画像判定は変更しない。

## 1倍表示の取りこぼしを修正

以前は2倍表示での差2.609375pxを、`.big`のpaddingを`13px 14px 14px`から
`12px 14px 15px`へ変えて修正した。2倍では成功したが、公開後のGitHub CIでは1倍表示で失敗した。
`--force-device-scale-factor=1`を使うと、このMacでもCIと同じ値で再現する。ローカルだけのflakeとは扱わない。

今回のpaddingは**`13px 14px 15px`**。上の余白だけを1px増やす。
合計は27pxから28pxになる。横の余白・font・line height・色を変えず、1倍・2倍両方を既存条件内に収める。

| 状態 | 表示倍率 | 上（CSS px） | 下（CSS px） | 差の絶対値 |
| --- | --- | --- | --- | --- |
| 修正前 | 1倍 | 14.609375 | 16.984375 | 2.375（失敗） |
| 修正前 | 2倍 | 16.1015625 | 15.4921875 | 0.609375 |
| 修正後 | 1倍 | 15.609375 | 16.984375 | 1.375 |
| 修正後 | 2倍 | 17.1015625 | 15.4921875 | 1.609375 |

値はdark / lightで同じ。既存の2theme / 2width / 2zoom・共通ページ・長いpath・dock状態・glyph整列を含む
`verify-settings-layout.cjs`全体が、両方の表示倍率で成功した。数字とラベル、dividerの実PNGも目視した。

## 再実行

Node 22.23.5、各worktreeの独立したnode_modules、macOSの画面権限がある環境で実行する。

```sh
npm run build
npm run verify:ui -- settings-layout
# CIの1倍表示をこのMacでも確認する（製品の設定は変えない）
env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron scripts/verify-settings-layout.cjs --lang=en-US --force-device-scale-factor=1
```

今回の修正前後は`outputs/venice-ci-repair-20261201/`に保存した。
`before-1x/`・`after-1x/`・`before/`・`after-2x/`の実PNGと、`after-*/health-insets.json`を参照する。
過去の2倍だけの記録は`outputs/venice-composer-plan-checks/native/settings/`に残る。
通常版・実データを操作しない隔離したElectron検証であり、製品パッケージの起動受け入れとは分ける。
