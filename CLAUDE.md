# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## リポジトリの目的

kintoneの無料プラグインを開発し、Cloudflare Pages(`site/`)で配布するためのリポジトリ。プラグインは各ディレクトリで完全に独立して管理する方針で、共通コードの共有パッケージやバンドラーは意図的に導入していない。新規プラグインを作る際は、既存プラグイン(`box_gdrive_iframe/`)のディレクトリ構成をコピーし、使えそうなコードは都度コピペする。

## ディレクトリ構成

- `<plugin_name>/idea.md` — そのプラグインの仕様メモ
- `<plugin_name>/src/` — `manifest.json`、`js/`、`css/`、`html/`、`image/`、`package.json`、`private.ppk`(署名鍵。git管理外)
- `<plugin_name>/src/dist/plugin.zip` — `cli-kintone plugin pack`の成果物(git管理外)
- `site/` — Cloudflare Pagesの公開ディレクトリ(サイト名「GovAppsプラグイン」。構成・デザインは`site-wire-frame.md`と姉妹サイト`~/Documents/govapps`を踏襲)。
  - `index.html` — トップページ。公開プラグインを`.plugin-card`として直接埋め込み(`data-category`/`data-tags`/`data-search`属性でクライアント側フィルタ)、キーワード・カテゴリ・タグ絞り込みとAI検索(`js/ai-search.js`、ブラウザ内で完結するベクトル検索)を提供する。`plugins.json`は機械可読な一覧として維持するが、`index.html`はこれを`fetch`しない(静的埋め込み)。
  - `about.html` / `faq.html` / `terms.html` / `privacypolicy.html` — 共通ページ
  - `css/51-modern-default.css`(kintone公式のプラグイン設定画面用CSS。いずれかのプラグインの`src/css/`からコピーして使い回す)、`css/style.css`(サイト全体のレイアウト)、`js/site.js`(ヘッダーメニュー・フィルタ・アコーディオン)、`js/ai-search.js`
  - `plugins/<name>/index.html` — プラグイン個別ページ(名称/概要/ユースケース(アコーディオン)/セットアップ手順/セキュリティレビューサマリ(アコーディオン)/設定画面スクショ/GitHubリンク/API実行数説明/改善要望リンク/関連kintoneサービスへの誘導、の構成で揃える)
  - `plugins/<name>/download.html` — ダウンロード計測用の中間ページ(直接`<name>.zip`をリンクせず、ここを経由させる)
  - `plugins/<name>/<name>.zip` — 実際の配布ファイル(git管理下)。ダウンロードした利用者がどのプラグインか分かるよう、`plugin.zip`ではなくプラグインのディレクトリ名をファイル名にする(2026-12-03変更。旧URL`.../plugin.zip`は`site/_redirects`で新しいファイルへ301転送している)。ビルド成果物は従来どおり`dist/plugin.zip`
  - `plugins/<name>/screenshots/config-screen.png` — 設定画面のスクリーンショット(E2Eテストで撮影、`scripts/e2e/common.js`の`screenshot()`参照)
  - `solutions/<slug>/index.html` — 検索意図(「kintoneで○○したい」)別の解決策ページ。「こんな方におすすめ」+「対応するプラグイン」(複数可)+「あわせて見たい解決策ページ/記事」の構成で揃える。`solutions/index.html`が一覧ハブ(SEO設計の詳細は`seo_idea.md`参照)。手順の実行版は`.claude/skills/solutions-page/SKILL.md`を参照(解決策ページを執筆する/S0xページを作ると依頼されたときに使う)
  - `articles/<slug>/index.html` — 特定のプラグイン/ユースケースを深掘りする記事ページ。`seo_idea.md`の「原因 → 標準機能でできるか → JavaScriptならどうするか → プラグインならどうするか → GovApps」という流れに沿って、「こんな方におすすめ」「標準機能でどこまでできるか」「JavaScript自作・他社(有料)プラグインとの比較、なぜGovAppsプラグインか(無料・広告なし・OSS・セキュリティレビュー済みという差別化を明示する。他社プラグインを名指しで批判はしない)」「プラグインでの実現方法(設定画面スクショ)」「実行結果(作成結果スクショ)」「対応するプラグイン」「あわせて見たい記事・解決策ページ」の構成で揃える。**「比較・なぜGovAppsか」のセクションは省略しないこと**(GovAppsの強みを伝える記事という目的上、プラグインの使い方だけを書いた記事にしない)。`articles/index.html`が一覧ハブ、`articles/organization-inquiry/`が実装例
