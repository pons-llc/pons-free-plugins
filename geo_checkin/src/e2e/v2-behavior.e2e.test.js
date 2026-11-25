'use strict';

// v2で追加した挙動(実環境Puppeteer)を検証する。
// - 「編集時は位置情報を上書きしない」: 追加時の位置情報が、別の場所で編集・保存しても残ること
// - 上書きボタン: 表示条件(フィールドの値)を満たさないと表示されず、満たすと表示され、押すと
//   その場の位置情報でレコードが更新されること
// ステータス条件はプロセス管理の設定が必要なため、共有のTEST_APP_ID_1では扱わず、判定ロジックを
// ユニットテスト(__tests__/button-condition.test.js)で担保する。
//
// 事前準備・実行方法はrecord-behavior.e2e.test.jsと同じ。このテストが作成したレコードは、
// 保存直後に取得したレコードIDのみをafterAllで削除する。終了時に、v2の設定(上書きしない・ボタン)を
// OFFに戻す(他のe2eテストがv1相当の挙動を前提にしているため)。

const path = require('path');
const puppeteer = require('puppeteer');
const common = require('../../../scripts/e2e/common');
const kintoneAdmin = require('../../../scripts/kintone-admin');
const { ensureTargetAppFields } = require('./fixtures');

const PLUGIN_SRC_DIR = path.join(__dirname, '..');
const LAT = 'geoc_lat';
const LNG = 'geoc_lng';
const COND = 'geoc_cond';
const REQUIRED_TEXT_FIELD_CODE = 'bfu_required_test_field';
const COND_VALUE = '訪問';
// 東京駅・大阪駅(NUMBERフィールドの精度丸め〈小数第4位〉を超えて十分離れた2地点)
const POS_A = { latitude: 35.681236, longitude: 139.767125, accuracy: 10 };
const POS_B = { latitude: 34.702485, longitude: 135.495951, accuracy: 10 };

const setCheckbox = async (page, selector, checked) => {
  const current = await page.$eval(selector, (el) => el.checked);
  if (current !== checked) {
    await page.$eval(selector, (el) => el.click());
  }
};

const getStored = async (env, id) => {
  const { record } = await kintoneAdmin.request(
    env,
    '/k/v1/record.json',
    'GET',
    {
      app: env.TEST_APP_ID_1,
      id,
    },
  );
  return record;
};

const openDetail = async (page, env, id) => {
  // 同じレコードの詳細画面を開き直す場合、URLがハッシュまで同一だとpage.goto()は再読み込みせず
  // (REST APIで更新した値が反映されない古い画面のまま)になるため、一度about:blankを挟む。
  await page.goto('about:blank');
  await page.goto(
    `https://${env.KINTONE_DOMAIN}/k/${env.TEST_APP_ID_1}/show#record=${id}`,
    { waitUntil: 'networkidle0' },
  );
  await page.waitForFunction(
    () => !!kintone.app.record.getHeaderMenuSpaceElement(),
    {
      timeout: 15000,
    },
  );
  await page
    .waitForNetworkIdle({ idleTime: 500, timeout: 15000 })
    .catch(() => {});
};

jest.setTimeout(180000);

