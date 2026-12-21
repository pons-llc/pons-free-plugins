'use strict';

const ConfigStore = require('../js/lib/config-store');
const SealParams = require('../js/lib/seal-params');
const { validateConfig } = require('../js/lib/config-validation');

describe('ConfigStore', () => {
  test.each([[null], [undefined], [{}]])('未保存(%p)なら既定値', (saved) => {
    expect(ConfigStore.load(saved)).toEqual({
      sealFieldCode: '',
      textFieldCode: '',
      innerFieldCode: '',
      useStyleFields: true,
      showBulkButton: false,
      hideSealField: true,
      displaySize: 120,
      defaults: SealParams.DEFAULTS,
    });
  });

  test('serializeした値はすべて文字列で、loadで元に戻る', () => {
    const config = {
      sealFieldCode: 'seal',
      textFieldCode: 'name',
      innerFieldCode: 'post',
      useStyleFields: false,
      showBulkButton: true,
      hideSealField: false,
      displaySize: 160,
      defaults: { ...SealParams.DEFAULTS, type: 'kaku', tilt: -3, fill: false },
    };
    const saved = ConfigStore.serialize(config);
    Object.values(saved).forEach((v) => expect(typeof v).toBe('string'));
    expect(ConfigStore.load(saved)).toEqual(config);
  });

  test('壊れた値・範囲外の値は既定値や上限に丸める', () => {
    const config = ConfigStore.load({
      displaySize: '99999',
      defaults: '{"type":"x","tilt":90,"color":"red","seed":"a"}',
    });
    expect(config.displaySize).toBe(120);
    expect(config.defaults).toEqual({ ...SealParams.DEFAULTS, tilt: 15 });
    expect(ConfigStore.load({ defaults: '{' }).defaults).toEqual(
      SealParams.DEFAULTS,
    );
  });
});

describe('validateConfig', () => {
  const fields = {
    seal: { type: 'MULTI_LINE_TEXT', label: '印影' },
    seal1: { type: 'SINGLE_LINE_TEXT', label: '印影1行', maxLength: '' },
    short: { type: 'SINGLE_LINE_TEXT', label: '短い', maxLength: '64' },
    uniq: { type: 'SINGLE_LINE_TEXT', label: '一意', unique: true },
    lookup: { type: 'SINGLE_LINE_TEXT', label: '参照', lookup: {} },
    calc: { type: 'SINGLE_LINE_TEXT', label: '計算', expression: 'a&b' },
    name: { type: 'SINGLE_LINE_TEXT', label: '氏名' },
    num: { type: 'NUMBER', label: '数値' },
    user: { type: 'USER_SELECT', label: '担当者' },
    post: { type: 'DROP_DOWN', label: '役職' },
  };
  const check = (sealFieldCode, textFieldCode = '') =>
    validateConfig({ sealFieldCode, textFieldCode }, fields);

  test('文字列(複数行)・文字列(1行)を保存先にできる', () => {
    expect(check('seal', 'name').valid).toBe(true);
    expect(check('seal1').valid).toBe(true);
    expect(check('seal', 'lookup').valid).toBe(true);
  });

  test.each(['', 'num', 'short', 'uniq', 'lookup', 'calc', 'deleted'])(
    '保存先「%s」はエラー',
    (code) => {
      expect(check(code).errors).toHaveLength(1);
    },
  );

  test('ユーザー選択やドロップダウンも文字に対応させられる', () => {
    expect(
      validateConfig(
        {
          sealFieldCode: 'seal',
          textFieldCode: 'user',
          innerFieldCode: 'post',
        },
        fields,
      ).valid,
    ).toBe(true);
  });

  test('一括作成には「印影の文字」の対応が必要', () => {
    const config = { sealFieldCode: 'seal', showBulkButton: true };
    expect(validateConfig(config, fields).errors).toHaveLength(1);
    expect(
      validateConfig({ ...config, textFieldCode: 'name' }, fields).valid,
    ).toBe(true);
  });

  test('文字のフィールドが対応外・保存先と同じならエラー', () => {
    expect(check('seal', 'num').errors).toHaveLength(1);
    expect(check('seal1', 'seal1').errors).toHaveLength(1);
  });
});
