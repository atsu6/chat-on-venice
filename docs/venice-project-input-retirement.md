# 旧ChatGPT Project作成・Web入力配送の廃止

比較元は`d60591c3`。拡張側でNative ChatGPT Projectを作成する補助タブと、旧Web composerへ入力を渡す所有者を削除した。
共通のローカルProject・承認・Coreツール・履歴・通知、main側ライブラリの既存契約は変更しない。通常版アプリとその拡張も操作しない。

## 実行所有者を削除し、既存データは残す

| 削除するもの | 残すもの |
| --- | --- |
| project_create / project_unavailable RPC、inspectProjectCreates・再開待ち | mainのProject管理API、ローカルフォルダー追加、保存済みprojectCreateOwner |
| desktop_input RPC、input offer / prepare / reuse / missing-opening報告と高速retry | Core write_stdin / stdin / poll / Stop、汎用browser-control、共通createChatTab |
| 旧入力から新しいACKを作るackDesktopInput | 既存commandAckOutbox内のkind=inputの再送、/input/ack、通常journalのACK barrier |
| maintainのProject / 入力配送呼出し、disconnect / unpair / 更新の専用retry hook | bindPendingInputProjectとevents / bind / correlate、Project→会話のprovenance・記録順序 |
| inputだけのload-complete wake | 保存済みinputOpenings・旧キーからの既存読込、共通描画lease・更新時sending guard、command custody wake |

発信者だったcontent.jsは既に削除済みで、親の製品ソースでは旧input / Project RPCの呼出し元が無い。
旧status publicationが届いても新しいChatGPT Project用タブや入力配送を開始しない。RPC dispatcherからも3名を外し、unknown_messageとして拒否する。
タイマーだけを停止する空実装や、旧readerを再実装したfixtureは残さない。専用11関数・7定数/変数（RELEASE_DETAILを含む）を撤去した。

保存済みreceiptは旧versionが既に引き受けた記録であり、入力の再実行権限ではない。
新しいWeb Sendの作成は廃止しても、既存receiptのdrain・失敗保持・MV3再起動後の再送は残す。
inputOpeningsの所有情報も、履歴の紐づけや共通更新保護に使われるため消さない。
mainの旧HTTP routeは既存provider gateを維持する。この削除を理由に通常版や旧ライブラリの契約を変えない。

## 混在テストの共通条件は継続する

| 共通条件 | 今回の継続先 |
| --- | --- |
| repairが旧入力probeで詰まらない | 実maintenanceでrepair receiptを検査し、旧probe / offerが発生しないことも固定 |
| 保存済み入力receiptのHTTP失敗・再起動後のexact ACK再送 | 旧versionが保存した実commandAckOutboxをseedし、実drainCommandAcksを実行。新producerはfixtureで再実装しない |
| 小さい背景window・ユーザーwindow非変更 | 共通createChatTabを直接呼び、元のgeometry / minimize assertを継続 |
| maintenance一本化 | statusを保留して同一Promiseと1 flight、次回passを検査。旧入力作成assertは廃止 |
| 保存済みinput tabのdiscard保護 | sessionの既存保護とinputOpeningsをseedし、未生成・未配送、保護を勝手に解放しないことを検査 |
| release→Project紐づけ→履歴の順序 | 旧claimへの循環待機ケースを置き換え、実releaseとeventsでclosed→input/bind→eventsを固定 |
| extension updateの保留とready後の再実行 | 旧retry混在ケースを置き換え、全backgroundの実update ownerで多重開始禁止・hold時非reload・ready build時のみpersist / reloadを固定。既存auto-reload20ケースは本文不変 |

browser identityの既存検査も元の本文を維持する。初回対象回帰で範囲指定の誤除去と、旧入力生成に依存したdiscard保護fixtureが発覚したため、
identityを復元し、後者を保存済みcustodyからの共通検査へ移した。初回ログは残し、成功ログで上書きしない。
共通のassert / timeoutの緩和や新規skipで代用しない。background-windowのsource抽出終端は、消した関数名から残るstopOffers宣言へ移すだけで、全46ケースは同一。

## 廃止ケースの台帳

件数はit.eachとloopを展開した実行ケース数。desktop-inputの70定義111件、extensionの6定義21件、計132件を廃止する。
そのうち旧input claimの循環待機とretry/update混在の2件は、上表の共通ケース2件へ置換する。

