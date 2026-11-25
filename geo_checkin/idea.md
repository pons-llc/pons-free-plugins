# 位置情報強制登録プラグイン

## 機能

レコードの追加・更新を保存するタイミングで、端末のブラウザ位置情報(Geolocation API)を自動取得し、
設定画面で指定した2つの数値フィールド(緯度・経度)へ書き込む。出退勤の打刻や、現場作業の証跡
(「本当にその場所で操作したか」)を残す用途を想定している。緯度・経度フィールドは常に非表示に
なり、フォーム上からは直接見えない・触れない(一覧の列・CSVエクスポート・REST API経由では
参照できる)。

設定で「地図を表示する」を有効にすると、追加・編集・詳細画面のヘッダーメニュースペース
(パンくずリストの下)にGoogleマップをiframeで埋め込み、登録済みの緯度・経度にピンを立てる。

## 設定画面

- 緯度を保存するフィールド(数値フィールドのみ選択可)
- 経度を保存するフィールド(数値フィールドのみ選択可、緯度と同じフィールドは選択不可)
- 地図を表示する(チェックボックス)

保存前に`js/lib/config-validation.js`でチェックする(緯度・経度の未選択、数値フィールド以外の
選択、緯度と経度の重複選択)。

## 位置情報の取得(確定)

- `navigator.geolocation.getCurrentPosition()`(ブラウザ標準のGeolocation API、kintone固有ではない)
  を、`app.record.create.submit`/`app.record.edit.submit`(Promise対応)で保存直前に呼び出す。
  `enableHighAccuracy: true`・`maximumAge: 0`(キャッシュされた古い位置情報を使わず、常に
  その場で取得する。「保存の瞬間の証跡」という目的上、追加・編集どちらの保存でも都度フレッシュに
  取得し、既存の緯度・経度を保存の都度上書きする)。
- **`GeolocationPositionError.code`が`POSITION_UNAVAILABLE`(2)・`TIMEOUT`(3)の場合は、最大3回まで
  (1秒間隔で)自動的に再試行する(`js/lib/geo-retry.js`の`withGeoRetry()`)。** macOSの
  CoreLocationフレームワークが一時的に位置情報を解決できない(`kCLErrorLocationUnknown`)場合など、
  一度失敗してもすぐ次の試行で成功することが多いための対応。`PERMISSION_DENIED`(1、位置情報の
  利用が許可されなかった場合)と、Geolocation非対応ブラウザのエラー(codeなし)は、同じ保存操作の
  中で状況が変わることはないため再試行せず即座に諦める。
- **すべての再試行を使い切っても取得に失敗した場合、レコードの登録・更新は継続する(`event.error`は
  設定しない)。** 緯度・経度は空のまま保存され、`alert()`で利用者にエラー内容を通知する
  (`js/lib/geo-error-message.js`が`GeolocationPositionError.code`に応じた日本語メッセージを
  組み立てる: 1=許可されなかった、2=取得不可、3=タイムアウト、その他=汎用メッセージ)。
  `alert()`は同期的にブロックするため、保存処理(kintoneへの実際の登録・更新)が先に進む前に
  必ず利用者に通知できる。
- 緯度・経度フィールドの値は`String(position.coords.latitude)`/`String(position.coords.longitude)`
  として書き込む(数値フィールドは文字列表現の数値を受け付ける、kintoneドキュメントMCP
  「数値フィールド」参照)。

## 表示・編集の制限(確定)

- **緯度・経度フィールドは、追加・編集・詳細のすべての画面で常に非表示にする**
  (`kintone.app.record.setFieldShown(fieldCode, false)`、`app.record.create.show`/
  `app.record.edit.show`/`app.record.detail.show`で毎回実行)。
- **編集画面・レコード一覧のインライン編集では、非表示に加えてdisabledにもする**
  (`record[fieldCode].disabled = true`、`app.record.edit.show`/`app.record.index.edit.show`)。
  非表示のフィールドは編集画面でも実質操作できないが、二重の防御として明示的にdisabled化もして
  いる。
