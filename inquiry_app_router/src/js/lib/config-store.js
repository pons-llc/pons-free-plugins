(function (root) {
  'use strict';

  // kintone.plugin.app.getConfig()/setConfig() のペイロード(値はすべて文字列)の読み書きと検証。
  // APIキー自体はここに保存しない(setProxyConfig()の秘匿領域にのみ保存され、JavaScriptから
  // 読み出せない)。apiKeyConfiguredは「保存されたことがあるか」の表示用フラグのみ。
  const DEFAULTS = {
    inquiryField: '',
    buttonSpace: '',
    buttonLabel: '関連アプリを探す',
    topN: 5,
    threshold: 0.3,
    spaceIds: '',
    excludeAppIds: '',
    // 説明はアプリ数×文字数で1分あたりのトークン数を押し上げるため、既定は短めにする
    descMaxLength: 100,
    cacheMinutes: 10,
    // 1分あたりのトークン上限。無料枠(50,000TPM)に収まるよう少し余裕を持たせた値を既定にする。
    // 有料枠(Tier1は3,000,000TPM)では設定画面で引き上げる。
    tokenBudget: 45000,
    resultIdField: '',
    resultNameField: '',
    resultLinkField: '',
    resultListField: '',
    apiKeyConfigured: false,
  };

  const RANGES = {
    topN: { min: 1, max: 20, integer: true, label: '表示件数' },
    // Decisions APIのnoulは0.01〜0.99の範囲で返る(0.99超のしきい値は永久に一致しない)
    threshold: { min: 0.01, max: 0.99, integer: false, label: '最低関連度' },
    descMaxLength: {
      min: 20,
      max: 2000,
      integer: true,
      label: 'アプリ説明の最大文字数',
    },
    cacheMinutes: {
      min: 0,
      max: 1440,
      integer: true,
      label: 'アプリ一覧のキャッシュ時間(分)',
    },
    tokenBudget: {
      min: 1000,
      max: 100000000,
      integer: true,
      label: '1分あたりのトークン上限',
    },
  };

  const STRING_KEYS = [
    'inquiryField',
    'buttonSpace',
    'buttonLabel',
    'spaceIds',
    'excludeAppIds',
    'resultIdField',
    'resultNameField',
    'resultLinkField',
    'resultListField',
  ];

  const toNumberOr = (raw, fallback, range) => {
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      return fallback;
    }
    const n = Number(raw);
    if (!Number.isFinite(n) || n < range.min || n > range.max) {
      return fallback;
    }
    return range.integer ? Math.floor(n) : n;
  };

  // getConfig()は未設定のアプリでnull/空オブジェクトを返すことがあるため、既定値で補う。
  const load = (rawSaved) => {
    const saved = rawSaved || {};
    const config = {};
    STRING_KEYS.forEach((key) => {
      config[key] = typeof saved[key] === 'string' ? saved[key] : DEFAULTS[key];
    });
    if (!config.buttonLabel) {
      config.buttonLabel = DEFAULTS.buttonLabel;
    }
    Object.keys(RANGES).forEach((key) => {
      config[key] = toNumberOr(saved[key], DEFAULTS[key], RANGES[key]);
    });
    config.apiKeyConfigured = saved.apiKeyConfigured === 'true';
    return config;
  };

  const serialize = (config) => {
    const payload = {};
    STRING_KEYS.forEach((key) => {
      payload[key] = String(config[key] || '');
    });
    Object.keys(RANGES).forEach((key) => {
      payload[key] = String(config[key]);
    });
    payload.apiKeyConfigured = String(!!config.apiKeyConfigured);
    return payload;
  };

  const FIELD_RULES = [
    {
      key: 'inquiryField',
      label: '問い合わせ本文フィールド',
      types: ['SINGLE_LINE_TEXT', 'MULTI_LINE_TEXT'],
      required: true,
    },
    {
      key: 'resultIdField',
      label: '選択したアプリIDの書き戻し先',
      types: ['NUMBER', 'SINGLE_LINE_TEXT'],
    },
    {
      key: 'resultNameField',
      label: '選択したアプリ名の書き戻し先',
      types: ['SINGLE_LINE_TEXT'],
    },
    {
      key: 'resultLinkField',
      label: '選択したアプリURLの書き戻し先',
      types: ['LINK', 'SINGLE_LINE_TEXT'],
    },
    {
      key: 'resultListField',
      label: '候補一覧の書き戻し先',
      types: ['MULTI_LINE_TEXT'],
    },
  ];

  // fieldInfoByCode: {フィールドコード: {type}}。戻り値はエラーメッセージの配列(空なら正常)。
  const validate = (config, fieldInfoByCode, { apiKeyEntered }) => {
    const errors = [];
    if (!config.apiKeyConfigured && !apiKeyEntered) {
      errors.push('Gemini APIキーを入力してください。');
    }

    const used = {};
    FIELD_RULES.forEach((rule) => {
      const code = config[rule.key];
      if (!code) {
        if (rule.required) {
          errors.push(`${rule.label}を選択してください。`);
        }
        return;
      }
      const info = fieldInfoByCode[code];
      if (!info || !rule.types.includes(info.type)) {
        errors.push(
          `${rule.label}に選択できないフィールド(${code})が指定されています。`,
        );
        return;
      }
      if (used[code]) {
        errors.push(
          `${rule.label}が「${used[code]}」と同じフィールド(${code})です。`,
        );
        return;
      }
      used[code] = rule.label;
    });

    Object.keys(RANGES).forEach((key) => {
      const range = RANGES[key];
      const value = config[key];
      if (
        typeof value !== 'number' ||
        !Number.isFinite(value) ||
        value < range.min ||
        value > range.max ||
        (range.integer && !Number.isInteger(value))
      ) {
        errors.push(
          `${range.label}は${range.min}〜${range.max}の範囲で指定してください。`,
        );
      }
    });
    return errors;
  };

  const ConfigStore = {
    DEFAULTS,
    RANGES,
    FIELD_RULES,
    load,
    serialize,
    validate,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ConfigStore;
  } else {
    root.InquiryAppRouter = root.InquiryAppRouter || {};
    root.InquiryAppRouter.ConfigStore = ConfigStore;
  }
})(typeof window !== 'undefined' ? window : globalThis);
