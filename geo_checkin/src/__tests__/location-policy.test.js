'use strict';

const LocationPolicy = require('../js/lib/location-policy');

describe('LocationPolicy.shouldWriteOnSubmit', () => {
  test('追加画面の保存では常に書き込む', () => {
    expect(
      LocationPolicy.shouldWriteOnSubmit({
        isEdit: false,
        keepOnEdit: true,
        latitude: '35.1',
        longitude: '139.1',
      }),
    ).toBe(true);
  });

  test('編集画面: 「編集時は上書きしない」がOFFなら常に上書きする(v1と同じ)', () => {
    expect(
      LocationPolicy.shouldWriteOnSubmit({
        isEdit: true,
        keepOnEdit: false,
        latitude: '35.1',
        longitude: '139.1',
      }),
    ).toBe(true);
  });

  test('編集画面: 「編集時は上書きしない」がONで登録済みなら書き込まない', () => {
    expect(
      LocationPolicy.shouldWriteOnSubmit({
        isEdit: true,
        keepOnEdit: true,
        latitude: '35.1',
        longitude: '139.1',
      }),
    ).toBe(false);
  });

  test('編集画面: 「編集時は上書きしない」がONでも未登録(空)なら書き込む', () => {
    expect(
      LocationPolicy.shouldWriteOnSubmit({
        isEdit: true,
        keepOnEdit: true,
        latitude: '',
        longitude: '',
      }),
    ).toBe(true);
    expect(
      LocationPolicy.shouldWriteOnSubmit({
        isEdit: true,
        keepOnEdit: true,
        latitude: '35.1',
        longitude: undefined,
      }),
    ).toBe(true);
  });

  test('緯度0・経度0は「登録済み」として扱う(数値0を空とみなさない)', () => {
    expect(
      LocationPolicy.shouldWriteOnSubmit({
        isEdit: true,
        keepOnEdit: true,
        latitude: '0',
        longitude: '0',
      }),
    ).toBe(false);
  });
});
