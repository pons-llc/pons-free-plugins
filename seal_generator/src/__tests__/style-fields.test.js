'use strict';

const StyleFields = require('../js/lib/style-fields');
const SealParams = require('../js/lib/seal-params');

const { CODES } = StyleFields;

describe('StyleFields.plan', () => {
  test('何もないフォームには6つすべてを追加する', () => {
    const { properties, conflicts } = StyleFields.plan({});
    expect(Object.keys(properties)).toEqual(CODES);
    expect(CODES).toHaveLength(6);
    expect(conflicts).toEqual([]);
    expect(Object.keys(properties.印鑑_種類.options)).toEqual([
      '認印',
      '角印',
      '丸印',
    ]);
    Object.keys(properties).forEach((code) => {
      expect(properties[code].code).toBe(code);
    });
  });

  test('追加済みなら何もしない。一部だけ消えていれば、その分だけ追加する', () => {
    const all = StyleFields.plan({}).properties;
    expect(StyleFields.plan(all)).toEqual({ properties: {}, conflicts: [] });
    const { 印鑑_傾き: removed, ...rest } = all;
    expect(StyleFields.plan(rest).properties).toEqual({ 印鑑_傾き: removed });
  });

  test('同じコードが別の用途(種類違い・選択肢不足・テーブル内)で使われていれば知らせる', () => {
    const { properties, conflicts } = StyleFields.plan({
      印鑑_種類: { type: 'NUMBER' },
      印鑑_書体: { type: 'DROP_DOWN', options: { 明朝: {} } },
      表: { type: 'SUBTABLE', fields: { 印鑑_傾き: { type: 'NUMBER' } } },
    });
    expect(conflicts).toEqual(['印鑑_種類', '印鑑_書体', '印鑑_傾き']);
    expect(Object.keys(properties)).toHaveLength(3);
  });
});

describe('StyleFields.apply / toValues', () => {
  const emptyRecord = () =>
    Object.fromEntries(CODES.map((code) => [code, { value: '' }]));

  test('フィールドに書いた値を読み戻すと同じ見た目になる', () => {
    const params = SealParams.normalize({
      type: 'maru',
      font: 'antique',
      weight: 'heavy',
      color: '#123abc',
      tilt: -7,
      weathering: 'none',
    });
    const values = StyleFields.toValues(params, emptyRecord());
    const saved = Object.fromEntries(
      Object.keys(values).map((code) => [code, { value: values[code] }]),
    );
    expect(StyleFields.apply(SealParams.DEFAULTS, saved)).toEqual({
      ...params,
    });
  });

  test('空・不正な値・存在しないフィールドは元の値のまま', () => {
    expect(StyleFields.apply(SealParams.DEFAULTS, emptyRecord())).toEqual(
      SealParams.DEFAULTS,
    );
    expect(
      StyleFields.apply(SealParams.DEFAULTS, {
        印鑑_種類: { value: '実印' },
        印鑑_朱肉の色: { value: 'red' },
      }),
    ).toEqual(SealParams.DEFAULTS);
  });

  test('レコードにないフィールドには書き込まない', () => {
    expect(
      StyleFields.toValues(SealParams.DEFAULTS, { 印鑑_傾き: {} }),
    ).toEqual({ 印鑑_傾き: '0' });
  });
});
