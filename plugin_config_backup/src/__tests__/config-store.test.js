const ConfigStore = require('../js/lib/config-store.js');

describe('ConfigStore', () => {
  test('未設定(null)なら既定値: JSONフィールド非表示ON', () => {
    expect(ConfigStore.load(null)).toEqual({ hideJsonField: true });
  });

  test('保存値を読み込む', () => {
    expect(ConfigStore.load({ hideJsonField: 'false' })).toEqual({
      hideJsonField: false,
    });
  });

  test('文字列に変換して保存する', () => {
    expect(ConfigStore.serialize({ hideJsonField: true })).toEqual({
      hideJsonField: 'true',
    });
  });
});