- `articles/<slug>/setup.js` — その記事用に`ARTICLE_APP_ID`アプリをセットアップ・実行し、`site/articles/<slug>/screenshots/`にスクショを保存するスクリプト(`site/`配下ではなくリポジトリルート直下。`<plugin_name>/idea.md`と同じ「記事ごとに独立したディレクトリを持つ」方針)。`scripts/templates/article-setup.template.js`をコピーして作る。手順の実行版は`.claude/skills/article-app-setup/SKILL.md`を参照(記事用アプリをセットアップする/記事のスクリーンショットを撮ると依頼されたときに使う)
- `scripts/publish.sh <plugin_dir_name>` — 対象プラグインを`pnpm run build`し、生成された`dist/plugin.zip`を`site/plugins/<name>/<name>.zip`としてコピーしたうえで、`scripts/generate-feeds.js`を実行して`site/sitemap.xml`・`site/rss.xml`・`site/robots.txt`・`site/llms.txt`・`site/llms-full.txt`を再生成する
- `scripts/generate-feeds.js` — `site/plugins.json`(各エントリの`publishedAt`)・静的ページ一覧・`site/solutions/`と`site/articles/`配下のディレクトリを走査して`site/sitemap.xml`・`site/rss.xml`・`site/robots.txt`と、AI向けのサイト案内`site/llms.txt`(概要と全ページへのリンク)・`site/llms-full.txt`(プラグインページ等の本文をMarkdown化したもの。https://llmstxt.org の提案に沿う)を生成するNode製スクリプト(外部パッケージ不使用)。あわせて、sitemapに載る全ページの`<head>`へ`<link rel="canonical">`(sitemapと同じ正規URL)を自動で挿入する(新規ページに手で書く必要はない。ファイルのmtimeはlastmod/pubDateに使われるため、挿入時も元のmtimeを保つ)。`publish.sh`から自動実行されるほか、`node scripts/generate-feeds.js`単体でも再生成できる(solutions/articlesはプラグインのビルドを伴わないため、追加・更新した際は`publish.sh`を使わずこちらを直接実行してsitemapに反映させる)

新しいプラグインを公開するときは、上記の`site/plugins/<name>/`一式(`index.html`・`download.html`・`<name>.zip`・`screenshots/`)を用意したうえで、`site/plugins.json`にも1エントリ(id/name/description/version/publishedAt/zip/page/category/tags)を追加し、`site/index.html`の`.plugin-grid`と`window.__PLUGIN_CORPUS__`にもカードとAI検索用のコーパスを追加すること。`publishedAt`(`YYYY-MM-DD`)はサイトマップの`lastmod`とRSSの`pubDate`・掲載順に使われるため必須。手順の実行版は`.claude/skills/publish-site/SKILL.md`(サイトへの公開)を参照(プラグインをサイトに公開/一覧に追加すると依頼されたときに使う)。

新しい記事を書くときの流れ(詳細は`.claude/skills/article-app-setup/SKILL.md`参照): (1)`scripts/templates/article-setup.template.js`を`articles/<slug>/setup.js`としてコピーし、記事で使うプラグイン・デモ用フィールド・設定値・投入するレコードを書く、(2)`node articles/<slug>/setup.js`を実行し、`ARTICLE_APP_ID`アプリを白紙に戻してから実際にプラグインを設定・実行し、`site/articles/<slug>/screenshots/`にスクショを保存する、(3)`site/articles/<slug>/index.html`を書く(既存記事`articles/organization-inquiry/`が実装例)、(4)`site/articles/index.html`の一覧に追加し、対応するプラグインページ・関連する解決策ページから相互リンクを張る、(5)全ページのヘッダーメニューに`/articles`リンクが既に入っているため、記事一覧への導線自体は追加不要、(6)`node scripts/generate-feeds.js`を実行してsitemapに反映する。

## よく使うコマンド

パッケージマネージャーは**pnpm**を使う(npmではない)。各プラグインが独立して`node_modules`を持つ構成上、
同じdevDependency(`@kintone/cli`, `eslint`, `jest`等)を複数プラグイン分インストールすることになるが、
pnpmはパッケージ実体をグローバルストア(`~/.pnpm-store`)に1つだけ持ちハードリンクするため、
プラグイン数が増えてもディスク容量が線形に膨らまない。プラグイン間でコードやworkspace設定を共有するわけではなく、
あくまで「各プラグインが独立」という方針(上記)は変えていない。

プラグイン個別の作業は各`<plugin>/src`ディレクトリ内で実行する(`box_gdrive_iframe/src`, `fiscal_year_numbering/src`が実装例)。

```bash
cd <plugin>/src
pnpm install
pnpm run build      # cli-kintone plugin pack --private-key private.ppk --output dist/plugin.zip --input manifest.json
pnpm run develop    # build --watch
pnpm run upload     # cli-kintone plugin upload --input dist/plugin.zip --watch (検証環境アプリへの自動反映)
pnpm run lint       # eslint .
pnpm test           # jest(導入済みのプラグインのみ)
```

初回のみ、プラグインごとに署名鍵を生成する(生成済みなら不要、鍵は使い回す)。

```bash
pnpm run keygen     # cli-kintone plugin keygen --output private.ppk
```

リポジトリルートからは、ビルドして公開サイトへ配布物を反映する。

```bash
bash scripts/publish.sh <plugin_dir_name>
```

Cloudflare Pages側はビルドコマンドなし・公開ディレクトリ`site`で設定する(署名済みzipは事前にローカルでコピー済みのため、CF側のビルド環境に署名鍵を置く必要はない)。

## 開発方針(必須)

新規プラグインの実装・改修では以下を必ず守ること。手順の実行版は`.claude/skills/new-plugin/SKILL.md`
(新規プラグイン作成)を参照(新規プラグインを作る/追加すると依頼されたときに使う)。

1. **kintoneドキュメントMCP(`kintone_doc`)を必ず参照する** — JavaScript API/REST APIの仕様や挙動、注意点は実装前に必ずMCP経由で確認する。記憶だけで実装しない。
   - **既知の落とし穴: JavaScript APIの戻り値は対応するREST APIレスポンスのプロパティ名でラップされていない。** `kintone.app.getFormFields()`/`kintone.app.getFormLayout()`等のドキュメントには「Promiseの解決時に、REST APIの`properties`/`layout`プロパティ**と同様の値**が取得できます」とあるが、これは「戻り値そのものがそのプロパティの値」という意味であり、`{ properties: {...} }`や`{ layout: [...] }`のようにプロパティ名でラップされて返るわけではない(REST APIレスポンスをそのまま`kintone.api()`で受けた場合は逆にラップされている)。`resp.properties`や`resp.layout`のようにアクセスすると常に`undefined`になり、空配列/空オブジェクト扱いで処理が黙って何もしなくなるため気づきにくい。新しく`kintone.app.*`のJavaScript APIを使う箇所では、MCPで戻り値の形を確認したうえで、確認した内容をその場に一言コメントで残すこと(既存プラグインの`getFormFields()`呼び出し箇所の多くに同様のコメントがある。実例: `tab_layout`が`getFormLayout()`でこのラップ有無を誤り、「アンカーが選択できない」という不具合になった)。
   - **既知の落とし穴: `kintone.createDialog()`が返す`dialog.show()`のPromiseは、ダイアログが表示された時点ではなく、ユーザーが閉じた時点で解決される。** そのため、集計・保存等の処理を`kintone.showLoading('VISIBLE')`→(REST呼び出し)→`kintone.createDialog()`→`dialog.show()`→`kintone.showLoading('HIDDEN')`と丸ごと1つの`try/finally`で囲むと、ローディングのオーバーレイが「ダイアログを閉じるまで」表示されっぱなしになり、オーバーレイに遮られてユーザーがダイアログを閉じられず、ローディングが永久に消えなくなる(実例: `budget_meter`の集計ボタンで発生。`showLoading('HIDDEN')`は、REST呼び出し等の「データが揃うまで」の区間だけを囲み、ダイアログの構築・`dialog.show()`の前に呼ぶこと)。
2. **セキュリティレビュー** — [secureCodingGuideline.md](secureCodingGuideline.md)(XSS/CSSインジェクション対策、認証情報の保存先、外部スクリプトの扱いなどをまとめたkintoneセキュアコーディングガイドライン)を参照し、実装ごとにチェックリストを作成して確認する。
3. **JavaScript APIをREST APIより優先する** — 同じ目的を達成できる場合は`kintone.app.getFormFields()`や`kintone.app.getFormLayout()`のようなJavaScript APIを優先する。REST APIはJavaScript APIで実現できない場合のみ使い、その際もkintone自身への呼び出しに限り`kintone.api()`(内部向けラッパー)を使用する。生の`fetch`/`XHR`で直接URLを組み立てない。
4. **テスト駆動開発(TDD)** — Jestを用いたローカルのユニットテストを先に書いてから実装する。kintoneに依存しない純粋ロジックは`src/js/lib/`配下に切り出し、`src/__tests__/`でテストする(`fiscal_year_numbering`が実装例)。まだJestを導入していないプラグインでは、実装に着手する際にそのプラグインの`package.json`へ追加すること。
5. **プラグインアップローダーによる自動反映** — `npm run upload`(`cli-kintone plugin upload --watch`)で検証環境アプリへプラグインを自動適用しながら開発する。
6. **Puppeteerによる実環境テスト** — 検証環境(`KINTONE_DOMAIN`, 例: `https://lp950u96r3uk.cybozu.com`)上でPuppeteerを使い実際の画面操作を検証する。プラグイン設定画面のURLパターンは以下の通り。

   ```
   https://{KINTONE_DOMAIN}/k/admin/app/{appId}/plugin/config?pluginId={pluginId}
   ```

   共通処理とプラグイン固有のテストは分けて管理する。テストケース設計・スクリプト作成・コンソールエラー確認・
   スクリーンショット方針の詳細は`.claude/skills/e2e-test/SKILL.md`を参照(E2Eテストを書く/見直す際は
   このスキルを使うこと)。

   - `scripts/e2e/common.js` — 全プラグイン共通のヘルパー(`.env`読み込み、ログイン、プラグイン設定画面への遷移、
     `dist/plugin.zip`からのplugin ID取得、スクリーンショット保存)。puppeteer自体はrequireしない
     (このファイルは`node_modules`を持たないため。呼び出し元のプラグインが自分の`node_modules`から
     puppeteerを読み込み、生成した`page`をここの関数に渡す)。
   - `<plugin>/src/e2e/*.e2e.test.js` — そのプラグイン固有のシナリオ。`scripts/e2e/common.js`を
     相対パスで読み込んで使う。Jestを実行エンジンとして使い、ユニットテスト用の`jest.config.js`とは
     別に`jest.e2e.config.js`(`testMatch: e2e/**/*.e2e.test.js`)を用意する。
   - 実行は`pnpm run test:e2e`(内部で`jest --config jest.e2e.config.js`)。事前に`pnpm run build && pnpm run upload`で
     検証環境アプリにプラグインをアップロードしておく必要がある。
   - ログイン画面のセレクター(`scripts/e2e/common.js`の`login()`)は実環境未検証。初回実行時に調整すること。

7. **フィールドの確認は必須、作成は基本不要(ただしLOOKUPは例外)** — `TEST_APP_ID_1`・`TEST_APP_ID_2`は、どちらもkintoneの主要な項目タイプに対応したフィールドをあらかじめ用意済み。そのため`kintone.app.getFormFields()`等で現在のフィールド状況を確認したうえで、本当に不足している場合のみ`scripts/kintone-admin.js`の`ensureFormFields()`でAPI経由で追加する(冪等・既存フィールドは触らない)。**LOOKUP(ルックアップ)フィールドは両アプリとも未設定なので、ルックアップ関連プラグインのE2Eテストでは`ensureFormFields()`で都度作成する前提で設計する。** 詳細は`.claude/skills/e2e-test/SKILL.md`を参照。
8. **スクリーンショットは公開サイト用に1枚あれば良い** — Puppeteerでの動作確認時、代表的なテスト(通常は設定画面が開けることを確認するテスト)の中でスクリーンショットを1枚撮り、`site/plugins/<name>/`配下に保存して公開サイト(`index.html`)から参照できるようにする。全テストケース・全パターンごとに撮る必要はない。
9. **外部パッケージ・外部通信を使わない** — プラグインの実行コード(js/css)には外部ライブラリを一切組み込まず、vanilla JavaScriptのみで実装する。kintone以外のサーバーへの通信(fetch/XHRでの外部API呼び出し)も行わない。この方針により、依存パッケージの脆弱性監査(`npm audit`)や網羅的なクロスブラウザ検証は開発側の必須タスクとせず、個別の不具合は公開後に利用ユーザーからのGitHub Issue報告で対応する。ビルド用のdevDependency(`@kintone/cli`, `eslint`等)はプラグイン本体に含まれないため対象外。

## 検証環境(.env)

ルートの`.env`(git管理外)に検証環境の接続情報を保持する。

```
KINTONE_DOMAIN=
KINTONE_USERNAME=
KINTONE_PASSWORD=
TEST_APP_ID_1=570
TEST_APP_ID_2=571
ARTICLE_APP_ID=
```

- `TEST_APP_ID_1`/`TEST_APP_ID_2`は動作確認用に用意されたkintoneアプリのIDで、プラグイン設定・レコード操作の検証に使う。
- `ARTICLE_APP_ID`は`site/articles/`(STEP4)の記事本文用にプラグインの動作イメージを撮影する専用アプリのIDで、`TEST_APP_ID_1`/`TEST_APP_ID_2`と違い**記事を書くたびに白紙(フィールド・プラグイン・レコードなし)に戻して使い回す**。手順の実行版は`.claude/skills/article-app-setup/SKILL.md`を参照(記事用アプリをセットアップする/記事のスクリーンショットを撮ると依頼されたときに使う)。
- 認証情報はフロントエンドコードやプラグイン設定(`kintone.plugin.app.setConfig()`)には埋め込まない([secureCodingGuideline.md](secureCodingGuideline.md)参照)。

## ドキュメント作成について

このリポジトリ内で作成するドキュメント(idea.md、セキュリティチェックリスト、READMEなど)は日本語で作成する。
