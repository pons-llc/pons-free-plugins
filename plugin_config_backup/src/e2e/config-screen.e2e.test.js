'use strict';

// 設定画面: 「フィールドを作成」ボタンでフィールド・スペースが作成され運用環境へ反映されること、
// 設定の保存ができることを実環境で確認する。公開サイト用の設定画面スクリーンショットもここで撮る。
//
// 事前準備: pnpm run build のうえ cli-kintone plugin upload で検証環境へアップロード済みであること。
// 実行: pnpm run test:e2e

const path = require('path');
const puppeteer = require('puppeteer');
const common = require('../../../scripts/e2e/common');
const kintoneAdmin = require('../../../scripts/kintone-admin');
const FieldDefs = require('../js/lib/field-defs.js');
const { PCBK_TEST_APP_ID } = require('./fixtures');

const PLUGIN_SRC_DIR = path.join(__dirname, '..');

let browser;
let page;
let env;
let repoRoot;
let pluginId;
const pageErrors = [];
const alerts = [];

describe('設定画面(実環境)', () => {
  beforeAll(async () => {
    repoRoot = common.findRepoRoot(PLUGIN_SRC_DIR);
    env = common.loadEnv(repoRoot);
    pluginId = common.getPluginId(PLUGIN_SRC_DIR);
    await kintoneAdmin.ensurePluginAdded(env, PCBK_TEST_APP_ID, pluginId);

    browser = await puppeteer.launch({ headless: true });
    page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('dialog', async (dialog) => {
      alerts.push(dialog.message());
      await dialog.accept();
    });
    await common.login(page, env);
  });

  afterAll(async () => {
    if (browser) {
      await browser.close();
    }
  });

  test('フィールドを作成ボタンでフィールドとスペースが作成される', async () => {
    await common.openPluginConfig(page, env, PCBK_TEST_APP_ID, pluginId);
    await page.waitForSelector('#js-field-status[data-loaded="1"]');

    await page.evaluate(() => {
      document.getElementById('js-field-status').removeAttribute('data-loaded');
      document.getElementById('js-create-fields').click();
    });
    await page.waitForSelector('#js-field-status[data-loaded="1"]', {
      timeout: 90000,
    });
    expect(alerts.some((m) => m.includes('フィールドを作成し'))).toBe(true);

    const statusText = await page.$eval(
      '#js-field-status',
      (el) => el.textContent,
    );
    expect(statusText).toContain('すべて作成済み');

    // 運用環境に反映されていることをREST(運用環境)で確認する。
    const fields = await kintoneAdmin.request(
      env,
      '/k/v1/app/form/fields.json',
      'GET',
      {
        app: PCBK_TEST_APP_ID,
      },
    );
    FieldDefs.FIELD_DEFINITIONS.forEach((def) => {
      expect(fields.properties[def.code]).toBeDefined();
    });
    expect(fields.properties[FieldDefs.CODES.appId].unique).toBe(true);
    const layout = await kintoneAdmin.request(
      env,
      '/k/v1/app/form/layout.json',
      'GET',
      {
        app: PCBK_TEST_APP_ID,
      },
    );
    expect(
      FieldDefs.hasSpacer(layout.layout, FieldDefs.SPACER_ELEMENT_ID),
    ).toBe(true);

    await common.screenshot(
      page,
      repoRoot,
      'plugin_config_backup',
      'config-screen',
    );
    expect(pageErrors).toEqual([]);
  }, 180000);

  test('2回目のフィールド作成は既存フィールドを作り直さない(冪等)', async () => {
    await common.openPluginConfig(page, env, PCBK_TEST_APP_ID, pluginId);
    await page.waitForSelector('#js-field-status[data-loaded="1"]');
    alerts.length = 0;
    await page.evaluate(() => {
      document.getElementById('js-field-status').removeAttribute('data-loaded');
      document.getElementById('js-create-fields').click();
    });
    await page.waitForSelector('#js-field-status[data-loaded="1"]', {
      timeout: 90000,
    });
    const errorText = await page.$eval('#js-errors', (el) => el.textContent);
    expect(errorText).toBe('');
    expect(alerts.some((m) => m.includes('フィールドを作成し'))).toBe(true);
    expect(pageErrors).toEqual([]);
  }, 180000);

  test('設定を保存すると運用環境へ反映される', async () => {
    await common.openPluginConfig(page, env, PCBK_TEST_APP_ID, pluginId);
    await page.waitForSelector('#js-field-status[data-loaded="1"]');
    await page.evaluate(() => {
      document.querySelector('.js-hide-json-field').checked = true;
    });
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 90000 }),
      page.click('.kintoneplugin-button-dialog-ok'),
    ]);
    expect(
      alerts.some((m) => m.includes('プラグインの設定を保存しました')),
    ).toBe(true);
    expect(pageErrors).toEqual([]);
  }, 180000);
});
