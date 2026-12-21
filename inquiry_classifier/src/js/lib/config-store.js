(function (root) {
  'use strict';

  const Classify =
    typeof module !== 'undefined' && module.exports
      ? require('./classify')
      : root.InquiryClassifier.Classify;

  // getConfig()/setConfig()のペイロード(値はすべて文字列)。APIキー自体はsetProxyConfig()の
  // 秘匿領域にのみ保存し、ここには「保存済みか」の表示用フラグだけを持つ。
  const DEFAULTS = {
    inquiryField: '',
    categoryField: '',
    apiKeyConfigured: false,
  };

  const INQUIRY_TYPES = ['SINGLE_LINE_TEXT', 'MULTI_LINE_TEXT'];
  // ラジオボタンは常にいずれかの値を持ち「未分類(空)」を表せないため対象外
  const CATEGORY_TYPES = ['DROP_DOWN', 'SINGLE_LINE_TEXT'];

  const load = (rawSaved) => {
    const saved = rawSaved || {};
    return {
      inquiryField:
        typeof saved.inquiryField === 'string' ? saved.inquiryField : '',
      categoryField:
        typeof saved.categoryField === 'string' ? saved.categoryField : '',
      apiKeyConfigured: saved.apiKeyConfigured === 'true',
    };
  };

  const serialize = (config) => ({
    inquiryField: String(config.inquiryField || ''),
    categoryField: String(config.categoryField || ''),
    apiKeyConfigured: String(!!config.apiKeyConfigured),
  });

  // formFields: kintone.app.getFormFields()の戻り値(フィールドコード→フィールド情報)
  const validate = (config, formFields, { apiKeyEntered }) => {
    const errors = [];
    if (!config.apiKeyConfigured && !apiKeyEntered) {
      errors.push('Gemini APIキーを入力してください。');
    }

    const inquiry = formFields[config.inquiryField];
    if (!config.inquiryField) {
      errors.push('問い合わせ本文フィールドを選択してください。');
    } else if (!inquiry || !INQUIRY_TYPES.includes(inquiry.type)) {
      errors.push(
        `問い合わせ本文フィールドに選択できないフィールド(${config.inquiryField})が指定されています。`,
      );
    }

    const category = formFields[config.categoryField];
    if (!config.categoryField) {
      errors.push('分類先フィールドを選択してください。');
    } else if (!category || !CATEGORY_TYPES.includes(category.type)) {
      errors.push(
        `分類先フィールドはドロップダウンか文字列(1行)を選択してください(${config.categoryField})。`,
      );
    } else if (config.categoryField === config.inquiryField) {
      errors.push('問い合わせ本文フィールドと分類先フィールドが同じです。');
    } else {
      const missing = Classify.missingOptions(category);
      if (missing.length > 0) {
        errors.push(
          `分類先のドロップダウンに選択肢「${missing.join('」「')}」を追加してください。`,
        );
      }
    }
    return errors;
  };

  const ConfigStore = {
    DEFAULTS,
    INQUIRY_TYPES,
    CATEGORY_TYPES,
    load,
    serialize,
    validate,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ConfigStore;
  } else {
    root.InquiryClassifier = root.InquiryClassifier || {};
    root.InquiryClassifier.ConfigStore = ConfigStore;
  }
})(typeof window !== 'undefined' ? window : globalThis);
