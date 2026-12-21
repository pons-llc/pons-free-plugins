'use strict';

// レコード詳細画面: JSONのUI表示、「現在の設定を保存」「反映」ボタンの動作を実環境で確認する。
//
// 「現在の設定を保存」「反映」はkintoneの「検討中の新機能」(プラグイン設定情報のREST API)に依存する。
// 検証環境で機能が無効な場合(GAIA_OF02)は、有効化手順の案内が表示されることを確認し、
// 有効な場合は保存 → 反映までの一連の流れを確認する。対象アプリには、バックアップアプリ自身
// (PCBK_TEST_APP_ID)を指定する(他の検証アプリの設定を書き換えないため)。
//
// NOTE: kintone.createDialog()/showConfirmDialog()のOKボタンは`button[name="ok"]`で特定する
// (bulk_approvalのE2Eで実環境確認済み)。

const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');
const common = require('../../../scripts/e2e/common');
const kintoneAdmin = require('../../../scripts/kintone-admin');
const BackupJson = require('../js/lib/backup-json.js');
const {
  PCBK_TEST_APP_ID,
  ensureBackupFields,
  isPluginConfigApiEnabled,
} = require('./fixtures');

const PLUGIN_SRC_DIR = path.join(__dirname, '..');

let browser;
let page;
let env;
let repoRoot;
let pluginId;
let apiEnabled;
const pageErrors = [];

const clickLastOkButton = () =>
  page.evaluate(() => {
    const buttons = document.querySelectorAll('button[name="ok"]');
    buttons[buttons.length - 1].click();
  });

const waitForOkButton = () =>
  page.waitForFunction(
    () =>
      Array.from(document.querySelectorAll('button[name="ok"]')).some(
        (b) => b.offsetParent !== null,
      ),
    { timeout: 30000 },
  );

const waitForText = (text, timeout = 90000) =>
  page.waitForFunction(
    (t) => document.body.innerText.includes(t),
    { timeout },
    text,
  );

const openRecord = async (recordId) => {
  // 同じ /show 画面でハッシュだけが違うURLへのgotoは同一ドキュメント内遷移になり得るため、
  // 一度別ページを挟んで確実に再読み込みさせる。
  await page.goto('about:blank');
  await page.goto(
    `https://${env.KINTONE_DOMAIN}/k/${PCBK_TEST_APP_ID}/show#record=${recordId}`,
    { waitUntil: 'networkidle0' },
  );
  await page.waitForSelector('.pcbk-view');
};

const addRecord = async (record) => {
  const resp = await kintoneAdmin.request(env, '/k/v1/record.json', 'POST', {
    app: PCBK_TEST_APP_ID,
    record,
  });
  return resp.id;
};

