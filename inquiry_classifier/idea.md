# 問い合わせ自動分類プラグイン(inquiry_classifier)

## 概要

全社共通の「問い合わせアプリ」にインストールするプラグイン。レコード追加画面で【保存】したとき
(`app.record.create.submit` / `mobile.app.record.create.submit`)、問い合わせ本文をGoogleの判定専用モデル
**Gemini Decision 1(`gemini-decision-1`)** で判定し、**人事・労務・財務・契約**のいずれかを分類先フィールドに
自動で入れる。一覧画面のカテゴリ絞り込み(すべて/人事/労務/財務/契約)で担当部門ごとに振り分けて見られるようにする。

> 経緯: 当初は「関連性の高いアプリを順に案内する」`inquiry_app_router`を作ったが、全アプリ×質問で無料枠の
> 1分あたりトークン上限(50,000TPM)に1回で達したため、方針を「問い合わせのカテゴリ分類」に切り替えた
> (2026-12-11)。こちらは択一(choice)の質問1問だけなので、1件あたり数百トークンで済む。
>
> **開発方針9(外部通信禁止)の例外**: Googleと通信する。オーナー判断で例外として許可。
> `kintone.plugin.app.proxy()`経由とし、APIキーは`setProxyConfig()`の秘匿領域にのみ保存する。外部ライブラリは使わない。

## カテゴリ(ハードコード)

オーナー指示により汎用化せず、次の4カテゴリを`src/js/lib/classify.js`に固定で持つ。
Decisions APIの選択肢キーはASCII(`hr`/`labor`/`finance`/`contract`)とし、フィールドには表示名を入れる。

| キー | 入れる値 | 判定の目安(criteriaに渡す説明) |
| --- | --- | --- |
| `hr` | 人事 | 採用、異動、昇格・昇給、人事評価、組織・配置、研修・人材育成、退職手続き |
| `labor` | 労務 | 勤怠、休暇・休職、労働時間・残業、給与計算、社会保険、福利厚生、労災、ハラスメント相談 |
| `finance` | 財務 | 経費精算、立替、支払、請求書、予算、会計処理、決算、資金 |
| `contract` | 契約 | 契約書の作成・審査・締結・更新・解約、押印、取引先との合意内容、NDA |
| `other` | (入れない) | 上記のいずれにも当てはまらない(ドキュメントの推奨に従い受け皿として用意) |

## Decisions APIの使い方

- `POST https://generativelanguage.googleapis.com/v1beta/decisions`、ヘッダー`x-goog-api-key`(setProxyConfigで付与)
- `choice`質問1問。選択肢は`criteria`のキーで決まり(「Criteria maps each option ID to a description」)、
  `instructions`は必須。キーは辞書順(UTF-8バイト順)に並べ替えて評価され、完全な同率は辞書順で先のキーになる。
- 応答: `answers.category.choice`(最上位の選択肢キー)、`probabilities`(全選択肢の確率、合計1)、
  `confidence`(最上位の確率)。
- 問い合わせ本文は先頭2,000文字まで送る。

```json
{
  "model": "gemini-decision-1",
  "input": "【社内からの問い合わせ内容】\n出張先で立て替えた交通費を精算したいです。",
  "questions": {
    "category": {
      "type": "choice",
      "instructions": "この社内問い合わせを担当部門のカテゴリに分類してください。どのカテゴリに最も当てはまりますか?",
      "criteria": {
        "hr": "人事: …", "labor": "労務: …", "finance": "財務: …", "contract": "契約: …",
        "other": "その他: 上記のいずれにも当てはまらない問い合わせ"
      }
    }
  }
}
```

## 動作仕様

| 状況 | 動作 |
| --- | --- |
| 分類先が空・本文あり | AIで判定し、`event.record`の分類先に値を入れて保存(submitハンドラーでPromiseを返し、判定を待ってから保存) |
| 利用者が分類を自分で選んでいる | 判定しない(手動の選択を優先) |
| 本文が空 | 判定しない |
| `other`が選ばれた/確信度が0.4未満 | 分類先は空のまま保存 |
| APIエラー・通信失敗 | `alert`で知らせ、分類は空のまま保存する(問い合わせの登録を止めない) |

- 対象はレコード追加画面のみ(編集画面・一覧のインライン編集では再分類しない)。
- 判定結果(カテゴリ・確信度)はブラウザのコンソールに出力する。

## 設定画面

| 設定キー | 内容 |
| --- | --- |
| (秘匿)APIキー | `setProxyConfig(DECISIONS_URL, 'POST', {'x-goog-api-key': key}, {})`。空欄保存で既存キーを維持 |
| `inquiryField` | 問い合わせ本文(文字列1行/複数行) |
| `categoryField` | 分類先(ドロップダウン/文字列1行)。ラジオボタンは常に値を持ち「未分類」を表せないため対象外。ドロップダウンは4カテゴリすべてが選択肢にあることを保存時に検証する |
| `apiKeyConfigured` | APIキー保存済みフラグ(表示用) |

- ドロップダウンの選択肢を後から変えて4カテゴリが欠けると、存在しない選択肢を入れて保存エラーになる。
  運用上、選択肢を変えたらプラグイン設定を開き直して保存し、検証させること。

## 純粋ロジック(`src/js/lib/`、Jest)

- `classify.js`: `CATEGORIES`、`buildRequest(inquiry)`、`pickCategory(response)`(other・低確信度・想定外の応答はnull)、
  `errorMessage(status, body)`、`missingOptions(field)`
- `config-store.js`: `load`/`serialize`/`validate`

## テスト

- ユニット: 上記(21件)。
- E2E: オーナーが実施。
