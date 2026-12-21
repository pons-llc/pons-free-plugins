(async (PLUGIN_ID) => {
  'use strict';

  const { Classify, ConfigStore } = window.InquiryClassifier;

  // kintone.app.getFormFields() はREST APIのpropertiesと「同様の値」= フィールドコードをキーにした
  // オブジェクトそのものを解決する({properties: ...}でラップされない。CLAUDE.mdの既知の落とし穴)。
  // ドロップダウンのoptionsは {選択肢名: {label, index}} の形。
  const formFields = await kintone.app.getFormFields();
  const config = ConfigStore.load(kintone.plugin.app.getConfig(PLUGIN_ID));

  const $ = (id) => document.getElementById(id);
  const apiKeyEl = $('js-api-key');
  const errorsEl = $('js-errors');

  $('js-key-status').textContent = config.apiKeyConfigured
    ? 'APIキーは設定済みです。'
    : 'APIキーが未設定です。下の欄に入力して保存してください。';

  Classify.CATEGORIES.forEach((category) => {
    const li = document.createElement('li');
    li.textContent = category.description;
    $('js-categories').appendChild(li);
  });

  const buildSelect = (selectEl, types, selected) => {
    selectEl.textContent = '';
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = '(選択してください)';
    selectEl.appendChild(placeholder);
    Object.values(formFields)
      .filter((f) => types.includes(f.type))
      .forEach((f) => {
        const option = document.createElement('option');
        option.value = f.code;
        option.textContent = `${f.label} (${f.code})`;
        option.selected = f.code === selected;
        selectEl.appendChild(option);
      });
  };
  buildSelect(
    $('js-inquiry-field'),
    ConfigStore.INQUIRY_TYPES,
    config.inquiryField,
  );
  buildSelect(
    $('js-category-field'),
    ConfigStore.CATEGORY_TYPES,
    config.categoryField,
  );

  // 外部APIの実行に必要な情報をプラグインへ保存するAPI(設定画面でのみ実行可、kintone_doc MCPで確認済み)
  const saveApiKey = (apiKey) =>
    new Promise((resolve) => {
      kintone.plugin.app.setProxyConfig(
        Classify.DECISIONS_URL,
        'POST',
        { 'x-goog-api-key': apiKey },
        {},
        () => resolve(),
      );
    });

  document.querySelector('.js-cancel-button').addEventListener('click', () => {
    window.location.href = `../../${kintone.app.getId()}/plugin/`;
  });

  document
    .querySelector('.js-submit-settings')
    .addEventListener('submit', async (e) => {
      e.preventDefault();
      const next = {
        ...config,
        inquiryField: $('js-inquiry-field').value,
        categoryField: $('js-category-field').value,
      };
      const apiKey = apiKeyEl.value.trim();
      const errors = ConfigStore.validate(next, formFields, {
        apiKeyEntered: apiKey !== '',
      });
      if (errors.length > 0) {
        errorsEl.textContent = errors.join('\n');
        window.scrollTo(0, 0);
        return;
      }
      errorsEl.textContent = '';
      if (apiKey) {
        await saveApiKey(apiKey);
        next.apiKeyConfigured = true;
      }
      kintone.plugin.app.setConfig(ConfigStore.serialize(next), () => {
        alert('プラグインの設定を保存しました。アプリを更新してください。');
        window.location.href = `../../flow?app=${kintone.app.getId()}`;
      });
    });
})(kintone.$PLUGIN_ID);
