# サブテーブルボタン追加削除非表示プラグイン

## 機能

アプリ内に存在するサブテーブルごとに、行の「追加」ボタン・「削除」ボタンの表示/非表示を、
レコードの値の条件によって自動的に切り替えるプラグイン(元メモ「現存するサブテーブルごとに、
create.show,edit.showで追加削除ボタンを隠す。特定のフィールドまたはステータスの値によっては
表示するようにする」)。`record_button_toggle`(追加・編集・コピーボタン非表示)・`sidebar_toggle`・
`group_field_toggle`と条件エンジン・ルール評価の考え方を共通化する。対象がレコード画面の
グローバルボタンではなくサブテーブル(行単位でも増える要素)である点が異なる。

**重要な注意(セキュリティ上の性質)**: 本プラグインが提供するのはUIレベルの表示/非表示・入力制御
のみであり、レコードの更新操作そのものを禁止するアクセス制御機能ではない。ボタンを非表示・行を
編集不可にしても、アプリの権限設定で操作権限があるユーザーは技術的に(ブラウザの開発者ツール等で)
保存内容を操作することが可能なため、本当に操作を禁止したい場合はkintoneアプリの「アクセス権」設定を
使うべきである(`record_button_toggle/security-checklist.md`と同種の注意。詳細は本プラグインの
`security-checklist.md`参照)。

- サブテーブルごとに複数ルールを持てる。ルールごとに、**対象サブテーブル**・条件(日付・日時・時刻・
  ラジオボタン・ドロップダウン・文字列(1行)・チェックボックス・プロセス管理ステータスを組み合わせた
  AND/OR結合の複数条件、または「常に」)・動作(追加ボタンの表示/非表示、削除ボタンの表示/非表示、
  非表示にした場合に既存行の入力を許可するか)を持つ。
- 同じ対象サブテーブルに複数のルールを設定できる。あるサブテーブルについては、そのサブテーブルを
  対象とするルールを設定順に評価し、最初に一致したルールの動作を適用する(`sidebar_toggle`/
  `group_field_toggle`/`record_button_toggle`と同じ優先順位方式)。一致するルールが無い場合は
  kintone既定の表示(追加・削除ボタンともに表示)のまま何もしない。

## 対象ボタンとJavaScript API(既知の制約・要実機確認)

`kintone_doc` MCPおよびcybozu developer networkを確認した限り、サブテーブルの行「追加」・「削除」
ボタン**専用**の表示/非表示を切り替える公式JavaScript APIは存在しない
(`show-or-hide-add-record-button`等はレコード全体の追加ボタンであり対象が異なる。確認済み)。
このため本プラグインは、レコード画面のDOM(サブテーブル部分)を直接操作してボタン要素を
非表示にする方式で実装する(公式APIが存在しない機能をDOM操作で実現する例外的な対応。
`secureCodingGuideline.md`のDOM操作に関する注意点を確認したうえで実装する)。

- 対象要素のCSSクラス名(`subtable-add-row-button-gaia`・削除ボタンのクラス名等)はkintone非公開の
  内部実装であり、ドキュメント化されていない。**実装前に検証環境(`TEST_APP_ID_1`)で実際の
  レコード作成画面・編集画面のDOMをPuppeteerで検査し、正確なクラス名/構造を確認してから
  `js/lib/subtable-dom.js`のセレクターを確定する**(推測実装をしない。PC版・モバイル版で
  クラス名の命名規則が異なる(モバイルは`gaia-mobile-*`系)ため、両方個別に確認する。既存プラグインの
  `subtable-row-gaia`・`subtable-row-label-text-gaia`(`approval_history`のE2Eテストで確認済みの
  クラス名)は行そのものの要素であり、ボタンのクラス名ではないため別途確認が必要)。
- kintoneの内部DOM構造は将来のUIリニューアルで変更される可能性があり、公式サポート対象外の
  実装であることを設定画面・サイトのプラグイン説明ページに明記する([[判断記録]]候補、
  `security-checklist.md`にも明記)。
- 非表示は`el.hidden = true`ではなく(サブテーブルのボタンはkintone標準CSSの`display`指定と
  衝突する可能性があるため)、`[hidden]{display:none!important}`を各プラグインCSSに追加する方式
  ([[hidden-attribute-css-specificity-bug]]の既知の落とし穴と同じ対応)。

## 既存行の入力制御(SUBTABLE非表示化の落とし穴に対応)

