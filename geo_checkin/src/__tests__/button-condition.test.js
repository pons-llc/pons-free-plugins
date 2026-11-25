'use strict';

const ButtonCondition = require('../js/lib/button-condition');

const record = {
  kind: { type: 'DROP_DOWN', value: '訪問' },
  tags: { type: 'CHECK_BOX', value: ['A', '現地'] },
  count: { type: 'NUMBER', value: '3' },
  ステータス: { type: 'STATUS', value: '訪問中' },
};

describe('ButtonCondition.shouldShowButton', () => {
  test('ボタン表示がOFFなら常にfalse', () => {
    expect(
      ButtonCondition.shouldShowButton(
        { showOverwriteButton: false, buttonConditionType: 'always' },
        record,
      ),
    ).toBe(false);
  });

  test('「常に表示」ならtrue', () => {
    expect(
      ButtonCondition.shouldShowButton(
        { showOverwriteButton: true, buttonConditionType: 'always' },
        record,
      ),
    ).toBe(true);
  });

  test('フィールド条件: 値が一致すればtrue・不一致ならfalse', () => {
    const base = { showOverwriteButton: true, buttonConditionType: 'field' };
    expect(
      ButtonCondition.shouldShowButton(
        { ...base, conditionFieldCode: 'kind', conditionValue: '訪問' },
        record,
      ),
    ).toBe(true);
    expect(
      ButtonCondition.shouldShowButton(
        { ...base, conditionFieldCode: 'kind', conditionValue: '電話' },
        record,
      ),
    ).toBe(false);
  });

  test('フィールド条件: 数値は文字列として比較する', () => {
    expect(
      ButtonCondition.shouldShowButton(
        {
          showOverwriteButton: true,
          buttonConditionType: 'field',
          conditionFieldCode: 'count',
          conditionValue: '3',
        },
        record,
      ),
    ).toBe(true);
  });

  test('フィールド条件: チェックボックス・複数選択は値を含めばtrue', () => {
    const base = {
      showOverwriteButton: true,
      buttonConditionType: 'field',
      conditionFieldCode: 'tags',
    };
    expect(
      ButtonCondition.shouldShowButton(
        { ...base, conditionValue: '現地' },
        record,
      ),
    ).toBe(true);
    expect(
      ButtonCondition.shouldShowButton(
        { ...base, conditionValue: 'B' },
        record,
      ),
    ).toBe(false);
  });

  test('フィールド条件: フィールドがレコードに無ければfalse', () => {
    expect(
      ButtonCondition.shouldShowButton(
        {
          showOverwriteButton: true,
          buttonConditionType: 'field',
          conditionFieldCode: 'deleted_field',
          conditionValue: 'x',
        },
        record,
      ),
    ).toBe(false);
  });

  test('ステータス条件: STATUS型のフィールドの値が選択したステータスに含まれればtrue', () => {
    const base = { showOverwriteButton: true, buttonConditionType: 'status' };
    expect(
      ButtonCondition.shouldShowButton(
        { ...base, conditionStatuses: ['未処理', '訪問中'] },
        record,
      ),
    ).toBe(true);
    expect(
      ButtonCondition.shouldShowButton(
        { ...base, conditionStatuses: ['完了'] },
        record,
      ),
    ).toBe(false);
  });

  test('ステータス条件: プロセス管理が無効(STATUSフィールドなし)ならfalse', () => {
    expect(
      ButtonCondition.shouldShowButton(
        {
          showOverwriteButton: true,
          buttonConditionType: 'status',
          conditionStatuses: ['訪問中'],
        },
        { kind: record.kind },
      ),
    ).toBe(false);
  });

  test('recordがnull等でも例外にしない', () => {
    expect(
      ButtonCondition.shouldShowButton(
        {
          showOverwriteButton: true,
          buttonConditionType: 'field',
          conditionFieldCode: 'kind',
          conditionValue: '訪問',
        },
        null,
      ),
    ).toBe(false);
  });
});
