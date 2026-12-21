(function (kintone) {
  'use strict';

  const { Classify, ConfigStore } = window.InquiryClassifier;
  const PLUGIN_ID = kintone.$PLUGIN_ID;
  const config = ConfigStore.load(kintone.plugin.app.getConfig(PLUGIN_ID));

  // 自動分類できなかったときは保存を止めず、分類を空のまま保存する(問い合わせの登録を優先する)。
  const notify = (message) => {
    window.alert(`${message}\n分類は空のまま保存します。`);
  };

  // kintone.plugin.app.proxy(): successCallback省略時は[body, status, headers]で解決し、通信自体の
  // 失敗時はレスポンスボディで棄却される(kintone_doc MCPで確認済み。PC/モバイルとも利用可)。
  // APIキーは設定画面でsetProxyConfig()により保存したx-goog-api-keyヘッダーとして、
  // URL前方一致・同一メソッドのときだけkintone側で付与される。dataは文字列で渡す。
  const classify = async (inquiry) => {
    const [body, status] = await kintone.plugin.app.proxy(
      PLUGIN_ID,
      Classify.DECISIONS_URL,
      'POST',
      { 'Content-Type': 'application/json' },
      JSON.stringify(Classify.buildRequest(inquiry)),
    );
    if (status < 200 || status >= 300) {
      return { error: Classify.errorMessage(status, body) };
    }
    const result = Classify.pickCategory(Classify.parseJson(body));
    console.info(
      `[inquiry_classifier] category=${result.label} confidence=${result.confidence}`,
    );
    return result;
  };

  // 保存時のイベントはPromiseを返すと解決まで保存を待ち、event.recordの書き換えが保存される
  // (kintone_doc MCPで確認済み: create.submitは「フィールドの値を書き換える」「Promise対応」に対応)。
  kintone.events.on(
    ['app.record.create.submit', 'mobile.app.record.create.submit'],
    async (event) => {
      const source = event.record[config.inquiryField];
      const target = event.record[config.categoryField];
      if (!source || !target) {
        return event;
      }
      // 利用者が自分でカテゴリを選んだ場合はそれを尊重する
      if (String(target.value || '').trim()) {
        return event;
      }
      const inquiry = String(source.value || '').trim();
      if (!inquiry) {
        return event;
      }

      try {
        const result = await classify(inquiry);
        if (result.error) {
          notify(result.error);
        } else if (result.label) {
          target.value = result.label;
        }
      } catch (err) {
        console.error('[inquiry_classifier] proxy failed', err);
        notify('AIへの接続に失敗したため、自動分類できませんでした。');
      }
      return event;
    },
  );
})(kintone);
