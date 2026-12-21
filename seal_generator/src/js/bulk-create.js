(function (global, kintone) {
  'use strict';

  // 一覧画面の「印鑑を一括作成」。絞り込み条件に合うレコードの印影をまとめて作る。
  // 複数レコードの読み書きはJavaScript APIではできないため、kintone.api()でREST APIを使う
  // (実行した利用者自身の権限で動く)。
  const NS = global.SealGenerator;
  const { Bulk, RecordParams, SealSvg, StyleFields } = NS;
  const config = NS.ConfigStore.load(
    kintone.plugin.app.getConfig(kintone.$PLUGIN_ID),
  );
  if (
    !config.sealFieldCode ||
    !config.textFieldCode ||
    !config.showBulkButton
  ) {
    return;
  }

  const call = (path, method, body) =>
    kintone.api(kintone.api.url(path, true), method, body);
  const CURSOR = '/k/v1/records/cursor.json';
  const sourceFields = [config.textFieldCode, config.innerFieldCode].filter(
    Boolean,
  );

  const createChoice = (value, labelText, checked) => {
    const labelEl = document.createElement('label');
    labelEl.className = 'sealg-choice';
    const inputEl = document.createElement('input');
    inputEl.type = 'radio';
    inputEl.name = 'sealg-bulk-mode';
    inputEl.value = value;
    inputEl.checked = checked;
    labelEl.append(inputEl, ` ${labelText}`);
    return labelEl;
  };

  const createParagraph = (className, text) => {
    const el = document.createElement('p');
    el.className = className;
    el.textContent = text;
    return el;
  };

  // 戻り値: 実行するなら{ params, overwrite, ignoreStyleFields }、やめるならnull
  const askOptions = async (total, sample) => {
    const bodyEl = document.createElement('div');
    bodyEl.className = 'sealg-bulk';
    const overwriteEl = createChoice(
      'all',
      'すべてのレコードで作り直す(作成済みの印影は上書きされ、元に戻せません)',
      false,
    );
    const form = NS.SealForm.create({
      params: RecordParams.applySource(config.defaults, sample),
      source: sample,
      isBulk: true,
    });
    bodyEl.append(
      createParagraph(
        'sealg-bulk-lead',
        `現在の一覧の絞り込み条件に合う${total}件が対象です。印影の文字は、レコードごとにフィールドの値を使います。`,
      ),
      createChoice('missing', '印影がないレコードだけ作成する', true),
      overwriteEl,
      form.element,
    );
    const ignoreEl = document.createElement('input');
    ignoreEl.type = 'checkbox';
    if (config.useStyleFields) {
      const labelEl = document.createElement('label');
      labelEl.className = 'sealg-choice';
      labelEl.append(
        ignoreEl,
        ' レコードの見た目のフィールドを使わず、すべて下の設定にそろえる(オフのときは、フィールドが空の項目だけ下の設定を使います)',
      );
      form.element.before(labelEl);
    }
    const dialog = await kintone.createDialog({
      title: '印鑑を一括作成',
      body: bodyEl,
      okButtonText: '一括作成する',
      showCancelButton: true,
      cancelButtonText: 'キャンセル',
      showCloseButton: true,
    });
    const action = await dialog.show();
    const options = {
      // 中央の文字は、フィールドが空のレコードで使う値として画面の入力をそのまま渡す
      params: form.getParams(),
      overwrite: overwriteEl.querySelector('input').checked,
      ignoreStyleFields: ignoreEl.checked,
    };
    // 閉じたダイアログの要素は画面に残るため取り除く
    bodyEl.remove();
    return action === 'OK' ? options : null;
  };

  const showResult = async (text) => {
    const dialog = await kintone.createDialog({
      title: '一括作成の結果',
      body: createParagraph('sealg-result', text),
      okButtonText: '閉じる',
    });
    await dialog.show();
  };

  const execute = async (app, condition, options) => {
    // 自動作成したフィールドが後から削除されていても動くよう、今あるものだけを読む
    // (kintone.app.getFormFields()の戻り値はフィールドコードをキーにしたオブジェクトそのもの)
    const formFields = config.useStyleFields
      ? await kintone.app.getFormFields()
      : {};
    const styleCodes = StyleFields.CODES.filter((code) => formFields[code]);
    const plan = await Bulk.collect(
      {
        createCursor: () =>
          call(CURSOR, 'POST', {
            app,
            fields: [
              '$id',
              '$revision',
              config.sealFieldCode,
              ...sourceFields,
              ...styleCodes,
            ],
            query: `${condition} order by $id asc`.trim(),
            size: 500,
          }),
        getCursor: (id) => call(CURSOR, 'GET', { id }),
        deleteCursor: (id) => call(CURSOR, 'DELETE', { id }),
      },
      { config, ...options },
    );
    const result = await Bulk.write(plan.target, {
      render: (params) => SealSvg.render(params, NS.SealForm.glyphStore).svg,
      putRecords: (records) =>
        call('/k/v1/records.json', 'PUT', {
          app,
          records: records.map(({ id, revision, svg, values }) => ({
            id,
            revision,
            record: {
              ...Object.fromEntries(
                Object.keys(values).map((code) => [
                  code,
                  { value: values[code] },
                ]),
              ),
              [config.sealFieldCode]: { value: svg },
            },
          })),
        }),
    });
    return { updated: result.updated, text: Bulk.summarize(plan, result) };
  };

  const run = async () => {
    const app = kintone.app.getId();
    // 画面上で追加した絞り込みも含む条件。条件なしの一覧では空文字
    const condition = kintone.app.getQueryCondition() || '';
    const { records, totalCount } = await call('/k/v1/records.json', 'GET', {
      app,
      fields: ['$id', ...sourceFields],
      query: `${condition} order by $id asc limit 20`.trim(),
      totalCount: true,
    });
    const total = Number(totalCount);
    if (total === 0) {
      alert('この一覧には対象のレコードがありません。');
      return;
    }
    const sample = records
      .map((record) => RecordParams.readSource(record, config))
      .find((source) => source.text) || { text: '山田', innerText: '' };
    const options = await askOptions(total, sample);
    if (!options) {
      return;
    }

    // 結果のダイアログはユーザーが閉じるまで解決しないため、ローディングはその前に必ず消す
    let outcome;
    kintone.showLoading('VISIBLE');
    try {
      outcome = await execute(app, condition, options);
    } finally {
      kintone.showLoading('HIDDEN');
    }
    await showResult(outcome.text);
    if (outcome.updated > 0) {
      window.location.reload();
    }
  };

  kintone.events.on('app.record.index.show', (event) => {
    const spaceEl = kintone.app.getHeaderMenuSpaceElement();
    // 一覧の切り替えなどでイベントは繰り返し発火する
    if (!spaceEl || spaceEl.querySelector('.sealg-bulk-button')) {
      return event;
    }
    const buttonEl = document.createElement('button');
    buttonEl.type = 'button';
    buttonEl.className = 'sealg-button sealg-bulk-button';
    buttonEl.textContent = '印鑑を一括作成';
    buttonEl.addEventListener('click', async () => {
      buttonEl.disabled = true;
      try {
        await run();
      } catch (err) {
        alert(
          `一括作成を中断しました。${(err && err.message) || ''}\n一部のレコードは作成済みの場合があります。`,
        );
      } finally {
        buttonEl.disabled = false;
      }
    });
    spaceEl.appendChild(buttonEl);
    return event;
  });
})(window, kintone);
