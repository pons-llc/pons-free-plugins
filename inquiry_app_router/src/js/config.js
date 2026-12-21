(async (PLUGIN_ID) => {
  'use strict';

  const NS = window.InquiryAppRouter;
  const { ConfigStore, DecisionRequest } = NS;

  // kintone.app.getFormFields() はREST APIレスポンスのpropertiesと「同様の値」= フィールドコードを
  // キーにした平坦なオブジェクトそのものを解決する({properties: ...}でラップされない。
  // CLAUDE.mdの既知の落とし穴、kintone_doc MCPで確認済み)。
  const formFields = await kintone.app.getFormFields();
  const fieldInfoByCode = {};
  Object.values(formFields).forEach((f) => {
    fieldInfoByCode[f.code] = { type: f.type, label: f.label };
  });

  // kintone.app.getFormLayout() はREST APIのlayoutと同様の値 = 配列そのものを解決する
  // ({layout: [...]}でラップされない)。GROUP内も再帰的に走査してスペース(SPACER)のelementIdを集める。
  const collectSpaceElementIds = (rows) => {
    const ids = [];
    (rows || []).forEach((row) => {
      (row.fields || []).forEach((field) => {
        if (field.type === 'SPACER' && field.elementId) {
          ids.push(field.elementId);
        }
      });
      if (row.type === 'GROUP') {
        ids.push(...collectSpaceElementIds(row.layout));
      }
    });
    return ids;
  };
  const formLayout = await kintone.app.getFormLayout();
  const spaceIds = collectSpaceElementIds(formLayout);

  const config = ConfigStore.load(kintone.plugin.app.getConfig(PLUGIN_ID));

  const $ = (id) => document.getElementById(id);
  const formEl = document.querySelector('.js-submit-settings');
  const errorsEl = $('js-errors');
  const apiKeyEl = $('js-api-key');

  $('js-key-status').textContent = config.apiKeyConfigured
    ? 'APIキーは設定済みです。'
    : 'APIキーが未設定です。下の欄に入力して保存してください。';

  // 選択肢の表示名(フィールド名)はアプリ管理者が付けたものなのでtextContentで出す。
  const buildSelect = (selectEl, items, selected) => {
    selectEl.textContent = '';
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = '(選択しない)';
    selectEl.appendChild(placeholder);
    items.forEach((item) => {
      const option = document.createElement('option');
      option.value = item.code;
      option.textContent =
        item.label === item.code ? item.code : `${item.label} (${item.code})`;
      option.selected = item.code === selected;
      selectEl.appendChild(option);
    });
  };

  const fieldsOfTypes = (types) =>
    Object.values(formFields)
      .filter((f) => types.includes(f.type))
      .map((f) => ({ code: f.code, label: f.label }));

  const FIELD_SELECTS = {
    inquiryField: 'js-inquiry-field',
    resultIdField: 'js-result-id-field',
    resultNameField: 'js-result-name-field',
    resultLinkField: 'js-result-link-field',
    resultListField: 'js-result-list-field',
  };
  ConfigStore.FIELD_RULES.forEach((rule) => {
    buildSelect(
      $(FIELD_SELECTS[rule.key]),
      fieldsOfTypes(rule.types),
      config[rule.key],
    );
  });
  buildSelect(
    $('js-button-space'),
    spaceIds.map((id) => ({ code: id, label: id })),
    config.buttonSpace,
  );

  $('js-button-label').value = config.buttonLabel;
  $('js-top-n').value = String(config.topN);
  $('js-threshold').value = String(Math.round(config.threshold * 100));
  $('js-space-ids').value = config.spaceIds;
  $('js-exclude-app-ids').value = config.excludeAppIds;
  $('js-desc-max-length').value = String(config.descMaxLength);
  $('js-cache-minutes').value = String(config.cacheMinutes);
  $('js-token-budget').value = String(config.tokenBudget);

  const readNumber = (id) => {
    const raw = $(id).value.trim();
    return raw === '' ? NaN : Number(raw);
  };

  const readForm = () => {
    const next = { ...config };
    Object.keys(FIELD_SELECTS).forEach((key) => {
      next[key] = $(FIELD_SELECTS[key]).value;
    });
    next.buttonSpace = $('js-button-space').value;
    next.buttonLabel =
      $('js-button-label').value.trim() || ConfigStore.DEFAULTS.buttonLabel;
    next.topN = readNumber('js-top-n');
    // 画面では%(整数)で入力し、保存は0.01〜0.99の確率にする
    next.threshold = readNumber('js-threshold') / 100;
    next.spaceIds = $('js-space-ids').value.trim();
    next.excludeAppIds = $('js-exclude-app-ids').value.trim();
    next.descMaxLength = readNumber('js-desc-max-length');
    next.cacheMinutes = readNumber('js-cache-minutes');
    next.tokenBudget = readNumber('js-token-budget');
    return next;
  };

  // 外部APIの実行に必要な情報をプラグインへ保存するAPI(プラグイン設定画面でのみ実行可。
  // kintone_doc MCPで確認済み)。URL・メソッドの組が同じなら上書きされる。保存したヘッダーは、
  // レコード画面のkintone.plugin.app.proxy()でURLが前方一致・メソッドが同一のときだけ付与される。
  const saveApiKey = (apiKey) =>
    new Promise((resolve) => {
      kintone.plugin.app.setProxyConfig(
        DecisionRequest.DECISIONS_URL,
        'POST',
        { 'x-goog-api-key': apiKey },
        {},
        () => resolve(),
      );
    });

  document.querySelector('.js-cancel-button').addEventListener('click', () => {
    window.location.href = `../../${kintone.app.getId()}/plugin/`;
  });

  formEl.addEventListener('submit', async (e) => {
    e.preventDefault();
    const next = readForm();
    const apiKey = apiKeyEl.value.trim();
    const errors = ConfigStore.validate(next, fieldInfoByCode, {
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
