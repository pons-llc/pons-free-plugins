(function (root) {
  'use strict';

  // 反映先アプリの「現在の」プラグイン一覧(並び順)と、バックアップのプラグイン一覧を
  // プラグインIDで突き合わせる。プラグインの並び順・ON/OFFを変更するREST APIは無いため、
  // 並び順は現在のアプリを正とし、バックアップの順番は使わない(idea.md「APIでできないこと」参照)。
  const STATUS = {
    apply: 'apply', // 現在アプリにあり、バックアップもある → 設定を反映
    noBackup: 'noBackup', // 現在アプリにあるが、バックアップに無い → 変更しない
    notAdded: 'notAdded', // バックアップにあるが、現在アプリに無い → 追加して反映(任意)
    unavailable: 'unavailable', // バックアップ時に設定を取得できなかった → 反映不可
  };

  const buildReflectPlan = (currentPlugins, backupPlugins) => {
    const backupById = new Map((backupPlugins || []).map((p) => [p.id, p]));
    const currentIds = new Set();

    const rows = (currentPlugins || []).map((cur, i) => {
      currentIds.add(cur.id);
      const backup = backupById.get(cur.id);
      let status = STATUS.noBackup;
      if (backup) {
        status = backup.config === null ? STATUS.unavailable : STATUS.apply;
      }
      return {
        id: cur.id,
        name: cur.name,
        currentOrder: i + 1,
        backupOrder: backup ? backup.order : null,
        currentEnabled: !!cur.enabled,
        backupEnabled: backup ? !!backup.enabled : null,
        enabledMismatch: !!backup && !!backup.enabled !== !!cur.enabled,
        configKeyCount:
          backup && backup.config ? Object.keys(backup.config).length : 0,
        status,
      };
    });

    (backupPlugins || []).forEach((backup) => {
      if (currentIds.has(backup.id)) {
        return;
      }
      rows.push({
        id: backup.id,
        name: backup.name,
        currentOrder: null,
        backupOrder: backup.order,
        currentEnabled: null,
        backupEnabled: !!backup.enabled,
        enabledMismatch: false,
        configKeyCount: backup.config ? Object.keys(backup.config).length : 0,
        status: backup.config === null ? STATUS.unavailable : STATUS.notAdded,
      });
    });

    return rows.map((row) => ({
      ...row,
      selectable: row.status === STATUS.apply || row.status === STATUS.notAdded,
      // 未追加のプラグインの追加は影響が大きい(アプリの動作が変わる)ため既定では選ばない。
      defaultChecked: row.status === STATUS.apply,
    }));
  };

  // ダイアログで選ばれたプラグインIDから、実行内容(追加するID・反映する設定)を作る。
  const buildExecution = (plan, backupPlugins, selectedIds) => {
    const selected = new Set(selectedIds || []);
    const backupById = new Map((backupPlugins || []).map((p) => [p.id, p]));
    const addIds = [];
    const configUpdates = [];
    plan.forEach((row) => {
      if (!row.selectable || !selected.has(row.id)) {
        return;
      }
      if (row.status === STATUS.notAdded) {
        addIds.push(row.id);
      }
      configUpdates.push({
        id: row.id,
        name: row.name,
        config: backupById.get(row.id).config,
      });
    });
    return { addIds, configUpdates };
  };

  // 追加(まとめて1回) + 設定反映(プラグインごと) + デプロイ1回 + 完了確認(最低1回)。
  const estimateApiCalls = ({ addIds, configUpdates }) =>
    (addIds.length > 0 ? 1 : 0) + configUpdates.length + 2;

  const ReflectPlan = {
    STATUS,
    buildReflectPlan,
    buildExecution,
    estimateApiCalls,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ReflectPlan;
  } else {
    root.PluginConfigBackup = root.PluginConfigBackup || {};
    root.PluginConfigBackup.ReflectPlan = ReflectPlan;
  }
})(typeof window !== 'undefined' ? window : globalThis);
