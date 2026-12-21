(function (root) {
  'use strict';

  // kintone.plugin.app.getConfig()/setConfig() のペイロード(キーごとに文字列)の読み書き。
  const DEFAULTS = {
    hideJsonField: true,
  };

  // getConfig()は未設定のアプリでは空オブジェクト(またはnull)を返すため既定値で補う。
  const load = (rawSaved) => {
    const saved = rawSaved || {};
    return {
      hideJsonField:
        saved.hideJsonField === undefined
          ? DEFAULTS.hideJsonField
          : saved.hideJsonField === 'true',
    };
  };

  const serialize = (config) => ({
    hideJsonField: String(!!config.hideJsonField),
  });

  const ConfigStore = { DEFAULTS, load, serialize };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ConfigStore;
  } else {
    root.PluginConfigBackup = root.PluginConfigBackup || {};
    root.PluginConfigBackup.ConfigStore = ConfigStore;
  }
})(typeof window !== 'undefined' ? window : globalThis);