describe('v2: 編集時の上書き抑止・上書きボタン(実環境)', () => {
  let browser;
  let page;
  let env;
  let pluginId;
  let repoRoot;
  const createdIds = [];

  const configure = async ({ keepOnEdit, showButton }) => {
    await common.openPluginConfig(page, env, env.TEST_APP_ID_1, pluginId);
    await page.select('#js-latitude-field', LAT);
    await page.select('#js-longitude-field', LNG);
    await setCheckbox(page, '#js-keep-on-edit', keepOnEdit);
    await setCheckbox(page, '#js-show-overwrite-button', showButton);
    if (showButton) {
      await page.$eval(
        'input[name="geoc-condition-type"][value="field"]',
        (el) => el.click(),
      );
      await page.select('#js-condition-field', COND);
      await page.$eval('#js-condition-value', (el) => {
        el.value = '';
      });
      await page.type('#js-condition-value', COND_VALUE);
    }
    return Promise.all([
      page.waitForFunction(() => !location.href.includes('plugin/config'), {
        timeout: 15000,
      }),
      page.click('.kintoneplugin-button-dialog-ok'),
    ]).then(() => kintoneAdmin.deployApp(env, env.TEST_APP_ID_1));
  };

  beforeAll(async () => {
    repoRoot = common.findRepoRoot(PLUGIN_SRC_DIR);
    env = common.loadEnv(repoRoot);
    pluginId = common.getPluginId(PLUGIN_SRC_DIR);
    await ensureTargetAppFields(env, env.TEST_APP_ID_1);
    await kintoneAdmin.ensurePluginAdded(env, env.TEST_APP_ID_1, pluginId);

    browser = await puppeteer.launch({ headless: true });
    page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 1000 });
    page.on('dialog', (dialog) => dialog.accept());
    await common.login(page, env);

    await configure({ keepOnEdit: true, showButton: true });

    const origin = `https://${env.KINTONE_DOMAIN}`;
    await browser
      .defaultBrowserContext()
      .overridePermissions(origin, ['geolocation']);
    await page.setGeolocation(POS_A);
  });

  afterAll(async () => {
    if (createdIds.length > 0) {
      await kintoneAdmin.request(env, '/k/v1/records.json', 'DELETE', {
        app: env.TEST_APP_ID_1,
        ids: createdIds,
      });
    }
    if (page) {
      await configure({ keepOnEdit: false, showButton: false }).catch(() => {});
    }
    if (browser) {
      await browser.close();
    }
  });

  test('設定画面: v2の設定項目が保存され、再度開くと復元される', async () => {
    await common.openPluginConfig(page, env, env.TEST_APP_ID_1, pluginId);
    expect(await page.$eval('#js-keep-on-edit', (el) => el.checked)).toBe(true);
    expect(
      await page.$eval('#js-show-overwrite-button', (el) => el.checked),
    ).toBe(true);
    expect(
      await page.$eval(
        'input[name="geoc-condition-type"][value="field"]',
        (el) => el.checked,
      ),
    ).toBe(true);
    expect(await page.$eval('#js-condition-field', (el) => el.value)).toBe(
      COND,
    );
    expect(await page.$eval('#js-condition-value', (el) => el.value)).toBe(
      COND_VALUE,
    );
    // 表示条件の入力欄は、選んだ種類(フィールド)のものだけが見えている
    expect(
      await page.$eval('#js-condition-field-area', (el) => el.hidden),
    ).toBe(false);
    expect(
      await page.$eval('#js-condition-status-area', (el) => el.hidden),
    ).toBe(true);
  });

  test('「編集時は上書きしない」: 別の場所で編集・保存しても、追加時の位置情報が残る', async () => {
    // 追加(地点A)
    // record-behavior.e2e.test.jsと同じく、一覧画面の「追加」リンクから新規作成画面へ遷移する
    await page.goto(`https://${env.KINTONE_DOMAIN}/k/${env.TEST_APP_ID_1}/`, {
      waitUntil: 'networkidle0',
    });
    await page.$eval('a.gaia-argoui-app-menu-add', (el) => el.click());
    await page.waitForFunction(() => location.href.includes('/edit'));
    await page
      .waitForNetworkIdle({ idleTime: 500, timeout: 15000 })
      .catch(() => {});
    await page.evaluate((code) => {
      const { record } = kintone.app.record.get();
      if (record[code]) {
        record[code].value = 'geo_checkin e2e v2';
      }
      kintone.app.record.set({ record });
    }, REQUIRED_TEXT_FIELD_CODE);
    await Promise.all([
      page.waitForFunction(() => /record=\d+/.test(location.hash), {
        timeout: 30000,
      }),
      page.click('button.gaia-ui-actionmenu-save'),
    ]);
    await page
      .waitForNetworkIdle({ idleTime: 500, timeout: 15000 })
      .catch(() => {});
    const id = Number(page.url().match(/record=(\d+)/)[1]);
    createdIds.push(id);
    const created = await getStored(env, id);
    expect(Number(created[LAT].value)).toBeCloseTo(POS_A.latitude, 3);

    // 地点Bに移動して編集・保存しても、位置情報はAのまま
    await page.setGeolocation(POS_B);
    await openDetail(page, env, id);
    await common.goToEditScreenFromDetail(page);
    await Promise.all([
      page.waitForFunction(() => !location.href.includes('mode=edit'), {
        timeout: 30000,
      }),
      page.click('button.gaia-ui-actionmenu-save'),
    ]);
    await page
      .waitForNetworkIdle({ idleTime: 500, timeout: 15000 })
      .catch(() => {});
    const edited = await getStored(env, id);
    expect(Number(edited[LAT].value)).toBeCloseTo(POS_A.latitude, 3);
    expect(Number(edited[LNG].value)).toBeCloseTo(POS_A.longitude, 3);
    expect(Number(edited.$revision.value)).toBeGreaterThan(
      Number(created.$revision.value),
    );
  });

  test('上書きボタン: 条件を満たさないと非表示、満たすと表示され、押すと現在地で更新される', async () => {
    const id = createdIds[createdIds.length - 1];
    await page.setGeolocation(POS_B);

    // 条件フィールドが空 → ボタンなし
    await openDetail(page, env, id);
    expect(await page.$('.geoc-overwrite-button')).toBeNull();

    // 条件フィールド=「訪問」→ ボタンあり
    await kintoneAdmin.request(env, '/k/v1/record.json', 'PUT', {
      app: env.TEST_APP_ID_1,
      id,
      record: { [COND]: { value: COND_VALUE } },
    });
    await openDetail(page, env, id);
    await page.waitForSelector('.geoc-overwrite-button', { timeout: 15000 });

    // 確認ダイアログはpage.on('dialog')で承認される。更新後はlocation.reload()される。
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 30000 }),
      page.$eval('.geoc-overwrite-button', (el) => el.click()),
    ]);
    const updated = await getStored(env, id);
    expect(Number(updated[LAT].value)).toBeCloseTo(POS_B.latitude, 3);
    expect(Number(updated[LNG].value)).toBeCloseTo(POS_B.longitude, 3);
  });
});
