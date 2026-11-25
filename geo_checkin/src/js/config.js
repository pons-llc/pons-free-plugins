(async (PLUGIN_ID) => {
  'use strict';

  const NS = window.GeoCheckin;

  const formEl = document.querySelector('.js-submit-settings');
  const cancelButtonEl = document.querySelector('.js-cancel-button');
  const latSelectEl = document.getElementById('js-latitude-field');
  const lngSelectEl = document.getElementById('js-longitude-field');
  const showMapEl = document.getElementById('js-show-map');
  const keepOnEditEl = document.getElementById('js-keep-on-edit');
  const showButtonEl = document.getElementById('js-show-overwrite-button');
  const conditionEl = document.getElementById('js-button-condition');
  const conditionFieldAreaEl = document.getElementById(
    'js-condition-field-area',
  );
  const conditionFieldEl = document.getElementById('js-condition-field');
  const conditionValueWrapEl = document.getElementById(
    'js-condition-value-wrap',
  );
  const conditionStatusAreaEl = document.getElementById(
    'js-condition-status-area',
  );
  const conditionStatusesEl = document.getElementById('js-condition-statuses');
  const noStatusWarningEl = document.getElementById('js-no-status-warning');
  const errorsEl = document.getElementById('js-errors');
  const noNumberWarningEl = document.getElementById('js-no-number-warning');

  if (!(
    formEl &&
    cancelButtonEl &&
    latSelectEl &&
    lngSelectEl &&
    showMapEl &&
    keepOnEditEl &&
    showButtonEl &&
    conditionEl &&
    conditionFieldAreaEl &&
    conditionFieldEl &&
    conditionValueWrapEl &&
    conditionStatusAreaEl &&
    conditionStatusesEl &&
    noStatusWarningEl &&
    errorsEl &&
    noNumberWarningEl
  )) {
    throw new Error('Required elements do not exist.');
  }

  const conditionTypeEls = Array.from(
    document.querySelectorAll('input[name="geoc-condition-type"]'),
  );

  // kintone.app.getFormFields() は REST APIのレスポンスではなく、その`properties`プロパティと
  // 同様の値(フィールドコードをキーにしたオブジェクトそのもの)を解決する。テーブル内のフィールドは
  // 各SUBTABLEエントリの`.fields`に入れ子で入っており、このObject.keys()の対象には含まれないため、
  // 自然にテーブル内のフィールドを除外できる(緯度・経度・表示条件はテーブル外のフィールドのみを想定)。
  const fields = await kintone.app.getFormFields();
  const numberFieldCodes = Object.keys(fields).filter(
    (code) => fields[code].type === 'NUMBER',
  );
  const conditionFieldCodes = Object.keys(fields).filter((code) =>
    NS.ButtonCondition.CONDITION_FIELD_TYPES.includes(fields[code].type),
  );

  if (numberFieldCodes.length === 0) {
    noNumberWarningEl.style.display = 'block';
  }

  // プロセス管理のステータス一覧。設定画面ではkintone.app.getStatus()(レコード画面等でのみ利用可)
  // が使えないため、REST API(動作テスト環境の設定=未反映の変更も含む)を使う。設定画面を開くのは
  // アプリ管理者のみなので、preview APIに必要なアプリ管理権限は満たしている。
  // レスポンスは { enable, states: { ステータス名: { name, index } }, ... }。
  const loadStatusNames = async () => {
    try {
      const resp = await kintone.api(
        kintone.api.url('/k/v1/preview/app/status.json', true),
        'GET',
        { app: kintone.app.getId() },
      );
      if (!resp || !resp.enable || !resp.states) {
        return [];
      }
      return Object.keys(resp.states)
        .map((key) => resp.states[key])
        .sort((a, b) => Number(a.index) - Number(b.index))
        .map((state) => state.name);
    } catch {
      return [];
    }
  };
  const statusNames = await loadStatusNames();

  const config = NS.ConfigStore.load(kintone.plugin.app.getConfig(PLUGIN_ID));

  const appendOption = (selectEl, value, label, selected) => {
    const optionEl = document.createElement('option');
    optionEl.value = value;
    optionEl.textContent = label;
    optionEl.selected = selected;
    selectEl.appendChild(optionEl);
  };

  const buildSelectOptions = (selectEl, values, selectedValue, emptyLabel) => {
    selectEl.innerHTML = '';
    appendOption(selectEl, '', emptyLabel, false);
    values.forEach((value) => {
      const label = fields[value] ? `${fields[value].label} (${value})` : value;
      appendOption(selectEl, value, label, value === selectedValue);
    });
  };

  buildSelectOptions(
    latSelectEl,
    numberFieldCodes,
    config.latitudeFieldCode,
    numberFieldCodes.length === 0
      ? '(数値フィールドがありません)'
      : '(選択してください)',
  );
  buildSelectOptions(
    lngSelectEl,
    numberFieldCodes,
    config.longitudeFieldCode,
    numberFieldCodes.length === 0
      ? '(数値フィールドがありません)'
      : '(選択してください)',
  );
  buildSelectOptions(
    conditionFieldEl,
    conditionFieldCodes,
    config.conditionFieldCode,
    '(フィールドを選択)',
  );

  // 条件値の入力欄。選択肢を持つフィールド(ラジオボタン・ドロップダウン・チェックボックス・複数選択)
  // はその選択肢から選ばせ、文字列(1行)・数値は自由入力にする。
  // getFormFields()の`options`は { 選択肢名: { label, index } } の形。
  const renderConditionValueInput = (fieldCode, currentValue) => {
    conditionValueWrapEl.innerHTML = '';
    const field = fields[fieldCode];
    if (field && field.options) {
      const selectEl = document.createElement('select');
      selectEl.className = 'kintoneplugin-select';
      selectEl.id = 'js-condition-value';
      appendOption(selectEl, '', '(値を選択)', false);
      Object.keys(field.options)
        .map((key) => field.options[key])
        .sort((a, b) => Number(a.index) - Number(b.index))
        .forEach((option) => {
          appendOption(
            selectEl,
            option.label,
            option.label,
            option.label === currentValue,
          );
        });
      conditionValueWrapEl.appendChild(selectEl);
      return;
    }
    const inputEl = document.createElement('input');
    inputEl.type = 'text';
    inputEl.id = 'js-condition-value';
    inputEl.className = 'kintoneplugin-input-text';
    inputEl.value = currentValue || '';
    inputEl.placeholder = '値';
    conditionValueWrapEl.appendChild(inputEl);
  };

  const getConditionValue = () => {
    const el = document.getElementById('js-condition-value');
    return el ? el.value : '';
  };

  const renderStatuses = (selected) => {
    conditionStatusesEl.innerHTML = '';
    noStatusWarningEl.style.display =
      statusNames.length === 0 ? 'block' : 'none';
    statusNames.forEach((name) => {
      const labelEl = document.createElement('label');
      labelEl.className = 'geoc-status-option';
      const checkboxEl = document.createElement('input');
      checkboxEl.type = 'checkbox';
      checkboxEl.className = 'js-condition-status';
      checkboxEl.value = name;
      checkboxEl.checked = selected.includes(name);
      labelEl.appendChild(checkboxEl);
      labelEl.appendChild(document.createTextNode(` ${name}`));
      conditionStatusesEl.appendChild(labelEl);
    });
  };

  const getSelectedStatuses = () =>
    Array.from(conditionStatusesEl.querySelectorAll('.js-condition-status'))
      .filter((el) => el.checked)
      .map((el) => el.value);

  const getConditionType = () => {
    const checked = conditionTypeEls.find((el) => el.checked);
    return checked ? checked.value : 'always';
  };

  // ボタン表示OFFのときは表示条件ごと隠し、選んだ条件の種類の入力欄だけを見せる。
  const updateConditionVisibility = () => {
    conditionEl.hidden = !showButtonEl.checked;
    const type = getConditionType();
    conditionFieldAreaEl.hidden = type !== 'field';
    conditionStatusAreaEl.hidden = type !== 'status';
  };

  // async関数内でawaitをまたいで代入しているためのeslint誤検知(genai_app_share/related_record_summary
  // 等の既存コードと同じ理由で無効化)。
  /* eslint-disable require-atomic-updates */
  showMapEl.checked = config.showMap;
  keepOnEditEl.checked = config.keepOnEdit;
  showButtonEl.checked = config.showOverwriteButton;
  /* eslint-enable require-atomic-updates */
  conditionTypeEls.forEach((el) => {
    el.checked = el.value === config.buttonConditionType;
  });
  renderConditionValueInput(config.conditionFieldCode, config.conditionValue);
  renderStatuses(config.conditionStatuses);
  updateConditionVisibility();

  showButtonEl.addEventListener('change', updateConditionVisibility);
  conditionTypeEls.forEach((el) =>
    el.addEventListener('change', updateConditionVisibility),
  );
  conditionFieldEl.addEventListener('change', () => {
    renderConditionValueInput(conditionFieldEl.value, '');
  });

  formEl.addEventListener('submit', (e) => {
    e.preventDefault();

    const newConfig = {
      latitudeFieldCode: latSelectEl.value,
      longitudeFieldCode: lngSelectEl.value,
      showMap: showMapEl.checked,
      keepOnEdit: keepOnEditEl.checked,
      showOverwriteButton: showButtonEl.checked,
      buttonConditionType: getConditionType(),
      conditionFieldCode: conditionFieldEl.value,
      conditionValue: getConditionValue(),
      conditionStatuses: getSelectedStatuses(),
    };

    const result = NS.ConfigValidation.validateConfig(newConfig, fields);
    if (!result.valid) {
      errorsEl.textContent = result.errors.join('\n');
      window.scrollTo(0, 0);
      return;
    }
    errorsEl.textContent = '';

    kintone.plugin.app.setConfig(NS.ConfigStore.serialize(newConfig), () => {
      alert('プラグインの設定を保存しました。アプリを更新してください。');
      window.location.href = '../../flow?app=' + kintone.app.getId();
    });
  });

  cancelButtonEl.addEventListener('click', () => {
    window.location.href = '../../' + kintone.app.getId() + '/plugin/';
  });
})(kintone.$PLUGIN_ID);
