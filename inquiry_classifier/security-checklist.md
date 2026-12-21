# セキュリティチェックリスト(inquiry_classifier)

最終確認日: 2026-12-11

[secureCodingGuideline.md](../secureCodingGuideline.md)に沿って確認した。共通項目(UTF-8・名前空間分離
`window.InquiryClassifier`・`'use strict'`・外部スクリプト不使用など)は
[box_gdrive_iframe/security-checklist.md](../box_gdrive_iframe/security-checklist.md)と同じ方針のため省略する。

| 項目 | 結果 | 内容 |
| --- | --- | --- |
| 外部通信の経路 | OK | `kintone.plugin.app.proxy()`のみ。通信先は定数`DECISIONS_URL`だけで、設定値やレコード値からURLを組み立てない(開発方針9の例外、オーナー承認済み) |
| APIキーの保存先 | OK | `setProxyConfig()`の秘匿領域のみ。`setConfig()`には真偽値フラグだけを保存。入力欄は`type="password"`で再表示しない |
| 送信データ | 注意事項として明記 | 保存時に問い合わせ本文(先頭2,000文字)をGoogleへ送る。無料枠ではGoogleの改善に使われうる旨を設定画面に表示 |
| フィールドへの書き込み | OK | 書き込む値はハードコードした4カテゴリ名のいずれかのみ(AIの応答文字列をそのまま入れない) |
| XSS | OK | DOM出力は設定画面のみで、すべて`textContent`。レコード画面ではDOMを触らない |
| 失敗時の挙動 | OK | エラー時は`alert`で知らせて分類を空のまま保存(保存処理を止めない)。エラー本文は200文字に切り詰め |
| 設定値の検証 | OK | フィールド型・同一フィールドの重複・ドロップダウンの選択肢不足を保存時に検証 |
