'use strict';

const RecordParams = require('../js/lib/record-params');

const user = (...names) => names.map((name) => ({ code: 'x', name }));

describe('RecordParams.readText', () => {
  test.each([
    ['文字列', { type: 'SINGLE_LINE_TEXT', value: ' 山田 太郎 ' }, '山田 太郎'],
    ['ドロップダウン', { type: 'DROP_DOWN', value: '部長' }, '部長'],
    [
      'ユーザー選択(先頭)',
      { type: 'USER_SELECT', value: user('佐藤 昇', '加藤') },
      '佐藤 昇',
    ],
    [
      '組織選択',
      { type: 'ORGANIZATION_SELECT', value: user('開発部') },
      '開発部',
    ],
    ['作成者', { type: 'CREATOR', value: user('鈴木')[0] }, '鈴木'],
    ['未選択', { type: 'USER_SELECT', value: [] }, ''],
    ['未入力(編集画面)', { type: 'SINGLE_LINE_TEXT', value: undefined }, ''],
    ['未入力(REST API)', { type: 'DROP_DOWN', value: null }, ''],
    ['閲覧権限なし', undefined, ''],
  ])('%s', (_name, field, expected) => {
    expect(RecordParams.readText(field)).toBe(expected);
  });
});

test('changeStyle: 文字を手で直していないときだけ、種類に合わせて作り直す', () => {
  const source = { text: '山田 太郎', innerText: '' };
  const change = (text) =>
    RecordParams.changeStyle(
      { type: 'mitome', text },
      { type: 'kaku', text },
      source,
    ).text;
  expect(change('山田')).toBe('山田太郎');
  expect(change('やまだ')).toBe('やまだ');
});

test('applySource: フィールドの値を優先し、空なら元の値を残す', () => {
  const params = { type: 'maru', text: '既定', innerText: '代表取締役印' };
  expect(
    RecordParams.applySource(params, { text: '山田 商事', innerText: '' }),
  ).toEqual({ type: 'maru', text: '山田商事', innerText: '代表取締役印' });
  expect(
    RecordParams.applySource(params, { text: '', innerText: '社長印' }),
  ).toEqual({ type: 'maru', text: '既定', innerText: '社長印' });
});