describe('レコード詳細画面(実環境)', () => {
  beforeAll(async () => {
    repoRoot = common.findRepoRoot(PLUGIN_SRC_DIR);
    env = common.loadEnv(repoRoot);
    pluginId = common.getPluginId(PLUGIN_SRC_DIR);
    await kintoneAdmin.ensurePluginAdded(env, PCBK_TEST_APP_ID, pluginId);
    await ensureBackupFields(env, PCBK_TEST_APP_ID);
    // 専用の検証アプリのため、前回実行分のレコードは全削除してよい(アプリID重複禁止の衝突回避)。
    await kintoneAdmin.deleteAllRecords(env, PCBK_TEST_APP_ID);
    apiEnabled = await isPluginConfigApiEnabled(
      env,
      PCBK_TEST_APP_ID,
      pluginId,
    );

    browser = await puppeteer.launch({ headless: true });
    page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await common.login(page, env);
  });

  afterAll(async () => {
    if (browser) {
      await browser.close();
    }
  });

  test('保存済みJSONがスペースにプラグインごとに表示される', async () => {
    const backup = BackupJson.buildBackup({
      appId: 99999,
      appName: '表示確認用アプリ',
      guestSpaceId: '',
      plugins: [
        {
          id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
          name: '表示テストA',
          enabled: true,
        },
        {
          id: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
          name: '表示テストB',
          enabled: false,
        },
        {
          id: 'cccccccccccccccccccccccccccccccc',
          name: '表示テストC',
          enabled: true,
        },
      ],
      configResults: {
        aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa: {
          config: { rows: '[{"field":"title","color":"#f00"}]', flag: 'true' },
        },
        bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb: { config: {} },
        cccccccccccccccccccccccccccccccc: { error: '取得失敗のテスト' },
      },
      fetchedAt: '2026-10-19T00:00:00.000Z',
    });
    const id = await addRecord({
      pcbk_app_id: { value: '99999' },
      pcbk_app_name: { value: '表示確認用アプリ' },
      pcbk_plugins_json: { value: BackupJson.stringify(backup) },
    });
    await openRecord(id);

    const cards = await page.$$eval('.pcbk-plugin', (els) =>
      els.map((e) => ({
        text: e.querySelector('summary').textContent,
        error: e.classList.contains('pcbk-plugin-error'),
      })),
    );
    expect(cards).toHaveLength(3);
    expect(cards[0].text).toContain('表示テストA');
    expect(cards[0].text).toContain('ON');
    expect(cards[1].text).toContain('OFF');
    expect(cards[2].error).toBe(true);

    // JSON文字列の設定値は整形して<pre>で表示される。
    await page.$eval('.pcbk-plugin', (el) => {
      el.open = true;
    });
    const pre = await page.$eval('.pcbk-plugin pre', (el) => el.textContent);
    expect(pre).toContain('"field": "title"');

    // 「詳細画面でJSONフィールドを非表示」(既定ON)により生JSONは表示されない。
    const bodyText = await page.evaluate(() => document.body.innerText);
    expect(bodyText).not.toContain('"format": "kintone-plugin-config-backup"');

    // ボタンが表示されている。
    expect(await page.$('.js-pcbk-save')).not.toBeNull();
    expect(await page.$('.js-pcbk-reflect')).not.toBeNull();

    const shotDir = path.join(
      repoRoot,
      'site/plugins/plugin_config_backup/screenshots',
    );
    fs.mkdirSync(shotDir, { recursive: true });
    await page.screenshot({ path: path.join(shotDir, 'record-detail.png') });
    expect(pageErrors).toEqual([]);
  }, 120000);

  test('ゲストスペースなのにゲストスペースIDが無いとAPIを呼ばずにエラー表示する', async () => {
    const id = await addRecord({
      pcbk_app_id: { value: '99998' },
      pcbk_guest: { value: 'ゲストスペース' },
    });
    await openRecord(id);
    await page.$eval('.js-pcbk-save', (el) => el.click());
    await waitForText('ゲストスペースIDを入力してください', 30000);
    await clickLastOkButton();
    expect(pageErrors).toEqual([]);
  }, 120000);

  test('現在の設定を保存 → 反映(APIラボ無効時は有効化を案内)', async () => {
    const id = await addRecord({
      pcbk_app_id: { value: String(PCBK_TEST_APP_ID) },
    });
    await openRecord(id);
    expect(await page.$eval('.pcbk-view', (el) => el.textContent)).toContain(
      'まだ設定が保存されていません',
    );

    await page.$eval('.js-pcbk-save', (el) => el.click());
    await waitForOkButton();
    await clickLastOkButton();

    if (!apiEnabled) {
      await waitForText('検討中の新機能');
      expect(pageErrors).toEqual([]);
      return;
    }

    // 保存後はページが再読み込みされ、このプラグイン自身がカードとして表示される。
    await page.waitForFunction(
      () => document.querySelectorAll('.pcbk-plugin').length > 0,
      { timeout: 90000 },
    );
    const saved = await kintoneAdmin.request(env, '/k/v1/record.json', 'GET', {
      app: PCBK_TEST_APP_ID,
      id,
    });
    const parsed = BackupJson.parseBackup(saved.record.pcbk_plugins_json.value);
    expect(parsed.ok).toBe(true);
    const self = parsed.data.plugins.find((p) => p.id === pluginId);
    expect(self).toBeDefined();
    expect(self.config).toEqual({ hideJsonField: 'true' });
    expect(saved.record.pcbk_saved_at.value).toBeTruthy();

    // 保存後に設定を変更しておき、反映で保存時の値に戻ることを確認する
    // (同じ値の書き戻しでは、反映が実際に書き込んだかを判別できないため)。
    await kintoneAdmin.request(
      env,
      '/k/v1/preview/app/plugin/config.json',
      'PUT',
      {
        app: PCBK_TEST_APP_ID,
        id: pluginId,
        config: { hideJsonField: 'false' },
      },
    );
    await kintoneAdmin.deployApp(env, PCBK_TEST_APP_ID);
    const changed = await kintoneAdmin.request(
      env,
      '/k/v1/app/plugin/config.json',
      'GET',
      {
        app: PCBK_TEST_APP_ID,
        id: pluginId,
      },
    );
    expect(changed.config).toEqual({ hideJsonField: 'false' });

    // 反映: 現在の並び順の反映プランが表示され、このプラグインは「設定を反映」で既定チェックON。
    await page.$eval('.js-pcbk-reflect', (el) => el.click());
    await page.waitForSelector('.pcbk-plan-table', { timeout: 60000 });
    const checked = await page.$eval(
      `tr[data-plugin-id="${pluginId}"] .js-pcbk-plan-check`,
      (el) => el.checked,
    );
    expect(checked).toBe(true);
    const shotDir = path.join(
      repoRoot,
      'site/plugins/plugin_config_backup/screenshots',
    );
    fs.mkdirSync(shotDir, { recursive: true });
    await page.screenshot({ path: path.join(shotDir, 'reflect-dialog.png') });
    await clickLastOkButton();
    await waitForText('反映結果', 120000);
    const resultText = await page.evaluate(() => document.body.innerText);
    expect(resultText).toMatch(/1件のプラグインに設定を反映/);
    await clickLastOkButton();

    // 運用環境の設定が保存時の値に戻っている(反映後のデプロイまで完了している)。
    const restored = await kintoneAdmin.request(
      env,
      '/k/v1/app/plugin/config.json',
      'GET',
      {
        app: PCBK_TEST_APP_ID,
        id: pluginId,
      },
    );
    expect(restored.config).toEqual({ hideJsonField: 'true' });
    expect(pageErrors).toEqual([]);
  }, 300000);
});