削除ボタンを非表示にする場合、追加で「非表示のときに既存行の入力(編集)を許可するかどうか」を
ルールごとに選べる(元メモの追記)。許可しない場合、サブテーブル内の既存の全行・全フィールドを
`disabled: true`にして編集不可にする。

- **既知の落とし穴**: サブテーブルの`kintone.app.record.getFieldShown()`/`disabled`は、
  SUBTABLEフィールド自体に`disabled: true`を設定しても何も起こらない。サブテーブルを編集不可に
  するには、`record[subtableCode].value`の**各行の各フィールド**に個別に`disabled: true`を設定して
  `kintone.app.record.set()`する必要がある(`delete_backup`開発時に確認済みの既知の落とし穴と同じ。
  `js/lib/subtable-lock.js`の実装後、DOM(`.control-gaia`配下の入力要素に`disabled`属性が付くか等)で
  検証する。`record.get()`の戻り値だけでは見た目上正しく見えても実際には反映されていない場合が
  あるため、Puppeteer E2Eテストでも実際の入力欄が操作できないことをDOM経由で確認する)。
- 追加ボタンのみを非表示にするルール(削除ボタンは表示のまま)の場合、既存行の入力許可設定は
  意味を持たない(削除ボタンが表示されている=行の増減操作自体は可能なため、行内フィールドの
  入力可否とは独立した設定にはしない)ため、設定画面では**削除ボタンを非表示にする場合のみ**
  「既存行の入力を許可する/しない」の選択肢を表示する。

## ルールの条件

`group_field_toggle`の`condition-engine.js`を土台に、フィールド種別ごとの演算子を元メモの指定に
合わせて拡張する。

| フィールド種別 | 演算子 | 値の入力方式 |
| :-- | :-- | :-- |
| 文字列(1行) | `CONTAINS`/`NOT_CONTAINS`/`EQ`/`NEQ`/`IS_EMPTY`/`IS_NOT_EMPTY` | テキスト入力 |
| ラジオボタン・ドロップダウン | `CONTAINS`/`NOT_CONTAINS`/`EQ`/`NEQ`/`IS_EMPTY`/`IS_NOT_EMPTY` | `<select>`(選択肢一覧、`CONTAINS`は選択値の部分一致として扱う) |
| チェックボックス | `CONTAINS`/`NOT_CONTAINS`/`IS_EMPTY`/`IS_NOT_EMPTY` | `<select>`(選択肢一覧から1つ、値の配列に含まれるかを判定) |
| プロセス管理ステータス | `EQ`/`NEQ`/`IS_EMPTY`/`IS_NOT_EMPTY` | `<select>`(ステータス名一覧、`status_arrow`と同様`kintone.api()`経由の`GET /k/v1/app/status.json`で取得。フィールドコードではなく固定名`ステータス`でアクセス) |
| 日付・日時・時刻 | `AFTER_OR_EQUAL`(以降)/`BEFORE_OR_EQUAL`(以前)/`AFTER`(より後)/`BEFORE`(より前)/`IS_EMPTY`/`IS_NOT_EMPTY` | 比較対象を以下から選択 |

日付・日時・時刻フィールドの比較対象(元メモ「特定のフィールド、現在、作成日時、更新日時と比較する
こともできる」に対応):

- **固定値**(`FIXED`) — 設定画面で入力した固定の日付・日時・時刻と比較(フィールド種別に応じた
  `<input type="date">`/`<input type="datetime-local">`/`<input type="time">`)
- **現在時刻**(`NOW`) — 評価時点の`new Date()`と比較(テストでは`context.now`を注入して判定する
  ため`condition-engine.js`は`evaluateCondition(record, condition, context)`の形で現在時刻を
  外部から受け取る純粋関数にする)
- **作成日時**(`CREATED_AT`) — アプリの`CREATED_TIME`型フィールドと比較。設定画面で
  `kintone.app.getFormFields()`から`type === 'CREATED_TIME'`のフィールドコードを自動検出して
  保存する(アプリに1つしか存在しない仕様のため選択不要。フィールドコード自体は変更可能なため
  固定名でアクセスしない)
- **更新日時**(`UPDATED_AT`) — 同様に`type === 'UPDATED_TIME'`を自動検出
- **他のフィールド**(`FIELD`) — 同アプリの日付・日時・時刻フィールドから選択(比較先フィールドは
  条件対象フィールドと互換なカテゴリ(DATE/DATETIMEは同一カテゴリ、TIMEは別カテゴリ)のみ設定画面
  で選択可能にする。設定保存時に`config-validation.js`でも同カテゴリであることを検証する)

