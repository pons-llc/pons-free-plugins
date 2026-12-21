((PLUGIN_ID) => {
  'use strict';

  const NS = window.PluginConfigBackup;
  const { CODES, SPACER_ELEMENT_ID } = NS.FieldDefs;
  const { STATUS } = NS.ReflectPlan;

  const config = NS.ConfigStore.load(kintone.plugin.app.getConfig(PLUGIN_ID));

  // 対象アプリ(レコードに入力したアプリ)向けのREST API呼び出し。ゲストスペースのアプリは
  // /k/guest/{ID}/v1/... のパスを組み立てて kintone.api() に渡す(api-path.js参照)。
  const targetApi = (target, path, method, body) =>
    kintone.api(
      NS.ApiPath.buildApiPath(path, target.guestSpaceId),
      method,
      body,
    );

  // バックアップアプリ自身(今開いているアプリ)向け。
  const selfApi = (path, method, body) =>
    kintone.api(kintone.api.url(path, true), method, body);

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  };

  const fieldValue = (record, code) =>
    record[code] &&
    record[code].value !== null &&
    record[code].value !== undefined
      ? record[code].value
      : '';

  const resolveTargetFromRecord = (record) =>
    NS.ApiPath.resolveTarget({
      appId: fieldValue(record, CODES.appId),
      guestLabel: fieldValue(record, CODES.guest),
      guestSpaceId: fieldValue(record, CODES.guestSpaceId),
    });

  const alertMessage = (title, body) =>
    kintone.showConfirmDialog({
      title,
      body,
      showOkButton: true,
      showCancelButton: false,
      showCloseButton: true,
    });

  const formatDateTime = (iso) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) {
      return iso || '';
    }
    return d.toLocaleString('ja-JP');
  };

  // ---------------- JSONのUI表示(スペースフィールド) ----------------
  // 値はすべてtextContentで設定し、innerHTMLへ文字列連結しない(プラグイン設定値は任意文字列のため。
  // secureCodingGuideline.mdのXSS対策)。

  const buildConfigTable = (configObj) => {
    const keys = Object.keys(configObj);
    if (keys.length === 0) {
      return el('p', 'pcbk-muted', '設定情報はありません(未設定)。');
    }
    const table = el('table', 'pcbk-config-table');
    const tbody = el('tbody');
    keys.forEach((key) => {
      const tr = el('tr');
      tr.appendChild(el('th', '', key));
      const td = el('td');
      const formatted = NS.BackupJson.formatConfigValue(configObj[key]);
      td.appendChild(
        el(formatted.json ? 'pre' : 'div', 'pcbk-config-value', formatted.text),
      );
      tr.appendChild(td);
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    return table;
  };

  const buildPluginCard = (plugin) => {
    const card = el('details', 'pcbk-plugin');
    if (plugin.config === null) {
      card.classList.add('pcbk-plugin-error');
    }
    const summary = el('summary', 'pcbk-plugin-summary');
    summary.appendChild(el('span', 'pcbk-order', String(plugin.order)));
    summary.appendChild(
      el('span', 'pcbk-plugin-name', plugin.name || '(名称なし)'),
    );
    summary.appendChild(
      el(
        'span',
        `pcbk-badge ${plugin.enabled ? 'pcbk-badge-on' : 'pcbk-badge-off'}`,
        plugin.enabled ? 'ON' : 'OFF',
      ),
    );
    const keyCount = plugin.config ? Object.keys(plugin.config).length : 0;
    summary.appendChild(
      el(
        'span',
        'pcbk-muted',
        plugin.config === null
          ? '設定を取得できませんでした'
          : `設定 ${keyCount}項目`,
      ),
    );
    card.appendChild(summary);

    const body = el('div', 'pcbk-plugin-body');
    body.appendChild(el('div', 'pcbk-plugin-id', `プラグインID: ${plugin.id}`));
    if (plugin.config === null) {
      body.appendChild(el('p', 'pcbk-error-text', plugin.error || ''));
    } else {
      body.appendChild(buildConfigTable(plugin.config));
    }
    card.appendChild(body);
    return card;
  };

  const renderBackupView = (spaceEl, jsonText) => {
    spaceEl.textContent = '';
    const root = el('div', 'pcbk-view');
    const parsed = NS.BackupJson.parseBackup(jsonText);
    if (!parsed.ok) {
      root.appendChild(
        el(
          'p',
          parsed.empty ? 'pcbk-muted' : 'pcbk-error-text',
          parsed.empty
            ? 'まだ設定が保存されていません。アプリIDを入力して保存したあと、「現在の設定を保存」を押してください。'
            : `プラグイン設定情報(JSON)を表示できません: ${parsed.error}`,
        ),
      );
      spaceEl.appendChild(root);
      return;
    }
    const data = parsed.data;
    const head = el('div', 'pcbk-view-head');
    const appLabel = data.app
      ? `${data.app.name || ''}(アプリID: ${data.app.id})`
      : '';
    head.appendChild(el('span', 'pcbk-view-title', appLabel));
    head.appendChild(
      el(
        'span',
        'pcbk-muted',
        `取得日時: ${formatDateTime(data.fetchedAt)} / プラグイン ${data.plugins.length}件`,
      ),
    );
    root.appendChild(head);
    if (data.plugins.length === 0) {
      root.appendChild(
        el('p', 'pcbk-muted', 'プラグインは追加されていませんでした。'),
      );
    }
    data.plugins.forEach((plugin) => {
      root.appendChild(buildPluginCard(plugin));
    });
    spaceEl.appendChild(root);
  };

  // ---------------- 現在の設定を保存 ----------------

  // GET app/plugin/config.json はAPIラボ(検討中の新機能)のAPI。機能が無効(GAIA_OF02)だと
  // すべてのプラグインで失敗するため、その場合は個別のエラーとして記録せず全体を中止する。
  const fetchPluginConfigs = async (target, plugins) => {
    const results = {};
    for (const plugin of plugins) {
      try {
        const resp = await targetApi(
          target,
          '/k/v1/app/plugin/config.json',
          'GET',
          {
            app: target.appId,
            id: plugin.id,
          },
        );
        results[plugin.id] = { config: resp.config || {} };
      } catch (err) {
        if (err && err.code === 'GAIA_OF02') {
          throw err;
        }
        results[plugin.id] = { error: NS.ApiPath.describeApiError(err) };
      }
    }
    return results;
  };

  const fetchAppName = async (target) => {
    try {
      const resp = await targetApi(target, '/k/v1/app.json', 'GET', {
        id: target.appId,
      });
      return resp.name || '';
    } catch {
      return '';
    }
  };

  const saveCurrentSettings = async (record) => {
    const target = resolveTargetFromRecord(record);
    if (!target.ok) {
      await alertMessage('現在の設定を保存', target.error);
      return;
    }
    const confirm = await kintone.showConfirmDialog({
      title: '現在の設定を保存',
      body:
        `アプリID ${target.appId} に追加されているプラグインの一覧・ON/OFF・設定情報を取得し、` +
        'このレコードに保存します(保存済みの内容は上書きされます)。\n' +
        'API実行数: アプリ情報1回 + プラグイン一覧1回 + プラグイン数分 + レコード更新1回',
      showOkButton: true,
      okButtonText: '保存する',
      showCancelButton: true,
      cancelButtonText: 'キャンセル',
      showCloseButton: true,
    });
    if (confirm !== 'OK') {
      return;
    }

    kintone.showLoading('VISIBLE');
    try {
      const appName = await fetchAppName(target);
      // GET app/plugins.json のレスポンスは {plugins, revision}。配列順がアプリでの並び順。
      const pluginsResp = await targetApi(
        target,
        '/k/v1/app/plugins.json',
        'GET',
        {
          app: target.appId,
        },
      );
      const plugins = pluginsResp.plugins || [];
      const configResults = await fetchPluginConfigs(target, plugins);
      const fetchedAt = new Date().toISOString();
      const backup = NS.BackupJson.buildBackup({
        appId: target.appId,
        appName,
        guestSpaceId: target.guestSpaceId,
        plugins,
        configResults,
        fetchedAt,
      });
      const text = NS.BackupJson.stringify(backup);
      const size = NS.BackupJson.checkSize(text);
      if (!size.ok) {
        throw new Error(size.error);
      }
      await selfApi('/k/v1/record.json', 'PUT', {
        app: kintone.app.getId(),
        id: kintone.app.record.getId(),
        revision: record.$revision.value,
        record: {
          [CODES.pluginsJson]: { value: text },
          [CODES.appName]: { value: appName },
          // 秒は登録時に無視されるため、ミリ秒を落とした形式で送る。
          [CODES.savedAt]: { value: fetchedAt.replace(/\.\d{3}Z$/, 'Z') },
        },
      });
    } catch (err) {
      kintone.showLoading('HIDDEN');
      await alertMessage(
        '現在の設定を保存',
        `設定の保存に失敗しました。\n${NS.ApiPath.describeApiError(err)}`,
      );
      return;
    }
    kintone.showLoading('HIDDEN');
    window.location.reload();
  };

  // ---------------- 反映 ----------------

  const STATUS_LABELS = {
    [STATUS.apply]: '設定を反映',
    [STATUS.noBackup]: 'バックアップなし(変更しない)',
    [STATUS.notAdded]: 'アプリに追加して反映',
    [STATUS.unavailable]: '反映不可(バックアップ時に取得失敗)',
  };

  const enabledLabel = (v) => (v ? 'ON' : 'OFF');

  const buildPlanDialogBody = (plan, onChange) => {
    const body = el('div', 'pcbk-dialog');
    body.appendChild(
      el(
        'p',
        'pcbk-dialog-desc',
        'アプリの現在のプラグインの並び順で表示しています。チェックしたプラグインに、保存済みの設定情報を書き戻します。' +
          'プラグインの並び順とON/OFFはkintoneのAPIで変更できないため、反映されません(必要に応じて手動で変更してください)。',
      ),
    );
    const table = el('table', 'pcbk-plan-table');
    const thead = el('thead');
    const headRow = el('tr');
    ['反映', '現在の順番', 'プラグイン', '状態', 'ON/OFF'].forEach((h) => {
      headRow.appendChild(el('th', '', h));
    });
    thead.appendChild(headRow);
    table.appendChild(thead);
    const tbody = el('tbody');
    plan.forEach((row) => {
      const tr = el('tr', `pcbk-plan-row pcbk-plan-${row.status}`);
      tr.dataset.pluginId = row.id;

      const checkTd = el('td');
      const checkbox = el('input', 'js-pcbk-plan-check');
      checkbox.type = 'checkbox';
      checkbox.value = row.id;
      checkbox.checked = row.defaultChecked;
      checkbox.disabled = !row.selectable;
      checkbox.addEventListener('change', onChange);
      checkTd.appendChild(checkbox);
      tr.appendChild(checkTd);

      tr.appendChild(
        el(
          'td',
          '',
          row.currentOrder === null ? '未追加' : String(row.currentOrder),
        ),
      );

      const nameTd = el('td');
      nameTd.appendChild(el('div', '', row.name || '(名称なし)'));
      nameTd.appendChild(el('div', 'pcbk-plugin-id', row.id));
      tr.appendChild(nameTd);

      const statusTd = el('td', '', STATUS_LABELS[row.status]);
      if (row.selectable) {
        statusTd.appendChild(
          el('div', 'pcbk-muted', `設定 ${row.configKeyCount}項目`),
        );
      }
      tr.appendChild(statusTd);

      let onOff = '';
      if (row.currentEnabled !== null && row.backupEnabled !== null) {
        onOff = `現在 ${enabledLabel(row.currentEnabled)} / 保存時 ${enabledLabel(row.backupEnabled)}`;
      } else if (row.currentEnabled !== null) {
        onOff = `現在 ${enabledLabel(row.currentEnabled)}`;
      } else {
        onOff = `保存時 ${enabledLabel(row.backupEnabled)}`;
      }
      const onOffTd = el('td', '', onOff);
      if (row.enabledMismatch) {
        onOffTd.appendChild(
          el(
            'div',
            'pcbk-warn-text',
            'ON/OFFが異なります。手動で切り替えてください。',
          ),
        );
      }
      tr.appendChild(onOffTd);
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    body.appendChild(table);
    const estimateEl = el('p', 'pcbk-dialog-estimate js-pcbk-estimate');
    body.appendChild(estimateEl);
    return { body, estimateEl };
  };

  const selectedIdsOf = (body) =>
    Array.from(body.querySelectorAll('.js-pcbk-plan-check:checked')).map(
      (c) => c.value,
    );

  const getTargetDeployStatus = async (target) => {
    const resp = await targetApi(
      target,
      '/k/v1/preview/app/deploy.json',
      'GET',
      {
        apps: [target.appId],
      },
    );
    const entry = (resp.apps || []).find(
      (a) => String(a.app) === String(target.appId),
    );
    return entry ? entry.status : 'FAIL';
  };

  const executeReflect = async (target, execution) => {
    const failures = [];
    let updates = execution.configUpdates;

    if (execution.addIds.length > 0) {
      try {
        await targetApi(target, '/k/v1/preview/app/plugins.json', 'POST', {
          app: target.appId,
          ids: execution.addIds,
        });
      } catch (err) {
        // 追加に失敗したプラグインは設定も書き込めないため、反映対象から外して失敗として報告する。
        const message = NS.ApiPath.describeApiError(err);
        updates = updates.filter((u) => !execution.addIds.includes(u.id));
        execution.addIds.forEach((id) => {
          const u = execution.configUpdates.find((x) => x.id === id);
          failures.push({
            name: u ? u.name : id,
            message: `アプリへの追加に失敗: ${message}`,
          });
        });
      }
    }

    let successCount = 0;
    for (const update of updates) {
      try {
        // PUT preview/app/plugin/config.json はAPIラボ(検討中の新機能)のAPI。
        await targetApi(target, '/k/v1/preview/app/plugin/config.json', 'PUT', {
          app: target.appId,
          id: update.id,
          config: update.config,
        });
        successCount++;
      } catch (err) {
        if (err && err.code === 'GAIA_OF02') {
          throw err;
        }
        failures.push({
          name: update.name,
          message: NS.ApiPath.describeApiError(err),
        });
      }
    }

    if (successCount > 0) {
      await targetApi(target, '/k/v1/preview/app/deploy.json', 'POST', {
        apps: [{ app: target.appId }],
      });
      const result = await NS.DeployPoller.pollUntilDeployed({
        getStatus: () => getTargetDeployStatus(target),
        wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      });
      if (!result.success) {
        throw new Error(
          `設定は動作テスト環境に書き込みましたが、運用環境への反映に失敗しました(status: ${result.status})。` +
            '対象アプリの設定画面で「アプリを更新」を実行してください。',
        );
      }
    }
    return { successCount, failures };
  };

  const reflectSettings = async (record) => {
    const target = resolveTargetFromRecord(record);
    if (!target.ok) {
      await alertMessage('反映', target.error);
      return;
    }
    const parsed = NS.BackupJson.parseBackup(
      fieldValue(record, CODES.pluginsJson),
    );
    if (!parsed.ok) {
      await alertMessage(
        '反映',
        parsed.empty
          ? 'まだ設定が保存されていません。先に「現在の設定を保存」を実行してください。'
          : `プラグイン設定情報(JSON)を読み込めません: ${parsed.error}`,
      );
      return;
    }
    const backup = parsed.data;
    // プラグイン設定はフィールドコード等アプリ固有の値を含むため、保存元と同じアプリへの反映に限定する。
    if (backup.app && String(backup.app.id) !== String(target.appId)) {
      await alertMessage(
        '反映',
        `保存されている設定はアプリID ${backup.app.id} のものです。` +
          `レコードのアプリID(${target.appId})と異なるため反映できません。`,
      );
      return;
    }

    kintone.showLoading('VISIBLE');
    let currentPlugins;
    try {
      // 反映は動作テスト環境に書き込むため、比較対象も動作テスト環境の現在の一覧にする。
      const resp = await targetApi(
        target,
        '/k/v1/preview/app/plugins.json',
        'GET',
        {
          app: target.appId,
        },
      );
      currentPlugins = resp.plugins || [];
    } catch (err) {
      kintone.showLoading('HIDDEN');
      await alertMessage(
        '反映',
        `対象アプリのプラグイン一覧を取得できませんでした。\n${NS.ApiPath.describeApiError(err)}`,
      );
      return;
    }
    // dialog.show()はダイアログを閉じるまで解決しないため、ローディングはここで先に消す
    // (CLAUDE.md「既知の落とし穴」。budget_meterの実例)。
    kintone.showLoading('HIDDEN');

    const plan = NS.ReflectPlan.buildReflectPlan(
      currentPlugins,
      backup.plugins,
    );
    let built;
    const updateEstimate = () => {
      const exec = NS.ReflectPlan.buildExecution(
        plan,
        backup.plugins,
        selectedIdsOf(built.body),
      );
      built.estimateEl.textContent =
        `反映するプラグイン: ${exec.configUpdates.length}件` +
        (exec.addIds.length > 0
          ? `(うちアプリに追加: ${exec.addIds.length}件)`
          : '') +
        ` / API実行数: 約${NS.ReflectPlan.estimateApiCalls(exec)}回`;
    };
    built = buildPlanDialogBody(plan, updateEstimate);
    updateEstimate();

    const dialog = await kintone.createDialog({
      title: `アプリID ${target.appId} へ設定を反映`,
      body: built.body,
      showOkButton: true,
      okButtonText: '反映する',
      showCancelButton: true,
      cancelButtonText: 'キャンセル',
      showCloseButton: true,
    });
    const action = await dialog.show();
    if (action !== 'OK') {
      return;
    }
    const execution = NS.ReflectPlan.buildExecution(
      plan,
      backup.plugins,
      selectedIdsOf(built.body),
    );
    if (execution.configUpdates.length === 0) {
      await alertMessage('反映', '反映するプラグインが選択されていません。');
      return;
    }

    kintone.showLoading('VISIBLE');
    let result;
    try {
      result = await executeReflect(target, execution);
    } catch (err) {
      kintone.showLoading('HIDDEN');
      await alertMessage(
        '反映',
        `反映に失敗しました。\n${NS.ApiPath.describeApiError(err)}`,
      );
      return;
    }
    kintone.showLoading('HIDDEN');
    const lines = [
      `${result.successCount}件のプラグインに設定を反映し、運用環境へ反映しました。`,
    ];
    if (result.failures.length > 0) {
      lines.push(
        '',
        `反映できなかったプラグイン(${result.failures.length}件):`,
      );
      result.failures.forEach((f) => lines.push(`・${f.name}: ${f.message}`));
    }
    await alertMessage('反映結果', lines.join('\n'));
  };

  // ---------------- 画面への組み込み ----------------

  const createButton = (className, text, onClick) => {
    const button = el(
      'button',
      `kintoneplugin-button-normal pcbk-button ${className}`,
      text,
    );
    button.type = 'button';
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        await onClick();
      } finally {
        button.disabled = false;
      }
    });
    return button;
  };

  kintone.events.on('app.record.detail.show', (event) => {
    const record = event.record;

    if (config.hideJsonField && record[CODES.pluginsJson]) {
      kintone.app.record.setFieldShown(CODES.pluginsJson, false);
    }

    const spaceEl = kintone.app.record.getSpaceElement(SPACER_ELEMENT_ID);
    if (spaceEl) {
      renderBackupView(spaceEl, fieldValue(record, CODES.pluginsJson));
    }

    const headerEl = kintone.app.record.getHeaderMenuSpaceElement();
    if (headerEl && !headerEl.querySelector('.js-pcbk-save')) {
      headerEl.appendChild(
        createButton('js-pcbk-save', '現在の設定を保存', () =>
          saveCurrentSettings(record),
        ),
      );
      headerEl.appendChild(
        createButton('js-pcbk-reflect', '反映', () => reflectSettings(record)),
      );
    }
    return event;
  });
})(kintone.$PLUGIN_ID);
