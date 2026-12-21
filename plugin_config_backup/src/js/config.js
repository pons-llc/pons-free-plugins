((PLUGIN_ID) => {
  'use strict';

  const NS = window.PluginConfigBackup;
  const appId = kintone.app.getId();

  const formEl = document.querySelector('.js-submit-settings');
  const cancelButtonEl = document.querySelector('.js-cancel-button');
  const saveButtonEl = document.querySelector(
    '.kintoneplugin-button-dialog-ok',
  );
  const createFieldsButtonEl = document.getElementById('js-create-fields');
  const fieldStatusEl = document.getElementById('js-field-status');
  const hideJsonFieldEl = document.querySelector('.js-hide-json-field');
  const errorsEl = document.getElementById('js-errors');
  const progressEl = document.getElementById('js-progress');

  const config = NS.ConfigStore.load(kintone.plugin.app.getConfig(PLUGIN_ID));
  hideJsonFieldEl.checked = config.hideJsonField;

  const setProgress = (message) => {
    progressEl.textContent = message || '';
  };

  const api = (path, method, body) =>
    kintone.api(kintone.api.url(path, true), method, body);

  // REST APIのレスポンスは {properties, revision} / {layout, revision} にラップされている
  // (JavaScript APIのkintone.app.getFormFields()等とは異なる)。
  const fetchPreviewFields = () =>
    api('/k/v1/preview/app/form/fields.json', 'GET', { app: appId });
  const fetchPreviewLayout = () =>
    api('/k/v1/preview/app/form/layout.json', 'GET', { app: appId });

  const getDeployStatus = async () => {
    const resp = await api('/k/v1/preview/app/deploy.json', 'GET', {
      apps: [appId],
    });
    const entry = resp.apps.find((a) => String(a.app) === String(appId));
    return entry ? entry.status : 'FAIL';
  };

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // setConfig()で保存した値もフィールドと同じく動作テスト環境(preview)扱いで、デプロイするまで
  // レコード画面からは見えない(plugin_catalog_builderで実環境確認済み)。保存のたびにデプロイする。
  const deployAndWait = async () => {
    setProgress('運用環境へ反映しています…');
    await api('/k/v1/preview/app/deploy.json', 'POST', {
      apps: [{ app: appId }],
    });
    const result = await NS.DeployPoller.pollUntilDeployed({
      getStatus: getDeployStatus,
      wait,
    });
    if (!result.success) {
      throw new Error(
        `運用環境への反映に失敗しました(status: ${result.status})。もう一度お試しください。`,
      );
    }
    setProgress('');
  };

  const showFieldStatus = async () => {
    try {
      const [fieldsResp, layoutResp] = await Promise.all([
        fetchPreviewFields(),
        fetchPreviewLayout(),
      ]);
      const missing = NS.FieldDefs.diffMissingFields(fieldsResp.properties);
      const hasSpacer = NS.FieldDefs.hasSpacer(
        layoutResp.layout,
        NS.FieldDefs.SPACER_ELEMENT_ID,
      );
      if (missing.length === 0 && hasSpacer) {
        fieldStatusEl.textContent =
          '必要なフィールドとスペースはすべて作成済みです。';
      } else {
        const names = missing.map((d) => d.label);
        if (!hasSpacer) {
          names.push('表示用スペース');
        }
        fieldStatusEl.textContent = `未作成: ${names.join('、')}`;
      }
    } catch (err) {
      fieldStatusEl.textContent = `フィールドの状態を確認できませんでした: ${NS.ApiPath.describeApiError(err)}`;
    }
    fieldStatusEl.dataset.loaded = '1';
  };

  const createFields = async () => {
    setProgress('現在のフィールド構成を確認しています…');
    const fieldsResp = await fetchPreviewFields();
    const missing = NS.FieldDefs.diffMissingFields(fieldsResp.properties);
    if (missing.length > 0) {
      setProgress(
        `フィールドを追加しています(${missing.map((d) => d.label).join('、')})…`,
      );
      await api('/k/v1/preview/app/form/fields.json', 'POST', {
        app: appId,
        properties: NS.FieldDefs.buildAddFieldsPayload(missing),
      });
    }

    // フィールド追加後のレイアウトを取得する(追加したフィールドはレイアウト末尾に自動配置されている)。
    const layoutResp = await fetchPreviewLayout();
    const nextLayout = NS.FieldDefs.appendSpacerRow(
      layoutResp.layout,
      NS.FieldDefs.SPACER_ELEMENT_ID,
    );
    if (nextLayout !== layoutResp.layout) {
      setProgress('表示用スペースを追加しています…');
      await api('/k/v1/preview/app/form/layout.json', 'PUT', {
        app: appId,
        layout: nextLayout,
      });
    }
    await deployAndWait();
  };

  createFieldsButtonEl.addEventListener('click', async () => {
    errorsEl.textContent = '';
    createFieldsButtonEl.disabled = true;
    saveButtonEl.disabled = true;
    try {
      await createFields();
      alert('フィールドを作成し、運用環境へ反映しました。');
    } catch (err) {
      errorsEl.textContent = `フィールドの作成に失敗しました: ${NS.ApiPath.describeApiError(err)}`;
    } finally {
      setProgress('');
      createFieldsButtonEl.disabled = false;
      saveButtonEl.disabled = false;
      await showFieldStatus();
    }
  });

  cancelButtonEl.addEventListener('click', () => {
    window.location.href = '../../' + appId + '/plugin/';
  });

  formEl.addEventListener('submit', (e) => {
    e.preventDefault();
    errorsEl.textContent = '';
    config.hideJsonField = hideJsonFieldEl.checked;
    saveButtonEl.disabled = true;
    createFieldsButtonEl.disabled = true;
    (async () => {
      try {
        await new Promise((resolve) => {
          kintone.plugin.app.setConfig(
            NS.ConfigStore.serialize(config),
            resolve,
          );
        });
        await deployAndWait();
        alert('プラグインの設定を保存しました。');
        window.location.href = '../../flow?app=' + appId;
      } catch (err) {
        setProgress('');
        errorsEl.textContent = `設定の保存を中止しました: ${NS.ApiPath.describeApiError(err)}`;
      } finally {
        saveButtonEl.disabled = false;
        createFieldsButtonEl.disabled = false;
      }
    })();
  });

  showFieldStatus();
})(kintone.$PLUGIN_ID);
