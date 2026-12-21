'use strict';

// 設定の保存 → 印鑑の作成 → レコード保存 → 表示・書き出し → 作り直し、までを実環境で通して確認する。
// 後のテストは前のテストが作った設定・レコードを使う(1ファイルにまとめているのはそのため)。
//
// 事前準備: pnpm run build && cli-kintone plugin upload(.env設定済み)
// 実行: pnpm run test:e2e
//
// 作成したレコードは、保存直後に控えたレコードIDだけをafterAllで削除する。

const fs = require('fs');
const os = require('os');
const path = require('path');
const puppeteer = require('puppeteer');
const common = require('../../../scripts/e2e/common');
const kintoneAdmin = require('../../../scripts/kintone-admin');
const {
  SEAL_FIELD,
  NAME_FIELD,
  POST_FIELD,
  ensureTargetAppFields,
} = require('./fixtures');

const PLUGIN_NAME = 'seal_generator';
const PLUGIN_SRC_DIR = path.join(__dirname, '..');
// TEST_APP_ID_2の必須フィールド(重複禁止・半角英数字は不可)
const REQUIRED_FIELD = '文字列__1行_';

const STYLE_FIELDS = [
  '印鑑_種類',
  '印鑑_書体',
  '印鑑_文字の太さ',
  '印鑑_朱肉の色',
  '印鑑_傾き',
  '印鑑_かすれ',
];