- **これらはすべてJavaScript APIによる画面表示上の制限であり、REST API経由の更新やアクセス権に
  よる制御ではない。** 悪意のある利用者がREST APIで直接値を書き換えることを防ぐものではないため、
  位置情報を証跡として運用する場合は、**アプリの設定で「レコードの変更履歴(リビジョン)」を有効に
  することを設定画面上で案内している**(いつ・誰が値を書き換えたかを事後追跡できるようにする)。

## 地図表示(確定)

- 設定で「地図を表示する」が有効な場合、PCでは`kintone.app.record.getHeaderMenuSpaceElement()`
  (レコード詳細・追加・編集画面で利用可能)、モバイルでは`kintone.mobile.app.getHeaderSpaceElement()`
  (レコード一覧・詳細・追加・編集画面で利用可能)にiframeでGoogleマップを埋め込む(**PC・モバイル両対応**)。
- 埋め込みURLはAPIキー不要の公開埋め込み形式(`https://www.google.com/maps?q=<lat>,<lng>&z=17&output=embed`)
  を使う。`box_gdrive_iframe`と同じ「iframeでの外部サイト埋め込み」方針で、外部ライブラリ・
  fetch/XHRでの外部通信は行わない(CLAUDE.md開発方針9)。
- URLはフィールド値の生文字列を直接連結せず、`js/lib/map-embed-url.js`が`Number()`でパースし
  有限の数値・緯度(-90〜90)経度(-180〜180)の有効範囲であることを確認したうえで組み立てる
  (任意の文字列がURLに混入する余地を無くしている)。PC・モバイルとも同じ`js/lib/map-embed-url.js`
  を共有する。
- 緯度・経度が未登録(新規作成画面など)の場合はメッセージを表示し、iframeは埋め込まない。
- モバイルにはレコード一覧のインライン編集が存在しないため、`app.record.index.edit.show`相当の
  処理はPCのみ(`js/mobile.js`参照)。それ以外(常に非表示・編集画面でのdisabled化・保存時の
  位置情報取得・地図表示)はPC・モバイルで共通の挙動にしている。

## 実機での既知の挙動(確認済み)

- **kintoneのNUMBERフィールドは、`displayScale`(小数点以下の表示桁数)を未設定のままでも、
  内部的な精度丸めが発生する。** 検証環境で緯度`35.681236`を書き込んだところ、REST APIで
  読み出すと`35.6812`になっていた(小数第4位までに丸められる)。プラグインの実装自体は
  `String(position.coords.latitude)`をそのまま書き込んでおり、丸めはkintone側のNUMBER
  フィールドの仕様(推測ではなく実機で確認済み)。地図表示・E2Eテストの期待値は、この丸めを
  前提にした比較(実際に保存された値との突き合わせ、または誤差許容)にしている。
- `kintone.app.record.get()`で読み出せるフィールドオブジェクトに`disabled`プロパティは
  含まれない(`disabled`はイベントオブジェクトに対する「書き込み専用の指示」であり、読み出し用の
  状態ではない。kintoneドキュメントMCPの「イベントオブジェクトで実行できる操作」にも
  読み出しAPIの記載はない、実機で確認済み)。そのためE2Eテストでは`disabled`化の読み戻し検証は
  行わず、非表示化(`isFieldVisible()`)のみを検証している。

## TDD

`src/js/lib/`配下の純粋ロジックはJestでユニットテストする(`pnpm test`)。

- `config-store.js` — `kintone.plugin.app.getConfig()`/`setConfig()`のペイロードの読み書きと
  デフォルト値
- `config-validation.js` — 設定(緯度・経度フィールド・地図表示)のバリデーション
- `geo-error-message.js` — `GeolocationPositionError`(またはGeolocation非対応時の`Error`)から
  利用者向け日本語メッセージを組み立てる
- `geo-retry.js` — `POSITION_UNAVAILABLE`/`TIMEOUT`のみを対象に、注入した`sleep()`で実際の
  タイマーを使わず確定的に自動リトライのオーケストレーションをテストする
  (`PERMISSION_DENIED`・非対応ブラウザは1回で即座に諦めることも検証)
