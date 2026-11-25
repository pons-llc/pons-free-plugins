(function (root) {
  'use strict';

  // kintone.plugin.app.getConfig()/setConfig() のペイロード(キーごとに文字列)の読み書きと、
  // 未保存時のデフォルト値を管理する。v1で保存した設定(v2の項目なし)を読み込んだ場合も、
  // v2の項目は既定値(=v1と同じ挙動)で補われる。
  const CONDITION_TYPES = ['always', 'field', 'status'];

  const DEFAULTS = {
    latitudeFieldCode: '',
    longitudeFieldCode: '',
    showMap: false,
    // 編集画面の保存では、登録済みの位置情報を上書きしない(v2)
    keepOnEdit: false,
    // レコード詳細画面に「現在地で位置情報を上書き」ボタンを表示する(v2)
    showOverwriteButton: false,
    // ボタンの表示条件: always(常に) / field(1フィールドの値) / status(ステータス)
    buttonConditionType: 'always',
    conditionFieldCode: '',
    conditionValue: '',
    conditionStatuses: [],
  };

  // setConfig()の値は文字列のみのため、ステータスの配列はJSON文字列で保存する。壊れた値や
  // 配列以外が入っていても例外にせず、文字列の要素だけを取り出す。
  const parseStringArray = (raw) => {
    if (typeof raw !== 'string' || raw === '') {
      return [];
    }
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((v) => typeof v === 'string')
        : [];
    } catch {
      return [];
    }
  };

  // getConfig()はプラグインが未設定のアプリではnullを返すことがあるため、saved自体がnull/undefinedでも
  // 例外にせず既定値を返す。
  const load = (rawSaved) => {
    const saved = rawSaved || {};
    return {
      latitudeFieldCode: saved.latitudeFieldCode || DEFAULTS.latitudeFieldCode,
      longitudeFieldCode:
        saved.longitudeFieldCode || DEFAULTS.longitudeFieldCode,
      showMap: saved.showMap === 'true',
      keepOnEdit: saved.keepOnEdit === 'true',
      showOverwriteButton: saved.showOverwriteButton === 'true',
      buttonConditionType: CONDITION_TYPES.includes(saved.buttonConditionType)
        ? saved.buttonConditionType
        : DEFAULTS.buttonConditionType,
      conditionFieldCode:
        saved.conditionFieldCode || DEFAULTS.conditionFieldCode,
      conditionValue: saved.conditionValue || DEFAULTS.conditionValue,
      conditionStatuses: parseStringArray(saved.conditionStatuses),
    };
  };

  const serialize = (config) => ({
    latitudeFieldCode: config.latitudeFieldCode,
    longitudeFieldCode: config.longitudeFieldCode,
    showMap: String(!!config.showMap),
    keepOnEdit: String(!!config.keepOnEdit),
    showOverwriteButton: String(!!config.showOverwriteButton),
    buttonConditionType: config.buttonConditionType || 'always',
    conditionFieldCode: config.conditionFieldCode || '',
    conditionValue: config.conditionValue || '',
    conditionStatuses: JSON.stringify(config.conditionStatuses || []),
  });

  const ConfigStore = { DEFAULTS, CONDITION_TYPES, load, serialize };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ConfigStore;
  } else {
    root.GeoCheckin = root.GeoCheckin || {};
    root.GeoCheckin.ConfigStore = ConfigStore;
  }
})(typeof window !== 'undefined' ? window : globalThis);
