# セキュリティチェックリスト(inquiry_app_router)

最終確認日: 2026-12-10

[secureCodingGuideline.md](../secureCodingGuideline.md)に沿って確認した。UTF-8(BOMなし)・名前空間の分離
(`window.InquiryAppRouter`)・`'use strict'`・外部スクリプト不使用などの共通項目は
[box_gdrive_iframe/security-checklist.md](../box_gdrive_iframe/security-checklist.md)と同じ方針のため省略し、
このプラグイン固有の項目だけを書く。

## 外部通信(開発方針9の例外)

| 項目 | 結果 | 内容 |
| --- | --- | --- |
| 外部通信の経路 | OK | Googleへの通信は`kintone.plugin.app.proxy()`のみ。生の`fetch`/`XHR`は使わない |
| 通信先URL | OK | `DecisionRequest.DECISIONS_URL`(`https://generativelanguage.googleapis.com/v1beta/decisions`)の定数のみ。設定値やレコード値からURLを組み立てない |
| 外部ライブラリ | OK | Google GenAI SDKを含め一切使わない(REST直呼び、vanilla JS) |
| 例外の承認 | OK | オーナー判断で例外として許可(2026-12-10、idea.md冒頭に記載) |

## 認証情報(APIキー)

| 項目 | 結果 | 内容 |
| --- | --- | --- |
| 保存先 | OK | `kintone.plugin.app.setProxyConfig(DECISIONS_URL, 'POST', {'x-goog-api-key': key}, {})`の秘匿領域のみ。`setConfig()`には保存せず、`apiKeyConfigured`(真偽値)だけを持つ |
| 読み出し | OK | レコード画面のJavaScriptからはキーを読めない(`proxy()`時にkintone側でヘッダーが付与される) |
| 入力欄 | OK | `type="password"`・`autocomplete="off"`。保存済みキーは再表示しない。空欄保存で既存キーを維持 |
| ログ出力 | OK | `console.error`に出すのはproxyのエラー本文・kintone APIのエラーのみ。リクエストヘッダーは出力しない |

## 送信データ・プライバシー

| 項目 | 結果 | 内容 |
| --- | --- | --- |
| 送信内容 | 注意事項として明記 | 問い合わせ本文と、実行ユーザーが閲覧できるアプリの名前・説明(タグ除去・切り詰め済み)。他アプリのレコードは送らない |
| 無料枠のデータ利用 | 注意事項として明記 | 無料枠のキーでは送信内容がGoogleの改善に使われうる。設定画面に注意書きを表示し、課金ありのキーを推奨 |
| 権限の範囲 | OK | `GET /k/v1/apps.json`は実行ユーザーの権限で動くため、本人が閲覧できないアプリの名前・説明は送らないし表示もしない |
| キャッシュ | OK | アプリ一覧(appId/name/description/spaceIdのみ)を`sessionStorage`に保存(既定10分、0で無効)。本人が閲覧できる情報のみで、タブを閉じれば消える |

## XSS対策

| 項目 | 結果 | 内容 |
| --- | --- | --- |
| 結果ダイアログ | OK | `kintone.createDialog()`の`body`は`createElement`+`textContent`のみで構築。アプリ名・説明・問い合わせ本文・エラーメッセージを`innerHTML`に入れない |
| リンク | OK | `kintone.buildPageUrl()`の結果を`isSafePageUrl()`で検証(`https://`か`/`始まりのみ、`//host`・`javascript:`は不可)。不正なら`/k/<数字>/`に置き換え。`target="_blank"`には`rel="noopener noreferrer"` |
| 設定画面 | OK | フィールド名・スペースIDの選択肢は`textContent`で出力。エラー表示も`textContent` |
| アプリ説明のHTML | OK | `stripDescription()`はタグを除去した文字列を返すだけで、DOMへのパースは行わない(DOMParser/innerHTMLを使わない) |

## レコード更新(書き戻し)

| 項目 | 結果 | 内容 |
| --- | --- | --- |
| 更新の起点 | OK | 利用者が結果ダイアログで「このアプリを選択」を押したときだけ。AIの結果で自動更新しない |
| 詳細画面 | OK | `kintone.api()`で`PUT /k/v1/record.json`(自アプリ・表示中のレコードのみ)。`$revision`を渡し、競合(GAIA_CO02)時は更新せず再読み込みを案内 |
| 追加・編集画面 | OK | `kintone.app.record.set()`で画面上の値のみ変更(保存は利用者が行う)。clickハンドラーから呼ぶ |
| 書き込む値 | OK | appIdは`/^\d+$/`で検証。URLは`https://`の絶対URLのみリンクフィールドへ |
| 書き込み先の検証 | OK | 設定画面でフィールド型(数値/文字列1行/リンク/文字列複数行)と重複を検証 |

## 設定値の妥当性

| 項目 | 結果 | 内容 |
| --- | --- | --- |
| 数値の範囲 | OK | 表示件数1〜20、最低関連度0.01〜0.99、説明文字数20〜2000、キャッシュ0〜1440分。`load()`でも範囲外は既定値に戻す |
| ID列 | OK | 対象スペースID・除外アプリIDは数字のみ抽出(`parseIdList()`) |
| 実行回数 | OK | アプリ一覧はボタン押下ごとに最大(アプリ数÷100)回+キャッシュ。Decisions APIは最大1,000問/リクエストで分割し逐次送信 |