比較方法(kintoneに依存しない純粋ロジック、`js/lib/date-compare.js`):

- `DATE`/`DATETIME`: 両辺を`Date.parse()`でミリ秒に変換して比較する(タイムゾーンの扱いは
  `Date.parse`のパース規則に従う。既存の`group_field_toggle`の日時比較と同じ方式)
- `TIME`: `Date.parse()`は`"HH:mm"`単独の文字列を安定してパースできないため、両辺を
  「その日の0時からの分数」に変換して比較する。`NOW`/`CREATED_AT`/`UPDATED_AT`のような
  日時ソースから`TIME`と比較する場合は、そのDateオブジェクトの(実行ユーザーのブラウザの
  タイムゾーンでの)時・分を抜き出す(`time_band_aggregator`の「日時→時間帯抽出はタイムゾーンに
  依存する」という既知の注意点と同じ考え方)

## 対象サブテーブル・条件フィールドの取得

`kintone.app.getFormFields()`で取得する(戻り値はプロパティ名でラップされない=戻り値そのものが
`properties`相当の値であることを確認済み。呼び出し箇所にコメントを残す)。

- 対象サブテーブル一覧: `type === 'SUBTABLE'`のフィールドをコードのドロップダウンで列挙
- 条件フィールド一覧: サブテーブル**外**の通常フィールド(ラジオボタン・ドロップダウン・文字列(1行)・
  チェックボックス・日付・日時・時刻・プロセス管理ステータス)。サブテーブル内のフィールドは
  条件には使わない(元メモに言及が無く、行ごとに条件が変わるとルール設計が複雑になるため
  スコープ外とする)

## 発動する画面・タイミング

- PC: `app.record.create.show` / `app.record.edit.show`で、サブテーブルごとに設定済みルールを
  設定順に評価し、対象サブテーブルのDOM(追加ボタン・削除ボタン・既存行の入力要素)に適用する。
  条件に使われているフィールド(文字列・ラジオボタン・ドロップダウン・チェックボックス・日付・
  日時・時刻)の`app.record.create.change.<fieldCode>`/`app.record.edit.change.<fieldCode>`
  イベントでも再評価する(`sidebar_toggle`と同じ方式)。
- モバイル(スマートフォンブラウザ版、要望により対応): `mobile.app.record.create.show` /
  `mobile.app.record.edit.show`(kintone_doc MCPで確認済み。イベントオブジェクトの形は
  PC版と同一)、および`mobile.app.record.create.change.<fieldCode>` /
  `mobile.app.record.edit.change.<fieldCode>`で同様に評価・再評価する。条件エンジン
  (`condition-engine.js`/`date-compare.js`/`rule-matcher.js`/`button-action.js`/
  `subtable-lock.js`)はPC・モバイルで共通(kintoneに依存しない純粋ロジックのため)。
  **DOM操作部分(`js/lib/subtable-dom.js`)のみPC/モバイルでセレクターが異なる可能性が高く、
  別々に実機確認が必要**(PC版のクラス名(`gaia`系)とモバイル版のクラス名(`gaia-mobile`系、
  `field_encryption`のモバイルE2Eテストで確認済みの`gaia-mobile-v2-*`系の命名規則を参照)は
  一般に異なるため、`subtable-dom.js`はPC用・モバイル用の関数を分けて実装し、`desktop.js`/
  `mobile.js`それぞれから呼び分ける)。
- プロセス管理ステータスは作成・編集画面中に値が変わらないため再評価対象に含めない。「現在時刻」を
  比較対象に使うルールがある場合のみ、`setInterval`等の定期再評価は行わない(画面を開いたまま
  長時間経過して比較結果が変わるケースは稀であり、値変更時の再評価で十分と判断。元メモにも
  定期再評価の言及は無い)。

## 設定画面

`kintone.plugin.app.setConfig()`にのみ保存する。

- 対象サブテーブルごとにルールを追加・削除・並び替えできる。ルールごとに:
  - 対象サブテーブル(フィールドコード)
  - 条件モード(常に/条件を満たすとき)
  - 条件を満たすときのみ: 条件の結合方法(AND/OR)、条件(フィールド種別・フィールド・演算子・値
    (日付系は比較対象の選択を含む)を複数追加・削除できる)
  - 追加ボタンの動作(表示/非表示)
  - 削除ボタンの動作(表示/非表示)。非表示を選んだ場合のみ「非表示時に既存行の入力を許可する」
    チェックボックス(既定: 許可する=編集可能のまま)を表示
