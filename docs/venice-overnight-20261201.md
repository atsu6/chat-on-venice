# 2026-12-01 — renderer整理からDesktop MVPへ

基点d8867752。ユーザーは旧モデル選択 / Compact / Resumeの整理に加え、Desktop AX観測・画像入力 / 画面認識・総合検証まで承認した。
正本 /Users/atsu/chat-on-venice。通常版・個人Chromeは操作しない。push / PR・実Venice送信・実データの外部送信は行わない。
権限の拒否は回避しない。OS同意が不足する部分は対象を限定して記録し、独立した実装・合成検証を進める。

## キューと受け入れ

1. 旧Compact / ResumeのUI・要求・再開ボタンを整理。保存済みhandoffと読み取り専用履歴、共通context推定・Core plan / requests / process Stopを残す。
2. 旧ChatGPTモデル選択UIを整理。記録済みmodel / effortの表示とsaved retry / config値・既存main契約を保持し、普通の入力を別modelへ黙って切り替えない。
3. Desktopのread-only観測を既存native owner / kernel / run認証へ接続。screenとcontrolは独立し、今回公開する観測から操作へ昇格しない。既定OFF・許可なし拒否・失効・所有run・履歴を検査する。
4. 画像入力 / 画面認識を既存UI送信経路へ接続。画像を単なるbase64文字列としてモデル本文へ流さない。合成画像で添付・上限・重複送信 / Stop・失敗を検査する。
5. 旧ChatGPT起動 / 再注入 / 実行の残存を分類。共通APIと履歴互換を説明して残し、使わない旧経路を完了と混同しない。
6. 最終候補で標準verify・CJS・typecheck / build、isolated実Electronと合成の連結検証。前後の全case収支、廃止理由、実測と未測定を記録してローカルcommit / FF統合する。

現在: 1完了。専用4caseを廃止し、共有handoff履歴・復旧epochのassertは継続。新規4case、関連8ファイル498 passed / 0 failed、typecheck / buildと実Electron composer検査が成功。全体収支は最後の候補で照合する。2も完了。モデル選択UIの専用17caseを廃止・4caseを追加し、exact default / saved retry / recorded labelは維持。型・build・関連テストと実Electronの共有操作を検証。台帳は`venice-model-ui-retirement.md`。次は3 / 4。
