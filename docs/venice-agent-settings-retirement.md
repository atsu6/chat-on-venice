# 旧Goal / Models / Workers設定UIと共有管理の分離

## 対象と残す境界

- 旧Goal / Loop / compact / ChatGPTモデル選択 / worker起動設定のDOM、参照・保存と専用presenterを物理削除する。
- OpenRouter / custom endpointの保存済みAPIキー管理は既存IPC・secure storage・入力保護を維持し、Tools & accessから開けるようにする。
  旧Goal用のprovider / endpoint / model / reasoning設定値は変更しない。Veniceの輸送やモデル選択として表示しない。
- 既存worktreeのreview / 確認付き片付けは、共通ローカルProjectと保存済み作業の回復機能として同じTools & accessへ移す。
  自動生成、削除、承認の省略は行わない。CoreプロセスStopも変更しない。
- 共有Settings保存はgoal / compaction / multiAgentとuiの旧値・optionalの未設定を保持する。
  allowUnattributedCalls / strictChatAllowlist / Homeの既存tool exposure、記録容量・接続・権限の保存は残す。
- main / preload / shared / extension、依存とCI、通常版、個人Chromeは変更しない。実Venice送信・push / PRも行わない。
- 旧settings / agents-goal / agents-models / agents-workersリンクは共通Toolsページへ解決する。保存されたリンクを空画面へ向けない。
- 既存レイアウト・配色を再利用する。新しいカタログ文言はja/enへ登録し、他言語は既存の英語fallbackを使う。

## 実装範囲の理由

rendererのindex / main / chat / chat-models / settings-tabs / provider-workspaceと直接のCSS・localeが対象。
APIキーの副作用を旧Goal presenterから分離するため、stored-api-keys.tsを設ける。
共通資格情報・ローカルProject・承認・ツール・履歴・通知とprocess Stopのbackendは今回の削除対象ではない。

## 保存と副作用の所有者

`stored-api-keys.ts`が既存2種類のsecret IPCとsecure storage状態の表示だけを所有する。
blur時の空欄・空白はno-op、成功した送信値だけを消す。IPC中に入力された新しい値と失敗した入力は保持する。
削除は明示したRemoveだけ。SettingsPatchやVenice送信へキーを含めない。provider/modelの探索を開始しない。

worktreeのreview / removeは従来のhandler・runId / agentId・mainの確認付きcleanupを使う。
ページを開くだけでは一覧取得も削除も行わない。キャンセル後の行とフォーカスを維持する。
旧worker rosterの削除後も`paintSwarm`は共有stateとsessionのlive badgeを更新する。

## 混在検査を残す

| 旧コントロールを使った検査 | 継続先 |
| --- | --- |
| worker数のdirty field・遅延save・外部state push | 記録ストレージ容量。保存拒否・再試行とfocus保護のassertを維持 |
| Goal prompt編集中の値・caret・focus保護 | 残存chatPersonality editor。同じ非同期push条件を維持 |
| モデルlabel重複と明示refresh | 残存composer picker。settings専用pickerだけを外す |
| worker labelの言語切替 | 共有OpenRouterキーlabel。session badge / backendのidentity検査は別suiteで継続 |
| renderer-timeline.part5の共有scroller・タブ復帰 | 旧タブ参照だけ現存Tools / 接続と履歴へ移す。scroll位置・jump・自動追従・表示・選択tabのassertを全て維持し、chatSettingsBtn→Toolsも追加 |
| 設定ナビ・検索・スクロール | 現存8タブと記録容量のfocus / in-view。旧routeはToolsへ解決。実Electronの旧3検索語はキー管理・checkoutへ移し、結果選択→所有ページだけ表示のassertを維持 |
| standalone拡張導入の混在検査 | 廃止worker上限の補足文を参照せず、共有status / detailの存在を検査。download API・IPC・ローカルZIP経路と最新releaseに誘導しないassertは維持 |
| native select・focusの幾何検査 | dropdown-layout / settings-focusのGoal backend参照を共有bridge portへ移す。picker形状・選択change1回・Escape・focus/blur後の画素不変を維持。独立userDataを使用 |
| 全コントロールの保存listener | 残存CHAT_INPUTS全件と分離secret moduleのblur。例外で穴を開けない |
| worker checkout管理の配置 | 共有Toolsページの明示review・正確なremove identityとキャンセル復帰 |
| Goal reasoningのDOM選択肢 | 専用rendererケースのみ廃止。共有metadata / parserの2ケースは元ファイルに保持 |

