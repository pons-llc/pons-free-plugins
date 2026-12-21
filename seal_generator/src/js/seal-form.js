(function (global) {
  'use strict';

  // 印影の内容を入力するフォームとプレビュー。設定画面(既定値の編集)とレコード画面の作成ダイアログで
  // 同じものを使う。値はすべてcreateElement()とtextContent/valueで扱い、HTMLとして解釈しない。
  const NS = global.SealGenerator;
  const { SealParams, SealText, SealSvg, SealData } = NS;

  // 同梱フォントの索引はページ内で1つを使い回す
  const glyphStore = NS.GlyphStore.create(NS.GlyphData);

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text) {
      node.textContent = text;
    }
    return node;
  };

  // options:
  //   params     … 初期値
  //   source     … 対応するフィールドの値 { text, innerText }。印影の文字を手で直していない間は、
  //                 種類の切り替えに合わせて初期値(認印は名字だけ、など)を作り直す
  //   isBulk     … 一括作成用。印影の文字はレコードごとに決まるので入力させず、見本として扱う
  //   textNote   … 印影の文字の入力欄に添える説明
  const create = ({
    params: initial,
    source = { text: '', innerText: '' },
    textNote = '',
    isBulk = false,
  }) => {
    const params = SealParams.normalize(initial);
    let lastResult = { svg: '', missing: [] };

    const rootEl = el('div', 'sealg-form');
    const fieldsEl = el('div', 'sealg-fields');
    const previewAreaEl = el('div', 'sealg-preview');
    const previewEl = el('img', 'sealg-preview-image');
    previewEl.alt = '印影のプレビュー';
    const messageEl = el('p', 'sealg-message');
    messageEl.setAttribute('role', 'status');
    previewAreaEl.append(previewEl, messageEl);
    rootEl.append(fieldsEl, previewAreaEl);

    const addRow = (name, labelText, controls, note) => {
      const rowEl = el('div', 'sealg-row');
      const labelEl = el('label', 'sealg-label', labelText);
      const bodyEl = el('div', 'sealg-control');
      controls.forEach((control) => bodyEl.appendChild(control));
      const target = controls[0];
      if (target.matches('input, select')) {
        target.id = `sealg-${name}`;
        labelEl.htmlFor = target.id;
      }
      if (note) {
        bodyEl.appendChild(el('p', 'sealg-note', note));
      }
      rowEl.append(labelEl, bodyEl);
      fieldsEl.appendChild(rowEl);
      return rowEl;
    };

    const createSelect = (list, value) => {
      const selectEl = el('select', 'sealg-input');
      list.forEach((item) => {
        const optionEl = el('option', '', item.label);
        optionEl.value = item.id;
        selectEl.appendChild(optionEl);
      });
      selectEl.value = value;
      return selectEl;
    };
    const createText = (value) => {
      const inputEl = el('input', 'sealg-input');
      inputEl.type = 'text';
      inputEl.maxLength = SealParams.MAX_TEXT_LENGTH;
      inputEl.value = value;
      return inputEl;
    };

    const applyEl = el('button', 'sealg-button', 'フィールドの値を反映');
    applyEl.type = 'button';

    const typeEl = createSelect(SealParams.TYPES, params.type);
    const textEl = createText(params.text);
    const innerEl = createText(params.innerText);
    const fillEl = el('input');
    fillEl.type = 'checkbox';
    fillEl.checked = params.fill;
    const fontEl = createSelect(SealParams.FONTS, params.font);
    const weightEl = createSelect(SealParams.WEIGHTS, params.weight);
    const colorEl = el('input', 'sealg-color');
    colorEl.type = 'color';
    colorEl.value = params.color;
    const tiltEl = el('input');
    tiltEl.type = 'range';
    tiltEl.min = String(-SealParams.MAX_TILT);
    tiltEl.max = String(SealParams.MAX_TILT);
    tiltEl.value = String(params.tilt);
    const tiltValueEl = el('span', 'sealg-tilt-value');
    const weatheringEl = createSelect(
      SealParams.WEATHERINGS,
      params.weathering,
    );
    const seedEl = el('button', 'sealg-button', '模様を変える');
    seedEl.type = 'button';

    addRow('type', '種類', [typeEl]);
    const textRowEl = addRow('text', '印影の文字', [textEl], textNote);
    textRowEl.hidden = isBulk;
    const innerRowEl = addRow(
      'inner',
      '中央の文字',
      [innerEl],
      isBulk
        ? '対応するフィールドが空のレコードと、対応させていない場合に使います。'
        : '',
    );
    if (!isBulk && (source.text || source.innerText)) {
      textRowEl.querySelector('.sealg-control').appendChild(applyEl);
    }
    const fillRowEl = addRow(
      'fill',
      '「印」を補う',
      [fillEl],
      'マス目が1〜2文字余るとき、「印」「之印」で埋めます。',
    );
    addRow('font', '書体', [fontEl]);
    addRow('weight', '文字の太さ', [weightEl]);
    addRow('color', '朱肉の色', [colorEl]);
    addRow('tilt', '傾き', [tiltEl, tiltValueEl]);
    addRow('weathering', 'かすれ・にじみ', [weatheringEl, seedEl]);

    const update = () => {
      innerRowEl.hidden = params.type !== 'maru';
      fillRowEl.hidden = params.type !== 'kaku';
      seedEl.hidden = params.weathering === 'none';
      tiltValueEl.textContent = `${params.tilt}度`;

      const errors = SealText.validate(params);
      messageEl.classList.toggle('sealg-message-error', errors.length > 0);
      if (errors.length > 0) {
        lastResult = { svg: '', missing: [] };
        previewEl.hidden = true;
        messageEl.textContent = errors.join('\n');
        return;
      }
      lastResult = SealSvg.render(params, glyphStore);
      previewEl.src = SealData.toDataUri(lastResult.svg);
      previewEl.hidden = false;
      messageEl.textContent = lastResult.missing.length
        ? `「${lastResult.missing.join('」「')}」は同梱の書体にない文字のため、見る端末のフォントで表示されます。`
        : '';
    };

    const bind = (target, eventName, apply) =>
      target.addEventListener(eventName, () => {
        apply();
        update();
      });
    bind(typeEl, 'change', () => {
      const next = { ...params, type: typeEl.value };
      Object.assign(params, NS.RecordParams.changeStyle(params, next, source));
      textEl.value = params.text;
    });
    bind(textEl, 'input', () => {
      params.text = textEl.value;
    });
    bind(applyEl, 'click', () => {
      Object.assign(params, NS.RecordParams.applySource(params, source));
      textEl.value = params.text;
      innerEl.value = params.innerText;
    });
    bind(innerEl, 'input', () => {
      params.innerText = innerEl.value;
    });
    bind(fillEl, 'change', () => {
      params.fill = fillEl.checked;
    });
    bind(fontEl, 'change', () => {
      params.font = fontEl.value;
    });
    bind(weightEl, 'change', () => {
      params.weight = weightEl.value;
    });
    bind(colorEl, 'input', () => {
      params.color = colorEl.value;
    });
    bind(tiltEl, 'input', () => {
      params.tilt = Number(tiltEl.value);
    });
    bind(weatheringEl, 'change', () => {
      params.weathering = weatheringEl.value;
    });
    bind(seedEl, 'click', () => {
      params.seed = (params.seed % 9999) + 1;
    });
    update();

    return {
      element: rootEl,
      getParams: () => SealParams.normalize(params),
      // 入力エラーがあるときは空文字
      getSvg: () => lastResult.svg,
    };
  };

  NS.SealForm = { create, glyphStore };
})(window);
