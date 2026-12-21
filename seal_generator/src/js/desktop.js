(function (global, kintone) {
  'use strict';

  const NS = global.SealGenerator;
  const { SealData, SealText, SealSvg, RecordParams, StyleFields } = NS;
  const config = NS.ConfigStore.load(
    kintone.plugin.app.getConfig(kintone.$PLUGIN_ID),
  );
  if (!config.sealFieldCode) {
    return;
  }

  const PNG_SIZE = 1024;

  // ヘッダーメニュースペースは他のプラグインも使うため、専用の入れ物を1つ作ってその中だけを描き直す
  const getContainer = () => {
    const spaceEl = kintone.app.record.getHeaderMenuSpaceElement();
    if (!spaceEl) {
      return null;
    }
    let containerEl = spaceEl.querySelector('.sealg-header');
    if (!containerEl) {
      containerEl = document.createElement('div');
      containerEl.className = 'sealg-header';
      spaceEl.appendChild(containerEl);
    }
    containerEl.replaceChildren();
    return containerEl;
  };

  const createButton = (text, onClick) => {
    const buttonEl = document.createElement('button');
    buttonEl.type = 'button';
    buttonEl.className = 'sealg-button';
    buttonEl.textContent = text;
    buttonEl.addEventListener('click', onClick);
    return buttonEl;
  };

  const download = (blob, fileName) => {
    const url = URL.createObjectURL(blob);
    const linkEl = document.createElement('a');
    linkEl.href = url;
    linkEl.download = fileName;
    linkEl.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  // 背景が透明のPNGにする。元がSVGなので拡大しても荒れない。
  const toPngBlob = async (svg) => {
    const imageEl = new Image();
    imageEl.src = SealData.toDataUri(svg);
    await imageEl.decode();
    const canvasEl = document.createElement('canvas');
    canvasEl.width = PNG_SIZE;
    canvasEl.height = PNG_SIZE;
    canvasEl.getContext('2d').drawImage(imageEl, 0, 0, PNG_SIZE, PNG_SIZE);
    return new Promise((resolve, reject) => {
      canvasEl.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(new Error('PNGへの変換に失敗しました')),
        'image/png',
      );
    });
  };

  const createDownloadButtons = (svg) => {
    const params = SealData.readParams(svg);
    return [
      createButton('PNGで保存', async () => {
        try {
          download(await toPngBlob(svg), SealData.toFileName(params, 'png'));
        } catch {
          alert('PNGへの変換に失敗しました。「SVGで保存」をお試しください。');
        }
      }),
      createButton('SVGで保存', () => {
        download(
          new Blob([svg], { type: 'image/svg+xml' }),
          SealData.toFileName(params, 'svg'),
        );
      }),
    ];
  };

  const render = (value, isEditable, notice) => {
    const containerEl = getContainer();
    if (!containerEl) {
      return;
    }
    const hasSeal = SealData.isSeal(value);
    if (hasSeal) {
      const imageEl = document.createElement('img');
      imageEl.className = 'sealg-image';
      imageEl.alt = '印影';
      imageEl.width = config.displaySize;
      imageEl.height = config.displaySize;
      // <img>で読み込んだSVGの中ではスクリプトも外部読み込みも動かない
      imageEl.src = SealData.toDataUri(value);
      containerEl.appendChild(imageEl);
    } else if (value) {
      const messageEl = document.createElement('p');
      messageEl.className = 'sealg-message';
      messageEl.textContent =
        '印影のフィールドに、このプラグインで作った印影以外のデータが入っているため表示できません。';
      containerEl.appendChild(messageEl);
    }

    if (notice) {
      const noticeEl = document.createElement('p');
      noticeEl.className = 'sealg-message sealg-message-error';
      noticeEl.textContent = notice;
      containerEl.appendChild(noticeEl);
    }

    const actionsEl = document.createElement('div');
    actionsEl.className = 'sealg-actions';
    if (isEditable) {
      actionsEl.appendChild(
        createButton(hasSeal ? '印鑑を作り直す' : '印鑑を作成', openDialog),
      );
      if (value) {
        actionsEl.appendChild(createButton('印影を消す', () => writeSeal('')));
      }
    }
    if (hasSeal) {
      actionsEl.append(...createDownloadButtons(value));
    }
    if (actionsEl.childElementCount > 0) {
      containerEl.appendChild(actionsEl);
    }
  };

  // フィールドに入れるだけで、レコードの保存は利用者の操作に任せる(キャンセルすれば元に戻る)
  const writeSeal = (svg, params) => {
    const current = kintone.app.record.get();
    const field = current.record[config.sealFieldCode];
    if (!field) {
      return;
    }
    field.value = svg;
    if (params && config.useStyleFields) {
      const values = StyleFields.toValues(params, current.record);
      Object.keys(values).forEach((code) => {
        current.record[code].value = values[code];
      });
    }
    kintone.app.record.set(current);
    render(svg, true);
  };

  let isDialogOpen = false;
  const openDialog = async () => {
    if (isDialogOpen) {
      return;
    }
    isDialogOpen = true;
    try {
      const { record } = kintone.app.record.get();
      const sealField = record[config.sealFieldCode];
      const source = RecordParams.readSource(record, config);
      const saved = SealData.readParams(sealField && sealField.value);
      const styled = config.useStyleFields
        ? StyleFields.apply(saved || config.defaults, record)
        : saved || config.defaults;
      const form = NS.SealForm.create({
        // 作成済みなら手で直した内容を優先する(フィールドの値にそろえるボタンはフォームにある)
        params: saved ? styled : RecordParams.applySource(styled, source),
        source,
        textNote: '空白で区切ると、そこで列が変わります(丸印を除く)。',
      });
      const dialog = await kintone.createDialog({
        title: '印鑑を作成',
        body: form.element,
        okButtonText: 'この印影を使う',
        showCancelButton: true,
        cancelButtonText: 'キャンセル',
        showCloseButton: true,
        beforeClose: (action) => action !== 'OK' || !!form.getSvg(),
      });
      // show()はダイアログが閉じたときに解決する。閉じた後もダイアログの要素は画面に残るため、
      // 開き直したときに同じidの入力欄が重複しないようフォームを取り除く。
      const action = await dialog.show();
      form.element.remove();
      if (action === 'OK') {
        writeSeal(form.getSvg(), form.getParams());
      }
    } finally {
      // eslint-disable-next-line require-atomic-updates
      isDialogOpen = false;
    }
  };

  kintone.events.on(
    [
      'app.record.create.show',
      'app.record.edit.show',
      'app.record.detail.show',
    ],
    (event) => {
      // 閲覧権限がないフィールドはrecordに含まれない
      const field = event.record[config.sealFieldCode];
      if (!field) {
        return event;
      }
      if (config.hideSealField) {
        kintone.app.record.setFieldShown(config.sealFieldCode, false);
      }
      render(field.value, event.type !== 'app.record.detail.show');
      return event;
    },
  );

  // 見た目のフィールドを直接変えたとき、作成済みの印影をその内容で作り直す。
  // record.set()で値を書いたときもこのイベントは発生するが、同じ内容なら同じSVGになるため影響しない。
  const restyle = (event) => {
    const { record } = event;
    const field = record[config.sealFieldCode];
    const saved = SealData.readParams(field && field.value);
    if (!saved) {
      return event;
    }
    const params = RecordParams.changeStyle(
      saved,
      StyleFields.apply(saved, record),
      RecordParams.readSource(record, config),
    );
    const errors = SealText.validate(params);
    if (errors.length > 0) {
      render(
        field.value,
        true,
        `印影は変更前のままです。${errors.join('')}「印鑑を作り直す」から文字を直してください。`,
      );
      return event;
    }
    field.value = SealSvg.render(params, NS.SealForm.glyphStore).svg;
    render(field.value, true);
    return event;
  };
  if (config.useStyleFields) {
    kintone.events.on(
      StyleFields.CODES.flatMap((code) => [
        `app.record.create.change.${code}`,
        `app.record.edit.change.${code}`,
      ]),
      restyle,
    );
  }

  // 一覧のインライン編集で印影のデータを誤って書き換えないようにする
  kintone.events.on('app.record.index.edit.show', (event) => {
    const field = event.record[config.sealFieldCode];
    if (field) {
      field.disabled = true;
    }
    return event;
  });
})(window, kintone);