describe('印鑑生成(実環境)', () => {
  let browser;
  let page;
  let repoRoot;
  let env;
  let appId;
  let pluginId;
  let recordId;
  let bulkIds = [];
  let downloadDir;
  const pageErrors = [];

  // 閉じたダイアログのボタンもDOMには残るため、表示中のものだけを対象にする
  // 必須フィールドは半角英数字を受け付けないため、全角の数字で重複しない値を作る
  const uniqueText = () =>
    `印鑑テスト${Array.from(String(Date.now()), (d) =>
      String.fromCharCode(d.charCodeAt(0) + 0xfee0),
    ).join('')}`;

  const clickButton = (text) =>
    page.evaluate((label) => {
      const button = Array.from(document.querySelectorAll('button')).find(
        (b) => b.textContent.trim() === label && b.getClientRects().length > 0,
      );
      if (!button) {
        throw new Error(`ボタンが見つかりません: ${label}`);
      }
      button.click();
    }, text);

  const waitForDialogClosed = () =>
    page.waitForFunction(() => !document.querySelector('.sealg-form'));

  const waitForFile = async (extension) => {
    for (let i = 0; i < 50; i++) {
      const name = fs
        .readdirSync(downloadDir)
        .find((f) => f.endsWith(extension));
      if (name) {
        return path.join(downloadDir, name);
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    throw new Error(`${extension}がダウンロードされませんでした`);
  };

  // 同じURLへのgoto()では再読み込みされないため、いったん空のページを挟む
  const openDetail = async () => {
    await page.goto('about:blank');
    await page.goto(
      `https://${env.KINTONE_DOMAIN}/k/${appId}/show#record=${recordId}`,
      { waitUntil: 'networkidle0' },
    );
    await page.waitForSelector('.sealg-header', { timeout: 15000 });
  };

  const isImageLoaded = (selector) =>
    page.$eval(selector, async (img) => {
      await img.decode();
      return img.naturalWidth > 0;
    });

  beforeAll(async () => {
    repoRoot = common.findRepoRoot(PLUGIN_SRC_DIR);
    env = common.loadEnv(repoRoot);
    appId = env.TEST_APP_ID_2;
    pluginId = common.getPluginId(PLUGIN_SRC_DIR);
    await ensureTargetAppFields(env, appId);
    await kintoneAdmin.ensurePluginAdded(env, appId, pluginId);

    downloadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sealg-'));
    browser = await puppeteer.launch({ headless: true });
    page = await browser.newPage();
    page.setDefaultTimeout(15000);
    await page.setViewport({ width: 1280, height: 900 });
    page.on('dialog', (dialog) => dialog.accept());
    const cdp = await browser.target().createCDPSession();
    await cdp.send('Browser.setDownloadBehavior', {
      behavior: 'allow',
      downloadPath: downloadDir,
    });
    await common.login(page, env);
    page.on('pageerror', (err) => pageErrors.push(err.message));
  }, 180000);

  afterAll(async () => {
    const ids = [recordId, ...bulkIds].filter(Boolean);
    if (ids.length > 0) {
      await kintoneAdmin.deleteRecords(env, appId, ids);
    }
    if (browser) {
      await browser.close();
    }
  });

  test('設定画面: 保存先の未選択はエラーになり、選択すれば保存できる', async () => {
    await common.openPluginConfig(page, env, appId, pluginId);
    await page.waitForSelector('.sealg-form');

    const options = await page.$$eval('#js-seal-field option', (els) =>
      els.map((o) => o.value),
    );
    expect(options).toContain(SEAL_FIELD);
    expect(options).not.toContain('数値');

    await page.select('#js-seal-field', '');
    await page.$eval('.kintoneplugin-button-dialog-ok', (b) => b.click());
    expect(await page.$eval('#js-errors', (e) => e.textContent)).toContain(
      '印影を保存するフィールドを選択してください',
    );
    await page.$eval('#js-errors', (e) => {
      e.textContent = '';
    });

    await page.select('#js-seal-field', SEAL_FIELD);
    await page.select('#js-text-field', NAME_FIELD);
    await page.select('#js-inner-field', POST_FIELD);
    await page.$eval('#js-show-bulk-button', (e) => {
      e.checked = true;
    });
    await page.select('#sealg-type', 'mitome');
    expect(await isImageLoaded('.sealg-preview-image')).toBe(true);
    await common.screenshot(page, repoRoot, PLUGIN_NAME, 'config-screen');

    await common.savePluginConfig(page);
    // 設定の保存と同時に、見た目のフィールドがフォームへ追加される
    const formFields = await kintoneAdmin.getFormFields(env, appId);
    STYLE_FIELDS.forEach((code) => expect(formFields[code]).toBeDefined());
    await kintoneAdmin.deployApp(env, appId);
    expect(pageErrors).toEqual([]);
  }, 120000);

  test('追加画面: フィールドの値から印影を作り、保存するとヘッダーに表示される', async () => {
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto(`https://${env.KINTONE_DOMAIN}/k/${appId}/edit`, {
      waitUntil: 'networkidle0',
    });
    await page.waitForSelector('.sealg-header button', { timeout: 15000 });
    expect(await page.$('.sealg-image')).toBeNull();

    await page.evaluate(
      (requiredField, nameField, postField, value) => {
        const current = kintone.app.record.get();
        current.record[requiredField].value = value;
        current.record[nameField].value = '山田　太郎';
        current.record[postField].value = '支店長印';
        kintone.app.record.set(current);
      },
      REQUIRED_FIELD,
      NAME_FIELD,
      POST_FIELD,
      uniqueText(),
    );

    await clickButton('印鑑を作成');
    await page.waitForSelector('.sealg-form #sealg-text');
    const getText = () => page.$eval('#sealg-text', (e) => e.value);
    expect(await getText()).toBe('山田');
    await page.select('#sealg-type', 'kaku');
    expect(await getText()).toBe('山田太郎');
    await page.select('#sealg-type', 'maru');
    expect(await page.$eval('#sealg-inner', (e) => e.value)).toBe('支店長印');
    await page.$eval('#sealg-text', (e) => {
      e.value = '株式会社山田商事';
      e.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(await isImageLoaded('.sealg-preview-image')).toBe(true);
    // 開くアニメーションが終わってから撮る
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await page.screenshot({
      path: path.join(
        repoRoot,
        'site/plugins',
        PLUGIN_NAME,
        'screenshots/dialog.png',
      ),
    });

    await clickButton('この印影を使う');
    await waitForDialogClosed();
    await page.waitForSelector('.sealg-image');

    await Promise.all([
      page.waitForFunction(() => /record=\d+/.test(location.hash), {
        timeout: 30000,
      }),
      page.click('button.gaia-ui-actionmenu-save'),
    ]);
    recordId = /record=(\d+)/.exec(page.url())[1];

    await openDetail();
    expect(await isImageLoaded('.sealg-image')).toBe(true);
    // 長いSVG文字列のフィールドは画面に出ない
    expect(
      await page.evaluate(() => document.body.innerText.includes('<svg')),
    ).toBe(false);
    await page.screenshot({
      path: path.join(
        repoRoot,
        'site/plugins',
        PLUGIN_NAME,
        'screenshots/record-screen.png',
      ),
    });
    expect(pageErrors).toEqual([]);
  }, 120000);

  test('詳細画面: PNGとSVGで書き出せる', async () => {
    await clickButton('PNGで保存');
    const png = fs.readFileSync(await waitForFile('.png'));
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(png.readUInt32BE(16)).toBe(1024);

    await clickButton('SVGで保存');
    const svg = fs.readFileSync(await waitForFile('.svg'), 'utf8');
    const { record } = await kintoneAdmin.request(
      env,
      '/k/v1/record.json',
      'GET',
      { app: appId, id: recordId },
    );
    expect(svg).toBe(record[SEAL_FIELD].value);
  }, 60000);

  test('編集画面: 前回の内容から作り直せる。キャンセルでは変わらない', async () => {
    await common.goToEditScreenFromDetail(page);
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll('button')).some(
        (b) => b.textContent === '印鑑を作り直す',
      ),
    );
    const getSrc = () => page.$eval('.sealg-image', (e) => e.src);
    const before = await getSrc();

    await clickButton('印鑑を作り直す');
    await page.waitForSelector('.sealg-form #sealg-text');
    expect(await page.$eval('#sealg-type', (e) => e.value)).toBe('maru');
    expect(await page.$eval('#sealg-text', (e) => e.value)).toBe(
      '株式会社山田商事',
    );
    // 手で直した文字を、フィールドの値にそろえ直せる
    await clickButton('フィールドの値を反映');
    expect(await page.$eval('#sealg-text', (e) => e.value)).toBe('山田太郎');
    await page.select('#sealg-font', 'antique');
    await page.evaluate(() => {
      const dialog = document
        .querySelector('.sealg-form')
        .closest('[role="dialog"]');
      Array.from(dialog.querySelectorAll('button'))
        .find((b) => b.textContent.trim() === 'キャンセル')
        .click();
    });
    await waitForDialogClosed();
    expect(await getSrc()).toBe(before);

    // 文字が空のままではOKを押しても閉じない
    await clickButton('印鑑を作り直す');
    await page.waitForSelector('.sealg-form #sealg-text');
    await page.$eval('#sealg-text', (e) => {
      e.value = '';
      e.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await clickButton('この印影を使う');
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(await page.$('.sealg-form')).not.toBeNull();
    await page.$eval('#sealg-text', (e) => {
      e.value = '佐藤商店';
      e.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await clickButton('この印影を使う');
    await waitForDialogClosed();
    expect(await getSrc()).not.toBe(before);

    // ダイアログで選んだ書体がフィールドに入り、フィールドを変えると印影も変わる
    const getValue = (code) =>
      page.evaluate((c) => kintone.app.record.get().record[c].value, code);
    expect(await getValue('印鑑_種類')).toBe('丸印');
    const beforeStyle = await getSrc();
    await page.evaluate(() => {
      const current = kintone.app.record.get();
      current.record.印鑑_種類.value = '角印';
      current.record.印鑑_朱肉の色.value = '#1f3f9e';
      kintone.app.record.set(current);
    });
    await page.waitForFunction(
      (old) => document.querySelector('.sealg-image').src !== old,
      {},
      beforeStyle,
    );
    const restyled = decodeURIComponent(await getSrc());
    expect(restyled).toContain('<rect');
    expect(restyled).toContain('fill="#1f3f9e"');
    expect(await getValue(SEAL_FIELD)).toContain('fill="#1f3f9e"');

    await clickButton('印影を消す');
    expect(await page.$('.sealg-image')).toBeNull();
    expect(pageErrors).toEqual([]);
  }, 90000);

  test('モバイルの詳細画面にも印影が表示される', async () => {
    const mobilePage = await browser.newPage();
    try {
      await mobilePage.setViewport({ width: 390, height: 844 });
      await mobilePage.goto(
        `https://${env.KINTONE_DOMAIN}/k/m/${appId}/show?record=${recordId}`,
        { waitUntil: 'networkidle0' },
      );
      await mobilePage.waitForSelector('.sealg-image', { timeout: 15000 });
      expect(
        await mobilePage.$eval('.sealg-image', async (img) => {
          await img.decode();
          return img.naturalWidth > 0;
        }),
      ).toBe(true);
    } finally {
      await mobilePage.close();
    }
  }, 60000);

  test('印影ではないSVGがフィールドに入っていても表示・実行しない', async () => {
    await kintoneAdmin.request(env, '/k/v1/record.json', 'PUT', {
      app: appId,
      id: recordId,
      record: {
        [SEAL_FIELD]: {
          value:
            '<svg xmlns="http://www.w3.org/2000/svg" onload="window.__sealgXss=1"><script>window.__sealgXss=1</script></svg>',
        },
      },
    });
    await openDetail();
    expect(await page.$('.sealg-image')).toBeNull();
    expect(await page.$eval('.sealg-header', (e) => e.textContent)).toContain(
      '表示できません',
    );
    expect(await page.evaluate(() => window.__sealgXss)).toBeUndefined();
    expect(pageErrors).toEqual([]);
  }, 60000);

  test('一覧画面: 絞り込み中のレコードの印影をまとめて作成できる', async () => {
    const rows = [
      ['山田 太郎', ''],
      ['', ''],
      ['佐藤 花子', ''],
      ['作成済み', '既存の値'],
      ['あいうえおかきくけこ', ''],
    ];
    const unique = uniqueText();
    const { ids } = await kintoneAdmin.addRecords(
      env,
      appId,
      rows.map(([name, seal], i) => ({
        [REQUIRED_FIELD]: { value: `${unique}＿${'一二三四五'[i]}` },
        [NAME_FIELD]: { value: name },
        [SEAL_FIELD]: { value: seal },
        // 3件目だけ見た目を指定しておく
        印鑑_種類: { value: i === 2 ? '角印' : '' },
      })),
    );
    bulkIds = ids;
    const query = `$id >= ${ids[0]} and $id <= ${ids[ids.length - 1]}`;
    await page.goto(
      `https://${env.KINTONE_DOMAIN}/k/${appId}/?query=${encodeURIComponent(query)}`,
      { waitUntil: 'networkidle0' },
    );
    await page.waitForSelector('.sealg-bulk-button');
    await clickButton('印鑑を一括作成');
    await page.waitForSelector('.sealg-bulk .sealg-preview-image');
    expect(
      await page.$eval('.sealg-bulk-lead', (e) => e.textContent),
    ).toContain('5件が対象');
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await page.screenshot({
      path: path.join(
        repoRoot,
        'site/plugins',
        PLUGIN_NAME,
        'screenshots/bulk-dialog.png',
      ),
    });
    await clickButton('一括作成する');
    await page.waitForSelector('.sealg-result', { timeout: 30000 });
    const text = await page.$eval('.sealg-result', (e) => e.textContent);
    expect(text).toContain('印影を作成しました: 2件');
    expect(text).toContain('作成済みのため飛ばしました: 1件');
    expect(text).toContain('空のため飛ばしました: 1件');
    expect(text).toContain(`レコードID ${ids[4]}`);

    const { records } = await kintoneAdmin.getRecords(
      env,
      appId,
      `${query} order by $id asc`,
    );
    const seals = records.map((r) => r[SEAL_FIELD].value);
    expect(seals[0]).toContain('&quot;text&quot;:&quot;山田&quot;');
    expect(seals[2]).toContain('&quot;text&quot;:&quot;佐藤花子&quot;');
    expect(seals[2]).toContain('<rect');
    expect(records[0].印鑑_種類.value).toBe('認印');
    expect(records[2].印鑑_書体.value).toBe('古印体風');
    expect([seals[1], seals[3], seals[4]]).toEqual(['', '既存の値', '']);
    expect(pageErrors).toEqual([]);
  }, 90000);
});
