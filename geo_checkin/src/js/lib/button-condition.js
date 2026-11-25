(function (root) {
  'use strict';

  // 上書きボタンの表示条件に使えるフィールドの種類(設定画面の選択肢・バリデーションと共有)。
  const CONDITION_FIELD_TYPES = [
    'SINGLE_LINE_TEXT',
    'NUMBER',
    'RADIO_BUTTON',
    'DROP_DOWN',
    'CHECK_BOX',
    'MULTI_SELECT',
  ];

  // プロセス管理のステータスは、イベントオブジェクトのrecordに type: 'STATUS' のフィールドとして
  // 入っている(フィールドコードはアプリごとに変更可能なため、型で探す)。
  const findStatusValue = (record) => {
    const code = Object.keys(record).find(
      (key) => record[key] && record[key].type === 'STATUS',
    );
    return code ? record[code].value : undefined;
  };

  // フィールドの値が条件値と一致するか。チェックボックス・複数選択(配列)は条件値を含むか、
  // それ以外は文字列として完全一致するかで判定する。
  const matchFieldValue = (field, expected) => {
    if (!field) {
      return false;
    }
    if (Array.isArray(field.value)) {
      return field.value.includes(expected);
    }
    return (
      String(
        field.value === undefined || field.value === null ? '' : field.value,
      ) === expected
    );
  };

  const shouldShowButton = (config, record) => {
    if (!config || !config.showOverwriteButton) {
      return false;
    }
    if (config.buttonConditionType === 'always') {
      return true;
    }
    if (!record) {
      return false;
    }
    if (config.buttonConditionType === 'field') {
      return matchFieldValue(
        record[config.conditionFieldCode],
        config.conditionValue,
      );
    }
    if (config.buttonConditionType === 'status') {
      const status = findStatusValue(record);
      return (
        typeof status === 'string' &&
        (config.conditionStatuses || []).includes(status)
      );
    }
    return false;
  };

  const ButtonCondition = { CONDITION_FIELD_TYPES, shouldShowButton };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ButtonCondition;
  } else {
    root.GeoCheckin = root.GeoCheckin || {};
    root.GeoCheckin.ButtonCondition = ButtonCondition;
  }
})(typeof window !== 'undefined' ? window : globalThis);