## 専用40ケースを廃止する

37宣言・展開後40ケース。削除対象は旧設定UIだけで、共通backendのテストは削除しない。
APIキー・記録・権限・ローカルProject・履歴・通知・process Stopのassertとtimeout、新規skipは変更しない。
以下の理由分類: **設定**=削除したUIからの設定編集・選択・復元、**catalog**=削除したGoalモデル一覧、
**roster**=削除したsettings専用worker一覧。保存データ自体の保持は新規回帰で検査する。

| ファイル | テスト名 | 件数・理由 |
| --- | --- | --- |
| `test/renderer-state.part1.test.ts` | shows a model saved under its old short label as the model it resolves to (2.1.31 release check) | 1・設定 |
| `test/renderer-state.part1.test.ts` | keeps a number setting as it was when its field is left empty | 1・設定 |
| `test/renderer-state.part1.test.ts` | preserves the selected OpenRouter model through an unchanged custom-provider round trip | 1・設定 |
| `test/renderer-state.part1.test.ts` | uses the OpenRouter default when opened directly on an unrelated custom deployment | 1・設定 |
| `test/renderer-state.part1.test.ts` | saves a custom deployment id and returns to the known OpenRouter model | 1・設定 |
| `test/renderer-state.part2.test.ts` | saves and restores the global worker admission cap from Settings | 1・設定 |
| `test/renderer-state.part2.test.ts` | saves and clears ordinary new-chat model defaults from either selector independently | 1・設定 |
| `test/renderer-state.part2.test.ts` | keeps a worker's delivery line in the app's language when the language changes | 1・roster |
| `test/renderer-state.part3.test.ts` | opens, saves and restores the editable goal prompt | 1・設定 |
| `test/renderer-state.part3.test.ts` | asks before Clear workers ends running workers and removes their histories | 1・roster |
| `test/renderer-state.part3.test.ts` | opens, saves and restores the editable handoff prompt | 1・設定 |
| `test/renderer-state.part3.test.ts` | saves the Continue prompt from its editor, and Restore default sends the built-in phrases again | 1・設定 |
| `test/renderer-state.part3.test.ts` | loads the model catalogue only when the picker is opened, twenty at a time | 1・catalog |
| `test/renderer-state.part3.test.ts` | pages the catalogue in as the list is scrolled, without losing the reader's place | 1・catalog |
| `test/renderer-state.part3.test.ts` | never pages the catalogue while the picker is closed | 1・catalog |
| `test/renderer-state.part3.test.ts` | searches the whole OpenRouter catalogue and clearing restores newest-first paging | 1・catalog |
| `test/renderer-state.part3.test.ts` | saves the chosen model id | 1・catalog |
| `test/renderer-state.part3.test.ts` | saves GLM High and Max from catalogue-specific options and drops unsupported levels on model selection | 1・catalog |
| `test/renderer-state.part3.test.ts` | loads supported levels for the saved model without paging to its catalogue row | 1・catalog |
| `test/renderer-state.part3.test.ts` | keeps the model in use when OpenRouter cannot be reached | 1・catalog |
| `test/renderer-state.part3.test.ts` | saves and restores Review Goal completion, off by default | 1・設定 |
| `test/renderer-state.part3.test.ts` | saves the Goal step reviewer choice and offers to turn on Sub-agents, never by itself | 1・設定 |
| `test/renderer-state.part3.test.ts` | keeps the keyboard on the reviewer choice when its Sub-agents row hides, and unticks Sub-agents when the save is refused | 1・設定 |
| `test/renderer-state.part3.test.ts` | starts a fresh turn after 30 minutes unless changed, and saves Off | 1・設定 |
| `test/renderer-state.part3.test.ts` | keeps a configured fresh-turn interval the list does not offer when another setting is saved | 1・設定 |
| `test/renderer-state.part3.test.ts` | offers archiving retired worker chats, off by default, and saves it | 1・設定 |
| `test/renderer-chat-models.test.ts` | keeps an unknown non-Latin saved worker model unverified instead of matching an empty normalized label | 1・設定 |
| `test/renderer-chat-models.test.ts` | shows the built-in Goal, Loop and Plan model as the one GPT-6 the picker lists (#1217) | 1・設定 |
| `test/renderer-chat-models.test.ts` | shows a sub-agent default that was never chosen as Automatic, which is what workers then use | 1・設定 |
| `test/renderer-chat-models.test.ts` | keeps ordinary new-chat defaults Automatic through an explicit model refresh | 1・設定 |
| `test/renderer-chat-models.test.ts` | preserves an observed saved execution slug together with its Pro reasoning | 1・設定 |
| `test/renderer-chat-models.test.ts` | preserves worker execution aliases without inferring a different family effort | 1・設定 |
| `test/renderer-chat-models.test.ts` | keeps saved Sol High selected across reordered catalogs: %s | 4・設定 |
| `test/renderer-chat-models.test.ts` | offers Off, the Goal chat's own model and this account's models for the step reviewer, and keeps an unoffered choice visible (#1832) | 1・設定 |
| `test/renderer-layout.test.ts` | limits the existing tool-detail preference to handoff briefs | 1・設定 |
| `test/goal-reasoning.test.ts` | offers clickable GLM High and Max, preserves selection, and replaces levels on model change | 1・catalog |
| `test/renderer-layout.test.ts` | shows the exact broker id instead of a generic worker role chip | 1・roster |

## 新規7ケース

`test/venice-agent-settings-retirement.test.ts`:

- en / jaの旧DOM不在と共有キー・checkout管理への可視導線（2件）。
- 関連旧設定が存在する場合／optionalキーが未設定の場合、それぞれ共有容量の保存で値・有無を保持（2件）。
- 起動・画面遷移だけではモデル探索・worker reset・checkout reviewを開始せず、設定も保存しない。
- custom keyの空欄no-op、IPC中の新しい入力、保存拒否とSettingsPatch分離。
- 明示review、正確なrun / agentのremove、キャンセル後の行・操作・focusの復帰。

## 翻訳と参照監査

削除UIの専用base key120個を全13カタログから除いた。
さらに旧catalog件数・worker pending / deliveredの3系列は`tn()`の参照が消えたため、その言語の派生plural formも除く。
汎用のpending / delivered base keyは共有語彙として据え置く。ja/enの新規登録は見出し・説明の2キーだけ。
残存keyの既存訳変更は全カタログで0。

| カタログ | 削除base・派生form合計 | 新規 |
| --- | --- | --- |
| de.json | 123 | 0 |
| en.json | 123 | 2 |
| es.json | 126 | 0 |
| fr.json | 126 | 0 |
| ja.json | 120 | 2 |
| ko.json | 120 | 0 |
| pt-BR.json | 126 | 0 |
| pt-PT.json | 126 | 0 |
| ru.json | 129 | 0 |
| tr.json | 123 | 0 |
| vi.json | 120 | 0 |
| zh-CN.json | 120 | 0 |
| zh-TW.json | 120 | 0 |

全77削除IDをsrc / test / scriptsで照合する。settings-tabsの旧route aliasと不在assert、保存config fixtureは残す。
実行時に削除DOMを参照するharnessは共有コントロールへ移す。型・保存値の同名propertyはDOM所有者と混同しない。
141→106の35コントロール削除後、残存開始タグの変更と新規controlは0。backend / extension / package / CI変更も0。
関数本文単位ではmainの87個・chatの348個・chat-modelsの16個が不変。専用削除と共有保存・paint変更はpreservation-auditに記録する。

### 初回全体の4失敗と修復

初回通常群は10,775 passed / 4 failed / 198 skipped（531 passed / 3 failed / 19 skippedファイル）。
後続のnative直列群はコマンド連鎖のため未実行。原因調査は同じlogから行った。

- `renderer-timeline.part5.test.ts`の共有scroller・ページ遷移2件: 削除した`agents-goal`等のtabをclickしていた。
  現行Tools / 接続と履歴へ参照を移し、既存assertを全て保持。設定ボタン→Toolsのassertも追加した。
- `renderer-i18n-source.test.ts`のplural一致1件: 廃止3系列の派生plural formがcatalogへ残っていた。
  製品データを修正し、テストは変更していない。
- `runtime-enable-and-extension.test.ts`の導入契約1件: 共有導入の証明に旧worker上限の補足文を使っていた。
  共有status / detailへ対象を直し、既存のdownload API・IPC・release誘導禁止のassertは維持した。

切り分けはsource / catalog / 導入の3ファイル97件成功と、timelineの該当2件成功。
後者の147件は`-t`による対象外で、製品テストへのskip追加ではない。その後、最終候補の標準verifyで全体を確認した。

## 再実行と証拠

Node 22.23.5。worktreeごとに独立した`npm ci`を用意し、実行ディレクトリをそのworktreeにする。
依存ディレクトリを共有しない。`npm ci`は既存node_modulesを消すため、他の検証と干渉する。

```sh
npm test -- test/venice-agent-settings-retirement.test.ts test/renderer-state.part1.test.ts test/renderer-state.part2.test.ts test/renderer-state.part3.test.ts test/renderer-chat-models.test.ts test/renderer-layout.test.ts test/renderer-i18n.test.ts test/main-texts.test.ts test/settings-tabs.test.ts test/renderer-worktree-cleanup.test.ts test/venice-provider-workspace.test.ts test/goal-reasoning.test.ts
caffeinate -i npm run verify
npm run build
npm run verify:ui -- venice-workspace
npm run verify:ui -- accessibility
npm run verify:ui -- chat-stays-at-end
npm run verify:ui -- chats-at-once
npm run verify:ui -- settings-search
npm run verify:ui -- settings-layout
npm run verify:ui -- dropdown-layout
npm run verify:ui -- settings-focus
```

全体verifyは通常群とnative直列群を合算し、CJSは通常`npm test`入口の別集計として扱う。
比較元`367b141d`は10,818 passed / 222 skipped、554ファイル。旧40廃止・新規7の収支と実logの全ファイルを突き合わせる。

実Electronは隔離userData・合成backendを使い、ja/en・1280px / 800pxでキー管理とcheckout reviewを確認する。
キーは合成文字列のみ、実secure storageや実checkoutを削除しない。PNG / 結果JSONの実在・非0サイズを確認してから成功とする。
証拠はGit除外の`outputs/venice-agent-settings-checks/`。常用開発版への反映・個人Chrome・実Venice送信・パッケージ生成はこの検証に含めない。

### 最終候補の結果

- 標準verify: **10,785 passed / 0 failed / 222 skipped、535 passed / 0 failed / 20 skippedファイル**（555ファイル）。
  通常群10,779 / 198と直列群6 / 24の合計。10,818 − 40 ＋ 7 = 10,785。
  全554→555ファイルの照合で説明不能な増減0、ファイル削除0、skip不変。
- CJS通常入口: **142 passed / 0 failed / 0 skipped**（別集計）。typecheck / buildとprivacy / notices / native source metadata / ripgrepも成功。
- 実Electronのvenice-workspace / accessibility / chat-stays-at-end / chats-at-once / settings-search / dropdown-layout / settings-focusは7本とも成功。
  ja/enの共有キー・checkoutを目視し、検索・shared scroller・native picker / focusを検査した。
- PNG124枚と結果JSON2件はすべて存在・非0サイズ。settings-layoutの失敗時資料も含むため、画像数を成功チェック数とは扱わない。
  ui-artifacts / count-accounting / retired-cases / retired-plural-keys / catalog-audit / preservation-auditが対応する台帳。
- 常用開発版を使った受け入れ、Windows / Linux実機とパッケージ生成、実Venice送信は未実施。通常版・個人Chromeは未操作、push / PRなし。

### 既存Health画像整列の失敗

`settings-layout`は今回候補と、隔離した比較元`367b141d`の再buildの両方で同じHealth figures整列assertが失敗した。
上下余白は両テーマとも17.1015625px / 14.4921875pxで、既存の差2px以内という判定を満たさない。
このHealthのDOM・CSS・assertは今回変更していない。閾値を緩めず、既存の未解消UI不具合として記録する。
再現logは`ui-settings-layout.log`と`ui-settings-layout-baseline.log`。全UI検証成功とは扱わない。
