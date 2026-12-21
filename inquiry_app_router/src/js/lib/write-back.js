(function (root) {
  'use strict';

  const DecisionResult =
    typeof module !== 'undefined' && module.exports
      ? require('./decision-result')
      : root.InquiryAppRouter.DecisionResult;

  // 画面URLは https:// の絶対URLか、/ 始まりの同一オリジン相対パスのみ許可する
  // (//host のようなプロトコル相対URLや javascript: を弾く)。
  const isSafePageUrl = (url) =>
    typeof url === 'string' &&
    (/^https:\/\//.test(url) || /^\/(?!\/)/.test(url));

  const buildCandidateListText = (candidates) =>
    (candidates || [])
      .map(
        (c, i) =>
          `${i + 1}. ${c.name}(${DecisionResult.formatPercent(c.probability)})`,
      )
      .join('\n');

  // 利用者が選択したアプリの情報を、設定された書き戻し先フィールドの値({フィールドコード: 値})にする。
  // 値はすべて文字列(kintoneのレコード値の形式。数値フィールドも文字列で渡す)。
  const buildWriteBackValues = (selected, candidates, config, pageUrl) => {
    const appId = String(selected && selected.appId);
    if (!/^\d+$/.test(appId)) {
      return null;
    }
    const values = {};
    if (config.resultIdField) {
      values[config.resultIdField] = appId;
    }
    if (config.resultNameField) {
      values[config.resultNameField] = String(selected.name || '');
    }
    if (
      config.resultLinkField &&
      isSafePageUrl(pageUrl) &&
      /^https:\/\//.test(pageUrl)
    ) {
      values[config.resultLinkField] = pageUrl;
    }
    if (config.resultListField) {
      values[config.resultListField] = buildCandidateListText(candidates);
    }
    return values;
  };

  // kintone.app.record.get().record に値を反映する(破壊的変更)。存在しないフィールドコードを返す。
  const applyToRecord = (record, values) => {
    const missing = [];
    Object.keys(values).forEach((code) => {
      if (record[code]) {
        record[code].value = values[code];
      } else {
        missing.push(code);
      }
    });
    return missing;
  };

  const toPutRecord = (values) => {
    const record = {};
    Object.keys(values).forEach((code) => {
      record[code] = { value: values[code] };
    });
    return record;
  };

  const WriteBack = {
    isSafePageUrl,
    buildCandidateListText,
    buildWriteBackValues,
    applyToRecord,
    toPutRecord,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = WriteBack;
  } else {
    root.InquiryAppRouter = root.InquiryAppRouter || {};
    root.InquiryAppRouter.WriteBack = WriteBack;
  }
})(typeof window !== 'undefined' ? window : globalThis);