- `map-embed-url.js` — 緯度・経度からGoogleマップの埋め込みURLを組み立てる(範囲外・非数値は
  `null`を返す)

kintone依存のグルーコード(`desktop.js`/`mobile.js`/`config.js`)は`src/e2e/*.e2e.test.js`
(Puppeteer、`pnpm run test:e2e`)で実環境テストする。`e2e/config-screen.e2e.test.js`(設定画面)・
`e2e/record-behavior.e2e.test.js`(PC)・`e2e/mobile-record-behavior.e2e.test.js`(モバイル)の3本で、
非表示化・保存時の位置情報反映・地図表示・取得失敗時の継続をPC/モバイル両方で検証している。
Geolocationは実機のGPSに依存させず、Puppeteerのブラウザコンテキスト権限(`overridePermissions`)と
`page.setGeolocation()`で決定的な座標を返すようにしている。「取得失敗」ケースは
`overridePermissions(origin, [])`(geolocationを含まない許可リストを明示的に設定し、即座に
PERMISSION_DENIEDとして確定させる)で再現する(`clearPermissionOverrides()`で「未設定」に
戻すだけだと、ヘッドレスChromeでは確定せず待機し続けることがあった、実機で確認済み)。

モバイル画面のURLは`/k/m/{appId}/edit`(新規作成)・`/k/m/{appId}/show?record={id}`(詳細)で、
PCと異なりSPA内部状態の問題が発生しないため`page.goto()`で直接遷移してよい(field_encryptionの
モバイルE2Eテストと同じ知見)。新規作成の保存完了は、PCの「`mode=edit`が外れるまで待つ」判定
(新規作成のURLはもともと`mode=edit`を含まないため常に真になってしまい無意味)ではなく、
`location.href.includes('/show')`で判定する。

## 実装

kintoneドキュメントMCPを参照しながら実装した。`kintone.app.record.getHeaderMenuSpaceElement()`
(PC専用)・`kintone.app.record.setFieldShown()`・`kintone.app.record.isFieldVisible()`
(非同期API)・`app.record.index.edit.show`イベント・イベントオブジェクトの`disabled`
プロパティによる編集可否制御は、いずれもドキュメントで戻り値の形・利用可能画面・Promise対応を
確認したうえで実装した(CLAUDE.md開発方針1参照)。セキュアコーディングガイドラインでの
リスクチェックは`security-checklist.md`を参照。

## v2(2026-11-25)

### 編集時は位置情報を上書きしない(確定)

- 設定「編集画面で保存するときは、位置情報を上書きしない」(`keepOnEdit`)。ONの場合、`app.record.edit.submit`
  (モバイルは`mobile.app.record.edit.submit`)では位置情報を取得しない。追加時に記録した位置情報が残る。
- ただし、緯度・経度のどちらかが未登録(追加時に取得できず空のまま保存されたレコード等)の場合は、
  編集の保存時にその場の位置情報を記録する。判定は`js/lib/location-policy.js`の
  `shouldWriteOnSubmit()`(数値0は登録済みとして扱う)。
- OFF(既定値)はv1と同じく編集の保存でも毎回上書きする。v1で保存した設定はv2の項目が無いため、
  `config-store.js`の`load()`が既定値(OFF)で補い、プラグインを更新しただけでは挙動が変わらない。
- 編集画面の保存で取得に失敗した場合のアラートは「位置情報は更新されません(登録済みの値はそのまま
  残ります)」とする(`geo-error-message.js`の`buildMessage(err, { suffix })`)。v1の「空のまま
  記録されます」は、編集時は既存値が残るため不正確だった。

### 上書きボタン(確定)

- 設定「レコード詳細画面に『現在地で位置情報を上書き』ボタンを表示する」(`showOverwriteButton`)。
- 配置はレコード詳細画面のみ(PC: `getHeaderMenuSpaceElement()`、モバイル: `getHeaderSpaceElement()`。
  地図と同じスペースに、プラグイン専用コンテナ`.geoc-header`を作ってボタン→地図の順に描画する)。
  編集画面には置かない(保存前の未確定な状態で条件を評価・更新する必要がなく、挙動が単純になるため)。
