(function (root) {
  'use strict';

  const FORMAT = 'kintone-plugin-config-backup';
  const VERSION = 1;
  // 文字列(複数行)フィールドの文字数上限(kintoneヘルプ「制限値一覧」。idea.md参照)。
  const MAX_TEXT_LENGTH = 65535;

  // GET app/plugins.json の plugins(並び順は配列順)と、プラグインIDごとの設定取得結果
  // ({config} または {error})からバックアップJSONを組み立てる。
  const buildBackup = ({
    appId,
    appName,
    guestSpaceId,
    plugins,
    configResults,
    fetchedAt,
  }) => ({
    format: FORMAT,
    version: VERSION,
    app: { id: String(appId), name: appName || '' },
    guestSpaceId: guestSpaceId ? String(guestSpaceId) : '',
    fetchedAt,
    plugins: (plugins || []).map((p, i) => {
      const result = (configResults || {})[p.id];
      const entry = {
        order: i + 1,
        id: p.id,
        name: p.name,
        enabled: !!p.enabled,
      };
      if (result && result.config && !result.error) {
        entry.config = result.config;
      } else {
        entry.config = null;
        entry.error =
          (result && result.error) || '設定情報を取得できませんでした。';
      }
      return entry;
    }),
  });

  const stringify = (backup) => JSON.stringify(backup, null, 2);

  const checkSize = (text, max) => {
    const limit = max || MAX_TEXT_LENGTH;
    const length = text.length;
    if (length > limit) {
      return {
        ok: false,
        length,
        error:
          `プラグイン設定情報が${length.toLocaleString()}文字あり、` +
          `文字列(複数行)フィールドの上限(${limit.toLocaleString()}文字)を超えるため保存できません。`,
      };
    }
    return { ok: true, length };
  };

  const isPlainObject = (v) =>
    v !== null && typeof v === 'object' && !Array.isArray(v);

  // 反映時、PUT preview/app/plugin/config.json の config は「キーと値の文字列を対にしたオブジェクト」
  // しか受け付けないため、ここで値がすべて文字列であることまで検証する(手で編集されたJSON対策)。
  const validatePlugin = (p, index) => {
    if (!isPlainObject(p) || typeof p.id !== 'string' || !p.id) {
      return `${index + 1}件目のプラグインにIDがありません。`;
    }
    if (p.config === null) {
      return '';
    }
    if (!isPlainObject(p.config)) {
      return `プラグイン(${p.id})の設定情報がオブジェクトではありません。`;
    }
    const bad = Object.keys(p.config).find(
      (k) => typeof p.config[k] !== 'string',
    );
    if (bad) {
      return `プラグイン(${p.id})の設定値「${bad}」が文字列ではありません。`;
    }
    return '';
  };

  const parseBackup = (text) => {
    if (!text || !String(text).trim()) {
      return { ok: false, empty: true };
    }
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      return { ok: false, error: `JSONとして読み込めません: ${e.message}` };
    }
    if (!isPlainObject(data) || data.format !== FORMAT) {
      return {
        ok: false,
        error: 'このプラグインで保存したJSONではありません。',
      };
    }
    if (!Array.isArray(data.plugins)) {
      return { ok: false, error: 'plugins が配列ではありません。' };
    }
    for (let i = 0; i < data.plugins.length; i++) {
      const err = validatePlugin(data.plugins[i], i);
      if (err) {
        return { ok: false, error: err };
      }
    }
    return { ok: true, data };
  };

  // 設定値はプラグインによってJSON文字列(オブジェクト/配列)を入れていることが多いため、
  // 表示用に整形する。数値・真偽値だけの文字列はJSON扱いしない(そのまま表示で十分)。
  const formatConfigValue = (value) => {
    if (value === undefined || value === null) {
      return { text: '', json: false };
    }
    const str = String(value);
    const trimmed = str.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return {
          text: JSON.stringify(JSON.parse(trimmed), null, 2),
          json: true,
        };
      } catch {
        return { text: str, json: false };
      }
    }
    return { text: str, json: false };
  };

  const BackupJson = {
    FORMAT,
    VERSION,
    MAX_TEXT_LENGTH,
    buildBackup,
    stringify,
    checkSize,
    parseBackup,
    formatConfigValue,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = BackupJson;
  } else {
    root.PluginConfigBackup = root.PluginConfigBackup || {};
    root.PluginConfigBackup.BackupJson = BackupJson;
  }
})(typeof window !== 'undefined' ? window : globalThis);