- 保存時に`js/lib/config-validation.js`でチェックする(対象サブテーブル未選択、条件モード不正、
  条件0件、フィールド未選択、演算子不正、値未入力、日付系の比較対象不正・カテゴリ不一致、
  ボタン動作の指定不正)。
- 設定画面に「本プラグインはkintone非公開のDOM構造に依存するため、kintoneの仕様変更で
  動作しなくなる可能性がある」旨の注記を表示する。

## TDD

`src/js/lib/`配下の純粋ロジックはJestでユニットテストする(`pnpm test`)。

- `condition-engine.js` — `group_field_toggle`をベースに、文字列/ラジオ/ドロップダウンへの
  `CONTAINS`/`NOT_CONTAINS`追加、日付系の比較対象(`FIXED`/`NOW`/`CREATED_AT`/`UPDATED_AT`/`FIELD`)
  対応を加えたもの。`evaluateCondition(record, condition, context)`で`context.now`を注入可能にし、
  境界値(ちょうど等しい時刻、`IS_EMPTY`とTIME/DATEの組み合わせ等)をテストする
- `date-compare.js` — DATE/DATETIME(ミリ秒比較)・TIME(分数比較)の比較ロジック単体テスト
- `rule-matcher.js` — レコード+ルールの配列+対象サブテーブルコードから、対象サブテーブルで
  絞り込んだうえで設定順に最初に一致したルールを返す
- `button-action.js` — 一致したルール(またはルール無し)から、追加ボタン/削除ボタンそれぞれの
  表示状態(`VISIBLE`/`HIDDEN`)と、既存行を`disabled`にするかどうかを組み立てる
- `subtable-lock.js` — サブテーブルの value 配列から、全行・全フィールドに`disabled: true`/`false`
  を設定した新しい value 配列を組み立てる(`kintone.app.record.set()`に渡す値の組み立てのみ。
  DOM操作は含まない純粋関数)
- `config-store.js` — `kintone.plugin.app.getConfig()`/`setConfig()`のペイロードの読み書きと
  デフォルト値
- `config-validation.js` — 設定(サブテーブル別ルールの配列)のバリデーション

kintone依存のグルーコード(`desktop.js`/`config.js`、DOM操作を含む`js/lib/subtable-dom.js`の
セレクター部分)は`src/e2e/*.e2e.test.js`(Puppeteer、`pnpm run test:e2e`)で実環境テストする。
`subtable-dom.js`(ボタン要素の取得・非表示化)自体はDOM依存のためユニットテスト対象外とし、
E2Eテストで実際のボタンの表示/非表示・クリック不可を確認する。

## エッジケース

- サブテーブルの行数が0件の場合でも追加ボタンの非表示は適用できる(削除ボタンは行自体が無いため
  対象なし)。
- 1つのアプリに複数のサブテーブルがある場合、サブテーブルごとに独立してルールを評価・適用する
  (あるサブテーブルのルールが別のサブテーブルに影響しない)。
- 条件フィールドが未入力(空)の場合の判定は`IS_EMPTY`/`IS_NOT_EMPTY`で明示的に扱う。
- 「他のフィールド」比較で、比較先フィールドが空の場合は判定不能として条件不一致(`false`)として
  扱う(`group_field_toggle`の`readRawValue`が`undefined`を返すケースと同じ扱い)。
- プラグインを外した場合、非表示にしていたボタンや`disabled`にしていたフィールドはkintone標準の
  挙動(すべて表示・編集可能)に戻る(DOM操作・`disabled`設定はプラグインのJS実行中のみ有効で
  永続化されないため、外すだけで解除される。設定画面にもその旨を記載)。

## 実装

`kintone_doc` MCPで`getFormFields()`の戻り値形状・既存の各種`show-or-hide-*`APIの対象範囲を確認し、
サブテーブル専用ボタンAPIが存在しないことを確認したうえで実装する。DOM操作部分は検証環境での
実機確認を必須とする(上記「対象ボタンとJavaScript API」参照)。セキュアコーディングガイドラインでの
リスクチェックは`security-checklist.md`を参照。
