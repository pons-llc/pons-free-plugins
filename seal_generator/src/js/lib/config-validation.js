(function (root) {
  'use strict';

  const RecordParams =
    typeof module !== 'undefined' && module.exports
      ? require('./record-params')
      : root.SealGenerator.RecordParams;

  const SEAL_FIELD_TYPES = ['MULTI_LINE_TEXT', 'SINGLE_LINE_TEXT'];

  // 保存先にできるフィールドか。ルックアップと自動計算の文字列(1行)は値を書き込めない。
  const isSealField = (field) =>
    !!field &&
    SEAL_FIELD_TYPES.includes(field.type) &&
    !field.lookup &&
    !field.expression;

  // 印影の文字に対応させられるフィールドか(ルックアップ・自動計算でも値は読める)
  const isTextField = (field) =>
    !!field && RecordParams.TEXT_FIELD_TYPES.includes(field.type);

  const validateTextField = (name, code, config, fields) => {
    if (!code) {
      return [];
    }
    if (!isTextField(fields[code])) {
      return [`「${name}」に対応させるフィールドを選び直してください。`];
    }
    return code === config.sealFieldCode
      ? [
          `「${name}」に対応させるフィールドと、印影を保存するフィールドには別のフィールドを選択してください。`,
        ]
      : [];
  };

  const validateConfig = (config, fields) => {
    const errors = [];
    const sealField = fields[config.sealFieldCode];
    if (!config.sealFieldCode) {
      errors.push('印影を保存するフィールドを選択してください。');
    } else if (!isSealField(sealField)) {
      errors.push(
        '印影を保存するフィールドには、値を入力できる文字列(複数行)または文字列(1行)を選択してください。',
      );
    } else {
      // 印影のSVGは1万文字を超えることがあるため、文字数制限や重複禁止があると保存できない
      if (sealField.maxLength) {
        errors.push(
          `「${sealField.label}」に最大文字数が設定されています。印影のデータが収まらないため、フィールドの設定で文字数の制限を外してください。`,
        );
      }
      if (sealField.unique) {
        errors.push(
          `「${sealField.label}」は値の重複が禁止されているため、印影の保存先に使えません。`,
        );
      }
    }
    errors.push(
      ...validateTextField('印影の文字', config.textFieldCode, config, fields),
      ...validateTextField('中央の文字', config.innerFieldCode, config, fields),
    );
    if (config.showBulkButton && !config.textFieldCode) {
      errors.push(
        '一括作成を使うには、「印影の文字」に対応させるフィールドを選択してください。',
      );
    }
    return { valid: errors.length === 0, errors };
  };

  const ConfigValidation = { isSealField, isTextField, validateConfig };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ConfigValidation;
  } else {
    root.SealGenerator = root.SealGenerator || {};
    root.SealGenerator.ConfigValidation = ConfigValidation;
  }
})(typeof window !== 'undefined' ? window : globalThis);
