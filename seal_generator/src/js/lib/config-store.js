(function (root) {
  'use strict';

  // kintone.plugin.app.getConfig()/setConfig() のペイロード(値はすべて文字列)の読み書きと既定値。
  const SealParams =
    typeof module !== 'undefined' && module.exports
      ? require('./seal-params')
      : root.SealGenerator.SealParams;

  const DISPLAY_SIZES = [80, 120, 160, 240];
  const DEFAULT_DISPLAY_SIZE = 120;

  const parseObject = (raw) => {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  };

  // getConfig()は未設定のアプリでnullを返すことがある
  const load = (rawSaved) => {
    const saved = rawSaved || {};
    const size = Number(saved.displaySize);
    return {
      sealFieldCode: saved.sealFieldCode || '',
      textFieldCode: saved.textFieldCode || '',
      innerFieldCode: saved.innerFieldCode || '',
      useStyleFields: saved.useStyleFields !== 'false',
      showBulkButton: saved.showBulkButton === 'true',
      hideSealField: saved.hideSealField !== 'false',
      displaySize: DISPLAY_SIZES.includes(size) ? size : DEFAULT_DISPLAY_SIZE,
      defaults: SealParams.normalize(parseObject(saved.defaults)),
    };
  };

  const serialize = (config) => ({
    sealFieldCode: config.sealFieldCode,
    textFieldCode: config.textFieldCode || '',
    innerFieldCode: config.innerFieldCode || '',
    useStyleFields: String(!!config.useStyleFields),
    showBulkButton: String(!!config.showBulkButton),
    hideSealField: String(!!config.hideSealField),
    displaySize: String(config.displaySize),
    defaults: JSON.stringify(SealParams.normalize(config.defaults)),
  });

  const ConfigStore = { DISPLAY_SIZES, load, serialize };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ConfigStore;
  } else {
    root.SealGenerator = root.SealGenerator || {};
    root.SealGenerator.ConfigStore = ConfigStore;
  }
})(typeof window !== 'undefined' ? window : globalThis);
