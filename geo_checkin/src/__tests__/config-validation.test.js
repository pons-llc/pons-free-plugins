'use strict';

const ConfigValidation = require('../js/lib/config-validation');

const FIELDS = {
  lat_field: { type: 'NUMBER' },
  lng_field: { type: 'NUMBER' },
  text_field: { type: 'SINGLE_LINE_TEXT' },
  kind: { type: 'DROP_DOWN' },
  memo: { type: 'MULTI_LINE_TEXT' },
};

const BASE = {
  latitudeFieldCode: 'lat_field',
  longitudeFieldCode: 'lng_field',
};

describe('ConfigValidation.validateConfig(緯度・経度)', () => {
  test('緯度・経度フィールドがともに選択されていれば有効', () => {
    expect(ConfigValidation.validateConfig(BASE, FIELDS)).toEqual({
      valid: true,
      errors: [],
    });
  });

  test('緯度フィールド未選択はエラー', () => {
    const result = ConfigValidation.validateConfig(
      { latitudeFieldCode: '', longitudeFieldCode: 'lng_field' },
      FIELDS,
    );
    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      '緯度を保存するフィールドを選択してください。',
    );
  });

  test('経度フィールド未選択はエラー', () => {
    const result = ConfigValidation.validateConfig(
      { latitudeFieldCode: 'lat_field', longitudeFieldCode: '' },
      FIELDS,
    );
    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      '経度を保存するフィールドを選択してください。',
    );
  });

  test('緯度と経度に同じフィールドを選択するとエラー', () => {
    const result = ConfigValidation.validateConfig(
      { latitudeFieldCode: 'lat_field', longitudeFieldCode: 'lat_field' },
      FIELDS,
    );
    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      '緯度フィールドと経度フィールドには異なるフィールドを選択してください。',
    );
  });

  test('数値フィールド以外を選択するとエラー(fieldInfoByCodeを渡した場合のみチェック)', () => {
    const result = ConfigValidation.validateConfig(
      { latitudeFieldCode: 'text_field', longitudeFieldCode: 'lng_field' },
      FIELDS,
    );
    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      '緯度フィールドは数値フィールドのみ選択できます。',
    );
  });

  test('fieldInfoByCodeを省略した場合は型チェックをスキップする', () => {
    expect(ConfigValidation.validateConfig(BASE, undefined)).toEqual({
      valid: true,
      errors: [],
    });
  });
});

describe('ConfigValidation.validateConfig(上書きボタンの表示条件)', () => {
  test('ボタンを表示しない場合は表示条件をチェックしない', () => {
    const result = ConfigValidation.validateConfig(
      {
        ...BASE,
        showOverwriteButton: false,
        buttonConditionType: 'field',
        conditionFieldCode: '',
      },
      FIELDS,
    );
    expect(result.valid).toBe(true);
  });

  test('表示条件「常に表示」は追加の入力不要', () => {
    const result = ConfigValidation.validateConfig(
      { ...BASE, showOverwriteButton: true, buttonConditionType: 'always' },
      FIELDS,
    );
    expect(result.valid).toBe(true);
  });

  test('フィールド条件: フィールド・値が揃っていれば有効', () => {
    const result = ConfigValidation.validateConfig(
      {
        ...BASE,
        showOverwriteButton: true,
        buttonConditionType: 'field',
        conditionFieldCode: 'kind',
        conditionValue: '訪問',
      },
      FIELDS,
    );
    expect(result.valid).toBe(true);
  });

  test('フィールド条件: フィールド未選択はエラー', () => {
    const result = ConfigValidation.validateConfig(
      {
        ...BASE,
        showOverwriteButton: true,
        buttonConditionType: 'field',
        conditionFieldCode: '',
        conditionValue: '訪問',
      },
      FIELDS,
    );
    expect(result.errors).toContain(
      'ボタンの表示条件に使うフィールドを選択してください。',
    );
  });

  test('フィールド条件: 値が空はエラー', () => {
    const result = ConfigValidation.validateConfig(
      {
        ...BASE,
        showOverwriteButton: true,
        buttonConditionType: 'field',
        conditionFieldCode: 'kind',
        conditionValue: '',
      },
      FIELDS,
    );
    expect(result.errors).toContain(
      'ボタンの表示条件に使うフィールドの値を入力してください。',
    );
  });

  test('フィールド条件: 対応していない種類のフィールドはエラー', () => {
    const result = ConfigValidation.validateConfig(
      {
        ...BASE,
        showOverwriteButton: true,
        buttonConditionType: 'field',
        conditionFieldCode: 'memo',
        conditionValue: 'x',
      },
      FIELDS,
    );
    expect(result.errors).toContain(
      'ボタンの表示条件には、文字列(1行)・数値・ラジオボタン・ドロップダウン・チェックボックス・複数選択のフィールドを選択してください。',
    );
  });

  test('ステータス条件: 1つ以上選択されていれば有効', () => {
    const result = ConfigValidation.validateConfig(
      {
        ...BASE,
        showOverwriteButton: true,
        buttonConditionType: 'status',
        conditionStatuses: ['訪問中'],
      },
      FIELDS,
    );
    expect(result.valid).toBe(true);
  });

  test('ステータス条件: 未選択はエラー', () => {
    const result = ConfigValidation.validateConfig(
      {
        ...BASE,
        showOverwriteButton: true,
        buttonConditionType: 'status',
        conditionStatuses: [],
      },
      FIELDS,
    );
    expect(result.errors).toContain(
      'ボタンを表示するステータスを1つ以上選択してください。',
    );
  });
});
