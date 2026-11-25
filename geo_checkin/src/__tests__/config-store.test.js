'use strict';

const ConfigStore = require('../js/lib/config-store');

const DEFAULT_CONFIG = {
  latitudeFieldCode: '',
  longitudeFieldCode: '',
  showMap: false,
  keepOnEdit: false,
  showOverwriteButton: false,
  buttonConditionType: 'always',
  conditionFieldCode: '',
  conditionValue: '',
  conditionStatuses: [],
};

describe('ConfigStore.load', () => {
  test('未保存(null)の場合は既定値を返す', () => {
    expect(ConfigStore.load(null)).toEqual(DEFAULT_CONFIG);
  });

  test('未保存(undefined)の場合も既定値を返す', () => {
    expect(ConfigStore.load(undefined)).toEqual(DEFAULT_CONFIG);
  });

  test('v1で保存した設定(v2の項目なし)はv2の項目を既定値で補う', () => {
    expect(
      ConfigStore.load({
        latitudeFieldCode: 'lat_field',
        longitudeFieldCode: 'lng_field',
        showMap: 'true',
      }),
    ).toEqual({
      ...DEFAULT_CONFIG,
      latitudeFieldCode: 'lat_field',
      longitudeFieldCode: 'lng_field',
      showMap: true,
    });
  });

  test('v2の保存済みの値を復元する', () => {
    expect(
      ConfigStore.load({
        latitudeFieldCode: 'lat_field',
        longitudeFieldCode: 'lng_field',
        showMap: 'false',
        keepOnEdit: 'true',
        showOverwriteButton: 'true',
        buttonConditionType: 'status',
        conditionFieldCode: 'status_text',
        conditionValue: '訪問中',
        conditionStatuses: '["訪問中","完了"]',
      }),
    ).toEqual({
      latitudeFieldCode: 'lat_field',
      longitudeFieldCode: 'lng_field',
      showMap: false,
      keepOnEdit: true,
      showOverwriteButton: true,
      buttonConditionType: 'status',
      conditionFieldCode: 'status_text',
      conditionValue: '訪問中',
      conditionStatuses: ['訪問中', '完了'],
    });
  });

  test('showMapが"true"以外の文字列(未保存時の"false"等)はfalseになる', () => {
    expect(ConfigStore.load({ showMap: 'false' }).showMap).toBe(false);
  });

  test('未知のbuttonConditionTypeは"always"に戻す', () => {
    expect(
      ConfigStore.load({ buttonConditionType: 'unknown' }).buttonConditionType,
    ).toBe('always');
  });

  test('conditionStatusesが壊れたJSON・配列以外・文字列以外の要素を含む場合は安全に扱う', () => {
    expect(
      ConfigStore.load({ conditionStatuses: '{' }).conditionStatuses,
    ).toEqual([]);
    expect(
      ConfigStore.load({ conditionStatuses: '{"a":1}' }).conditionStatuses,
    ).toEqual([]);
    expect(
      ConfigStore.load({ conditionStatuses: '["完了",1,null]' })
        .conditionStatuses,
    ).toEqual(['完了']);
  });
});

describe('ConfigStore.serialize', () => {
  test('setConfig()に渡すペイロード(値はすべて文字列)へ変換する', () => {
    expect(
      ConfigStore.serialize({
        latitudeFieldCode: 'lat_field',
        longitudeFieldCode: 'lng_field',
        showMap: true,
        keepOnEdit: true,
        showOverwriteButton: true,
        buttonConditionType: 'field',
        conditionFieldCode: 'kind',
        conditionValue: '訪問',
        conditionStatuses: ['完了'],
      }),
    ).toEqual({
      latitudeFieldCode: 'lat_field',
      longitudeFieldCode: 'lng_field',
      showMap: 'true',
      keepOnEdit: 'true',
      showOverwriteButton: 'true',
      buttonConditionType: 'field',
      conditionFieldCode: 'kind',
      conditionValue: '訪問',
      conditionStatuses: '["完了"]',
    });
  });

  test('serialize→loadで元の設定に戻る', () => {
    const config = {
      ...DEFAULT_CONFIG,
      latitudeFieldCode: 'lat',
      longitudeFieldCode: 'lng',
      keepOnEdit: true,
      showOverwriteButton: true,
      buttonConditionType: 'status',
      conditionStatuses: ['訪問中'],
    };
    expect(ConfigStore.load(ConfigStore.serialize(config))).toEqual(config);
  });

  test('showMap: falseはserializeすると文字列"false"になる', () => {
    expect(ConfigStore.serialize(DEFAULT_CONFIG).showMap).toBe('false');
  });
});
