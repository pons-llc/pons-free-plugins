(function (root) {
  'use strict';

  // 印影の見た目(種類・書体・太さ・色・傾き・かすれ)を持つフィールド。設定の保存時に、足りないものを
  // フォームへ自動で追加する。フィールドコードは固定なので、設定には「使うかどうか」だけを持つ。
  const SealParams =
    typeof module !== 'undefined' && module.exports
      ? require('./seal-params')
      : root.SealGenerator.SealParams;

  const DEFINITIONS = [
    { key: 'type', code: '印鑑_種類', list: SealParams.TYPES },
    { key: 'font', code: '印鑑_書体', list: SealParams.FONTS },
    { key: 'weight', code: '印鑑_文字の太さ', list: SealParams.WEIGHTS },
    { key: 'color', code: '印鑑_朱肉の色' },
    { key: 'tilt', code: '印鑑_傾き' },
    { key: 'weathering', code: '印鑑_かすれ', list: SealParams.WEATHERINGS },
  ];
  const CODES = DEFINITIONS.map((d) => d.code);

  // 初期値は設定しない。設定するとプラグイン側の初期値を後から変えても新しいレコードに効かなくなる
  // ため、空のままにして「空ならプラグインの初期値」とする。
  const buildProperty = ({ key, code, list }) => {
    const base = { code, label: code.replace('_', 'の'), required: false };
    if (list) {
      const options = {};
      list.forEach(({ name }, index) => {
        options[name] = { label: name, index: String(index) };
      });
      return { ...base, type: 'DROP_DOWN', options };
    }
    if (key === 'tilt') {
      return {
        ...base,
        type: 'NUMBER',
        minValue: String(-SealParams.MAX_TILT),
        maxValue: String(SealParams.MAX_TILT),
        unit: '度',
        unitPosition: 'AFTER',
      };
    }
    return { ...base, type: 'SINGLE_LINE_TEXT' };
  };

  // 今のフォームと照らし合わせ、追加するフィールドと、同じフィールドコードが別の用途で
  // 使われているもの(上書きせずエラーにする)を返す。
  const plan = (fields) => {
    // テーブル内のフィールドコードもアプリ全体で重複できない
    const existing = { ...fields };
    Object.keys(fields).forEach((code) => {
      if (fields[code].type === 'SUBTABLE') {
        Object.keys(fields[code].fields || {}).forEach((inner) => {
          existing[inner] = { type: 'IN_SUBTABLE' };
        });
      }
    });
    const properties = {};
    const conflicts = [];
    DEFINITIONS.forEach((definition) => {
      const { code } = definition;
      const wanted = buildProperty(definition);
      const field = existing[code];
      if (!field) {
        properties[code] = wanted;
      } else if (
        field.type !== wanted.type ||
        Object.keys(wanted.options || {}).some(
          (name) => !(field.options || {})[name],
        )
      ) {
        conflicts.push(code);
      }
    });
    return { properties, conflicts };
  };

  // レコードの値をparamsに重ねる。空・不正な値のフィールドはparamsの値をそのまま使う
  const read = (record) => {
    const style = {};
    DEFINITIONS.forEach(({ key, code, list }) => {
      const value = record[code] && record[code].value;
      if (value === undefined || value === null || value === '') {
        return;
      }
      if (list) {
        const item = list.find(({ name }) => name === value);
        if (item) {
          style[key] = item.id;
        }
      } else if (key === 'tilt') {
        style.tilt = Number(value);
      } else if (/^#[0-9a-f]{6}$/i.test(String(value).trim())) {
        style.color = String(value).trim();
      }
    });
    return style;
  };
  const apply = (params, record) =>
    SealParams.normalize({ ...params, ...read(record) });

  // paramsをフィールドの値にする。recordにないフィールド(削除済み・閲覧権限なし)は含めない
  const toValues = (params, record) => {
    const values = {};
    DEFINITIONS.forEach(({ key, code, list }) => {
      if (record[code]) {
        values[code] = list
          ? list.find(({ id }) => id === params[key]).name
          : String(params[key]);
      }
    });
    return values;
  };

  const StyleFields = { CODES, plan, apply, toValues };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = StyleFields;
  } else {
    root.SealGenerator = root.SealGenerator || {};
    root.SealGenerator.StyleFields = StyleFields;
  }
})(typeof window !== 'undefined' ? window : globalThis);