### test/desktop-input-maintenance.test.ts

| 親のケース名 | 件数 | 理由 |
| --- | ---: | --- |
| carries the direct-turn offer only to the elected existing conversation | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| opens the native Project helper for the first pending request, past one whose page is gone (#1176) | 1 | 旧NativeProject作成・補助タブ専用 |
| preserves the project helper owner while its catalog is unavailable and still delivers unrelated input | 1 | 旧NativeProject作成・補助タブ専用 |
| clears the project helper owner when the catalog returns a valid empty list | 1 | 旧NativeProject作成・補助タブ専用 |
| reports a linked Project ChatGPT no longer opens when its tab ends on the home page (%s) | 2 | 旧NativeProject作成・補助タブ専用 |
| "opens a fresh tab for the Project a retry created, without blaming it for the earlier one's landing" | 1 | 旧NativeProject作成・補助タブ専用 |
| opens the source chat for the branch, never by borrowing a home tab | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| offers the branch point to its tab, and again once that tab shows ChatGPT\'s local draft | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| lets only the elected tab claim from a draft whose marker ChatGPT dropped (tab %s) | 2 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| "never takes another tab's local draft for this branch" | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| "opens a new chat of a linked project on its native Project's page, never by borrowing a home tab (#1176)" | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| protects a hidden %s before preparing and offering its first input | 2 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| keeps a reused conversation rendering only through its authorized transition (%s) | 4 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| tells the app that borrowing an idle chat\'s tab was its own doing (%s) | 2 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| resumes a pending exact-chat input only in an already returned tab (%s) | 4 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| reoffers unclaimed input when its elected page finishes loading without waiting for the alarm | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| a load-complete wake rereads cancelled input and ignores unrelated tab updates | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| coalesces a burst of load-complete events into one follow-up pass | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| retains an unready input for later ordinary maintenance after the extra load wake | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| moves a queued checkpoint to its existing compacted successor once, including legacy elections | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| does not open a missing successor for an already elected checkpoint | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| does not reopen an elected input tab after it is %s, including browser restart | 2 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| reports a missing %s opening tab without replacing it, including after restart | 2 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| opens a fresh tab for a lost new chat only when the app answers reopen | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| forgets a lost opening saved under the old key too, so a restart does not report it again | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| does not hold later input opening or the next maintenance pass behind a slow missing-tab report | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| bounds concurrent missing-tab reports and retries a failed report on a later pass | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| retains opening custody without a missing-tab report for %s | 6 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| spends input opening authority before creation and permits a new explicit operation | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| does not create behind a failed custody write | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| restores the pre-create checkpoint without reopening after a crash before tab-id persistence | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| does not confuse a temporarily withheld offer with retired opening authority | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| respects pinning when retiring a temporary planner (%s) | 3 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| closes the tab of a first message cancelled before Send (%s) | 4 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| immediately closes an exact temporary helper after its answer is accepted | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| closes a helper that ChatGPT moved to /c/<id>?temporary-chat=true after Send | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| keeps an ordinary chat tab even when the page reports it safe | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| keeps a temporary helper after answer publication when %s prevents closing | 6 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| closes a terminal temporary helper without waiting for replacement app work | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| closes a sent temporary helper that ChatGPT moved to its own chat | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| keeps a retiring helper when %s prevents safe closure | 2 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| reuses a legacy catalog tab for first input without reopening it after closure | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| reuses a safe unmarked idle page %s for a new input | 2 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| preserves a %s conversation instead of recycling it for New Chat | 2 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| bounds a hung reuse observation before electing one fresh tab for the same input | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| bounds a hung preparation receipt without granting fallback or send authority | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| retains preparing custody when later reuse proof is %s | 3 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| ignores a stale conversation registry entry on the exact elected home document | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| still protects a concrete non-reusable conversation during preparing recovery | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| retries the same preparation only after an exact idle proof for its owned document | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| resumes one offer when the exact preparing tab already carries the input marker | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| continues to an independent repair when the final input offer never resolves | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| repairs a conversation before offering its queued input on a later status pass | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| opens one clean chat on the first offer when the existing surface is unavailable | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| allows a single pre-send fallback only for %s | 3 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| retires an abandoned managed New Chat after fallback only with exact empty proof (%s) | 6 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| delivers follow-up messages into an already open waiting conversation without closing or creating tabs | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| does not overwrite a draft to reuse a catalog document | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| rejects a different receipt for the same input and never acknowledges failed durable custody | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| journals only a receipt belonging to the current exact document and conversation | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| releases a failed flight without granting another opening after ambiguous Chrome failure | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| releases departed-chat ownership so input claims cannot deadlock | 1 | 旧input claimへの循環待機。共通release→Project履歴は新ケースで継続 |
| retries a %s desktop input offer before the 30-second alarm | 2 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| cancels a pending fast retry before it fires once the input is retired | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| cancels a pending fast retry when the elected tab closes mid-backoff | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| does not let an obsolete %s offer clear a replacement tab retry | 2 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| resets fast desktop input retry budget when unpair disconnects and reconnects | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| clears fast retries scheduled while unpair awaits browserController.revoke() | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |
| clears pending fast retries when latchAppDisconnect or reloadForExtensionUpdate runs mid-backoff | 1 | 旧input高速再試行。共通update待機・ready条件は新ケースと既存20件で継続 |
| bounds fast desktop input offer retries and clears pending retries once retired | 1 | 旧Web入力の作成・再利用・配送・応答・高速再試行専用 |

### test/extension.test.ts

| 親のケース名 | 件数 | 理由 |
| --- | ---: | --- |
| closes only the exact accepted helper document (${outcome}) | 7 | 旧desktop_input / project_unavailable RPC専用 |
| is reported only by %s | 5 | 旧desktop_input / project_unavailable RPC専用 |
| is not reported by a tab that closed while asking | 1 | 旧desktop_input / project_unavailable RPC専用 |
| reaches the app whole: %s | 3 | 旧desktop_input / project_unavailable RPC専用 |
| drops a reason that is not one of the page\'s own short codes | 1 | 旧desktop_input / project_unavailable RPC専用 |
| never reloads immediately after Stop (%s) | 4 | 旧desktop_input / project_unavailable RPC専用 |

## 新しい拒否・保存契約の検査

新規6ケース（3 RPC＋Project publicationのpending / empty / unavailable）は製品変更前に全て失敗し、変更後に成功した。
既存owner / inputOpeningsを保持し、30秒経過とload-complete後も旧配送が復活しないことを確認する。
上記の共通release / update2ケースも追加したので、新規は計8件。旧専用132件の廃止と合わせて差し引き−124件となる。

## 再実行

Node 22.23.5で、worktreeごとに独立npm ciを使う。node_modulesを共有しない。

```sh
npm test -- test/desktop-input-maintenance.test.ts test/extension.test.ts test/background-window.test.ts test/extension-auto-reload.test.ts test/venice-electron-provider.test.ts test/venice-electron-ipc.test.ts test/venice-provider-workspace.test.ts test/venice-tool-gateway.test.ts test/venice-notifications.test.ts
npm run typecheck
npm run build
npm run verify
npm run extension:firefox:stage
```

対象9ファイル543件と通常npm test入口のCJS142件、typecheck / buildが成功した。
標準verifyは10,944 passed / 0 failed / 218 skipped、532 passed / 20 skippedファイル。
親の成功ログと全552ファイルを照合し、11,068 − 132 ＋ 8 = 10,944、skip不変、説明不能な増減0を確認した。
変更はdesktop-input 176 → 70、extension 362 → 344だけ。他のテストファイルは実行件数不変。background-windowは抽出終端だけを移し、ケース本文は同一。
残る175関数・27 RPCの本文とVenice blockは親と一致する。変更した共通3関数とunpairは旧所有者の呼出しだけを除いた。
廃止・移行対象以外のextension197定義・desktop-input30定義は本文同一（新規拒否ケースを含む）。
Chrome ZIPの必須13資産とFirefox stageの実backgroundも候補ソースと一致した。UI・実接続の確認とは区別する。
実装commitはfindings / progressに記録する。証拠はGit除外のoutputs/venice-project-input-checks/。
UI・画像・manifest・翻訳・依存・workflowは変更しない。実アプリへの反映、個人用Chromeの再読み込み、実Venice送信は今回は行わない。
