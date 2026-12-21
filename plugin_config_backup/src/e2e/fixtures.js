'use strict';

// このプラグインはバックアップアプリに「アプリID(必須・重複禁止)」などのフィールドを作成するため、
// 共有のTEST_APP_ID_1/2ではなく専用の検証アプリ(PCBK_TEST_APP_ID)を使う
// (delete_backupで、共有アプリに必須フィールドを足して他プラグインのE2Eを壊した教訓)。
// アプリ788は2026-10-19にこのプラグインのE2E用に作成した(名前: プラグイン設定バックアップ(E2E))。

const kintoneAdmin = require('../../../scripts/kintone-admin');
const FieldDefs = require('../js/lib/field-defs.js');

const PCBK_TEST_APP_ID = process.env.PCBK_TEST_APP_ID || '788';

// レコード表示系のテストを設定画面テストの実行順に依存させないため、REST APIで冪等に用意する。
const ensureBackupFields = async (env, appId) => {
  await kintoneAdmin.ensureFormFields(
    env,
    appId,
    FieldDefs.buildAddFieldsPayload(FieldDefs.FIELD_DEFINITIONS),
  );
  await kintoneAdmin.ensureSpacerInLayout(
    env,
    appId,
    FieldDefs.SPACER_ELEMENT_ID,
  );
};

// 「検討中の新機能」(プラグイン設定情報のREST API)が有効かどうか。無効ならGAIA_OF02になる。
const isPluginConfigApiEnabled = async (env, appId, pluginId) => {
  try {
    await kintoneAdmin.request(env, '/k/v1/app/plugin/config.json', 'GET', {
      app: appId,
      id: pluginId,
    });
    return true;
  } catch (e) {
    if (String(e.message).includes('GAIA_OF02')) {
      return false;
    }
    throw e;
  }
};

module.exports = {
  PCBK_TEST_APP_ID,
  ensureBackupFields,
  isPluginConfigApiEnabled,
};
