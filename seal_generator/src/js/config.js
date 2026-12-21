(async (PLUGIN_ID) => {
  'use strict';

  const NS = window.SealGenerator;
  const byId = (id) => document.getElementById(id);
  const sealFieldEl = byId('js-seal-field');
  const textFieldEl = byId('js-text-field');
  const innerFieldEl = byId('js-inner-field');
  const bulkEl = byId('js-show-bulk-button');
  const styleEl = byId('js-use-style-fields');
  const saveEl = byId('js-save');
  const hideEl = byId('js-hide-seal-field');
  const sizeEl = byId('js-display-size');
  const errorsEl = byId('js-errors');

  const config = NS.ConfigStore.load(kintone.plugin.app.getConfig(PLUGIN_ID));

  const appendOption = (selectEl, value, label) => {
    const optionEl = document.createElement('option');
    optionEl.value = value;
    optionEl.textContent = label;
    selectEl.appendChild(optionEl);
  };

  // kintone.app.getFormFields()の戻り値は、フィールドコードをキーにしたオブジェクトそのもの
  // (REST APIと違って`properties`でラップされない)。テーブル内のフィールドはSUBTABLEの
  // `.fields`に入っているため、ここには現れない。
  const fields = await kintone.app.getFormFields();
  const fillFieldOptions = (selectEl, isTarget, selected, emptyLabel) => {
    appendOption(selectEl, '', emptyLabel);
    Object.keys(fields)
      .filter((code) => isTarget(fields[code]))
      .forEach((code) =>
        appendOption(selectEl, code, `${fields[code].label} (${code})`),
      );
    // 保存後に削除されたフィールドは選択肢にないため、未選択に戻る
    selectEl.value = selected;
    if (selectEl.selectedIndex < 0) {
      selectEl.value = '';
    }
  };
  fillFieldOptions(
    sealFieldEl,
    NS.ConfigValidation.isSealField,
    config.sealFieldCode,
    '(選択してください)',
  );
  fillFieldOptions(
    textFieldEl,
    NS.ConfigValidation.isTextField,
    config.textFieldCode,
    '(対応させない)',
  );
  fillFieldOptions(
    innerFieldEl,
    NS.ConfigValidation.isTextField,
    config.innerFieldCode,
    '(対応させない)',
  );
  NS.ConfigStore.DISPLAY_SIZES.forEach((size) =>
    appendOption(sizeEl, String(size), `${size}px`),
  );

  sizeEl.value = String(config.displaySize);
  hideEl.checked = config.hideSealField;
  styleEl.checked = config.useStyleFields;
  bulkEl.checked = config.showBulkButton;

  // 印影の文字は設定画面では空でもよい(レコード側で入力する)。プレビューが空にならないよう、
  // 初めて開いたときは見本の文字を入れておく。
  const form = NS.SealForm.create({
    params: config.sealFieldCode
      ? config.defaults
      : { ...config.defaults, text: '山田' },
    textNote:
      '対応するフィールドが空のとき(または対応させていないとき)の初期値です。空白で区切ると、そこで列が変わります(丸印を除く)。',
  });
  byId('js-defaults').appendChild(form.element);

  // 足りない見た目のフィールドをフォームに追加する。追加もプラグインの設定も動作テスト環境に入り、
  // 利用者が「アプリを更新」したときに一緒に反映される(ここでは運用環境へ反映しない)。
  const addStyleFields = async () => {
    const app = kintone.app.getId();
    const url = kintone.api.url('/k/v1/preview/app/form/fields.json', true);
    const current = await kintone.api(url, 'GET', { app });
    const { properties, conflicts } = NS.StyleFields.plan(current.properties);
    if (conflicts.length > 0) {
      throw new Error(
        `フィールドコード「${conflicts.join('」「')}」が、種類や選択肢の異なるフィールドで使われています。フィールドコードを変更するか、「見た目をフィールドで管理」をオフにしてください。`,
      );
    }
    const added = Object.keys(properties);
    if (added.length > 0) {
      await kintone.api(url, 'POST', {
        app,
        properties,
        revision: current.revision,
      });
    }
    return added;
  };

  const showErrors = (text) => {
    errorsEl.textContent = text;
    errorsEl.scrollIntoView();
  };

  document
    .querySelector('.js-submit-settings')
    .addEventListener('submit', async (e) => {
      e.preventDefault();
      const newConfig = {
        sealFieldCode: sealFieldEl.value,
        textFieldCode: textFieldEl.value,
        innerFieldCode: innerFieldEl.value,
        useStyleFields: styleEl.checked,
        showBulkButton: bulkEl.checked,
        hideSealField: hideEl.checked,
        displaySize: Number(sizeEl.value),
        defaults: form.getParams(),
      };
      const result = NS.ConfigValidation.validateConfig(newConfig, fields);
      errorsEl.textContent = '';
      if (!result.valid) {
        showErrors(result.errors.join('\n'));
        return;
      }
      saveEl.disabled = true;
      let added = [];
      try {
        added = newConfig.useStyleFields ? await addStyleFields() : [];
      } catch (err) {
        showErrors(
          `見た目のフィールドを追加できなかったため、設定は保存していません。\n${(err && err.message) || ''}`,
        );
        saveEl.disabled = false;
        return;
      }
      kintone.plugin.app.setConfig(NS.ConfigStore.serialize(newConfig), () => {
        alert(
          `プラグインの設定を保存しました。${added.length > 0 ? `フォームの末尾に${added.length}個のフィールドを追加しました。` : ''}アプリを更新してください。`,
        );
        window.location.href = '../../flow?app=' + kintone.app.getId();
      });
    });

  document.querySelector('.js-cancel-button').addEventListener('click', () => {
    window.location.href = '../../' + kintone.app.getId() + '/plugin/';
  });
})(kintone.$PLUGIN_ID);