- 押すと`confirm()`→位置情報を取得(自動リトライあり)→`kintone.api()`で
  `PUT /k/v1/record.json`(緯度・経度の2フィールドのみ)→`location.reload()`。**押した利用者自身の
  セッション(レコード編集権限)で更新する**。権限が無い場合はkintoneのエラーをアラート表示する。
  取得・更新に失敗しても登録済みの値は変わらない。
- 表示条件(`buttonConditionType`)は次の3種類。判定は`js/lib/button-condition.js`の
  `shouldShowButton()`。
  - `always`: 常に表示
  - `field`: 1つのフィールドの値が一致するとき(`conditionFieldCode`/`conditionValue`)。対象は
    文字列(1行)・数値・ラジオボタン・ドロップダウン・チェックボックス・複数選択(テーブル外のみ)。
    選択肢を持つフィールドは設定画面で選択肢から選ばせ、それ以外は自由入力。チェックボックス・
    複数選択は「指定した値を含む」で判定する。
  - `status`: プロセス管理のステータスが、選択したもの(複数可、`conditionStatuses`をJSON文字列で保存)の
    いずれかのとき。レコード側ではイベントの`record`から`type: 'STATUS'`のフィールドを探す
    (ステータスのフィールドコードはアプリごとに変えられるため)。設定画面のステータス一覧は、
    `kintone.app.getStatus()`が設定画面では使えないため`kintone.api()`で
    `GET /k/v1/preview/app/status.json`を呼ぶ(未反映の変更も含めるためpreview)。

### 見送った案: 厳密モード

「REST APIを管理者権限で実行し、緯度・経度フィールドのアクセス権を管理者のみ編集可にする」案を検討したが、
v2では見送った。管理者権限での書き込みは、`setProxyConfig()`にAPIトークンを保存し
`kintone.plugin.app.proxy()`で自アプリの`/k/v1/record.json`を呼ぶ方法になる(APIトークンでの操作は
Administratorの操作として扱われる)。しかしプロキシが制限できるのはURLの前方一致とHTTPメソッドだけで、
リクエストボディは制限できない。そのため開発者ツールを使える利用者は`kintone.plugin.app.proxy()`を
直接呼び出して、**このアプリの任意のレコード・任意のフィールドをAdministrator権限で(アクセス権を
無視して)書き換えられてしまう**。一方で、緯度・経度の改ざんにかかる手間は通常モード(`kintone.api()`を
呼ぶだけ)と変わらず、位置情報自体もブラウザの開発者ツールで偽装できる。防げるのはCSV読み込みや
利用者自身の認証情報によるREST APIなど「通常の経路」での書き換えにとどまり、新たに生まれる権限昇格の
リスクに見合わないと判断した(kintoneドキュメントMCP「プラグインから外部APIを実行する」
「外部APIの実行に必要な情報をプラグインへ保存する」「認証」で確認)。

### テスト

- ユニットテスト: `location-policy.test.js`・`button-condition.test.js`を追加し、`config-store.test.js`
  (v1設定の読み込み互換・壊れたJSON)・`config-validation.test.js`(表示条件のチェック)・
  `geo-error-message.test.js`(suffix)を拡張した。
- E2E: `e2e/v2-behavior.e2e.test.js`で、設定の保存と復元、「上書きしない」(地点Aで追加→地点Bで編集・保存
  →Aのまま)、上書きボタン(条件フィールドが空なら非表示→「訪問」なら表示→押すと地点Bに更新)を
  実環境で確認した。条件用に`geoc_cond`(文字列1行)をfixturesに追加した。ステータス条件は共有の
  テストアプリでプロセス管理を変えたくないため、ユニットテストだけで担保している。終了時にv2の設定を
  OFFに戻す(他のE2Eはv1相当の挙動を前提にしているため)。
- Puppeteerの`page.goto()`は、URLがハッシュまで同じだと再読み込みしない。REST APIで更新した直後に
  同じレコードの詳細画面を開き直す場合は、`about:blank`を挟む。
