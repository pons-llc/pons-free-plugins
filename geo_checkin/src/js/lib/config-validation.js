(function (root) {
  'use strict';

  const isNonEmptyString = (v) => typeof v === 'string' && v.length > 0;

  // 設定画面の保存前チェック。fieldInfoByCode({ フィールドコード: { type } })を渡した場合のみ、
  // 緯度・経度フィールドの型チェックを行う(省略時はスキップ、org_lookupのconfig-validation.jsと同じ設計)。
  const validateConfig = (config, fieldInfoByCode) => {
    const errors = [];
    const latitudeFieldCode = config && config.latitudeFieldCode;
    const longitudeFieldCode = config && config.longitudeFieldCode;

    if (!isNonEmptyString(latitudeFieldCode)) {
      errors.push('緯度を保存するフィールドを選択してください。');
    } else if (
      fieldInfoByCode &&
      fieldInfoByCode[latitudeFieldCode] &&
      fieldInfoByCode[latitudeFieldCode].type !== 'NUMBER'
    ) {
      errors.push('緯度フィールドは数値フィールドのみ選択できます。');
    }

    if (!isNonEmptyString(longitudeFieldCode)) {
      errors.push('経度を保存するフィールドを選択してください。');
    } else if (
      fieldInfoByCode &&
      fieldInfoByCode[longitudeFieldCode] &&
      fieldInfoByCode[longitudeFieldCode].type !== 'NUMBER'
    ) {
      errors.push('経度フィールドは数値フィールドのみ選択できます。');
    }

    if (
      isNonEmptyString(latitudeFieldCode) &&
      isNonEmptyString(longitudeFieldCode) &&
      latitudeFieldCode === longitudeFieldCode
    ) {
      errors.push(
        '緯度フィールドと経度フィールドには異なるフィールドを選択してください。',
      );
    }

    validateButtonCondition(config || {}, fieldInfoByCode, errors);

    return { valid: errors.length === 0, errors };
  };

  // 上書きボタン(v2)の表示条件のチェック。ボタンを表示しない場合は条件の入力内容を問わない。
  function validateButtonCondition(config, fieldInfoByCode, errors) {
    if (!config.showOverwriteButton) {
      return;
    }
    if (config.buttonConditionType === 'field') {
      if (!isNonEmptyString(config.conditionFieldCode)) {
        errors.push('ボタンの表示条件に使うフィールドを選択してください。');
      } else if (
        fieldInfoByCode &&
        fieldInfoByCode[config.conditionFieldCode] &&
        !getConditionFieldTypes().includes(
          fieldInfoByCode[config.conditionFieldCode].type,
        )
      ) {
        errors.push(
          'ボタンの表示条件には、文字列(1行)・数値・ラジオボタン・ドロップダウン・チェックボックス・複数選択のフィールドを選択してください。',
        );
      }
      if (!isNonEmptyString(config.conditionValue)) {
        errors.push('ボタンの表示条件に使うフィールドの値を入力してください。');
      }
    } else if (config.buttonConditionType === 'status') {
      if (
        !Array.isArray(config.conditionStatuses) ||
        config.conditionStatuses.length === 0
      ) {
        errors.push('ボタンを表示するステータスを1つ以上選択してください。');
      }
    }
  }

  // 条件に使えるフィールドの種類はbutton-condition.jsと共有する(Node(Jest)ではrequire、
  // ブラウザではmanifest.jsonで先に読み込んだwindow.GeoCheckin.ButtonConditionを参照)。
  function getConditionFieldTypes() {
    if (typeof module !== 'undefined' && module.exports) {
      return require('./button-condition').CONDITION_FIELD_TYPES;
    }
    return root.GeoCheckin.ButtonCondition.CONDITION_FIELD_TYPES;
  }

  const ConfigValidation = { validateConfig };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ConfigValidation;
  } else {
    root.GeoCheckin = root.GeoCheckin || {};
    root.GeoCheckin.ConfigValidation = ConfigValidation;
  }
})(typeof window !== 'undefined' ? window : globalThis);
