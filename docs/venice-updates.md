# Venice版は、このフォークのソースから更新する

アプリのActivityに表示される更新方針を確認する。
**このVenice版には、通常版Chat On Steroidsのリリースを適用しない。**
通常版の新版と、このフォークで確認した変更は別物であり、version番号だけで更新可能とは判断しない。

## 今の更新手順

1. 実行中のVeniceタスクを終了し、Venice開発版だけを終了する。通常版CoSは終了しない。
2. このフォークへ取り込む変更を確認する。Chat On SteroidsのinstallerをVenice版へ上書きしない。
3. checkoutのルートで依存とbuildを更新する。

   ```sh
   volta run --node 22.23.5 npm ci
   volta run --node 22.23.5 npm run rg
   volta run --node 22.23.5 npm run build
   ```

4. 前と同じ**専用userDataと開発版ポート**を指定した起動コマンドで再開する。
   新しいuserDataへ置き換えると、元の履歴や設定を表示できなくなる。同じ起動コマンドを保持する。

別worktreeと`node_modules`を共有しない。`npm ci`はそのcheckoutの依存を消して入れ直す。
パッケージの生成・独立した画面検査は[はじめ方](venice-getting-started.md)を参照する。
公開されたVenice用installerや自動配布チャンネルは、今回追加していない。

## 拡張の再読み込みは別の案内

接続先が記録した拡張のversionがアプリより古い場合は、Venice用拡張の再読み込みを案内する。
実行中のタスクを終了し、このcheckoutの拡張を再読み込みしてから、専用Veniceページを再読み込みする。
アプリより新しい拡張に対して古い同梱物へ戻すようには案内しない。

pair済み、ChatGPT用のpresenceが無い、という情報だけでVeniceの接続成功・失敗を判定しない。
通常版CoSのChatGPT用拡張は残す。

## 実装の境界

- mainが選んだproviderを`shared/application-updates.ts`で判定する。既存のprovider未指定／ChatGPT呼出しは従来どおり。
- Veniceでは起動時・Settingsからのrelease確認を行わず、CoSのcacheやhandoff記録を消費しない。
- download / install / Update allのIPCを直接呼んでも拒否し、quit・配布URLの表示・インストーラ実行を行わない。
  過去に検証済みだったCoSのartifactもVeniceからは適用しない。
- CoSの更新後にだけ使うChatGPTコネクター復旧は休止する。通常の共通plugin管理・ツール・履歴・承認・通知は変更しない。
- Venice画面は旧ChatGPT用の「Update all／接続チェック」カードを隠し、Activityへ手動更新の説明を表示する。
  共通ログと診断レポートは残す。「最新です」「全チェック成功」とは表示しない。

回帰テストは`test/venice-release-updates.test.ts`と`test/venice-updates-ui.test.ts`。
実パッケージの検査入口は`test/venice-frontdoor.packaged.cjs`で、更新の3 IPC拒否とActivityの実表示も確認する。
既存CoSの更新／再起動／checksum／cache／connector契約は既存テストを変更せず継続する。
