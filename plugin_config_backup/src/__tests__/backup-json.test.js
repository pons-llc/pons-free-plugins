const BackupJson = require('../js/lib/backup-json.js');

const samplePlugins = [
  { id: 'aaa', name: 'A', enabled: true },
  { id: 'bbb', name: 'B', enabled: false },
];

describe('buildBackup', () => {
  test('プラグインの並び順・ON/OFF・設定情報を保持する', () => {
    const backup = BackupJson.buildBackup({
      appId: 10,
      appName: 'アプリ',
      guestSpaceId: '',
      plugins: samplePlugins,
      configResults: {
        aaa: { config: { k: 'v' } },
        bbb: { config: {} },
      },
      fetchedAt: '2026-10-19T00:00:00.000Z',
    });
    expect(backup).toEqual({
      format: BackupJson.FORMAT,
      version: 1,
      app: { id: '10', name: 'アプリ' },
      guestSpaceId: '',
      fetchedAt: '2026-10-19T00:00:00.000Z',
      plugins: [
        { order: 1, id: 'aaa', name: 'A', enabled: true, config: { k: 'v' } },
        { order: 2, id: 'bbb', name: 'B', enabled: false, config: {} },
      ],
    });
  });

  test('取得失敗したプラグインは config:null と error を持つ', () => {
    const backup = BackupJson.buildBackup({
      appId: '1',
      appName: '',
      guestSpaceId: '3',
      plugins: [samplePlugins[0]],
      configResults: { aaa: { error: '権限がありません' } },
      fetchedAt: 'x',
    });
    expect(backup.guestSpaceId).toBe('3');
    expect(backup.plugins[0]).toEqual({
      order: 1,
      id: 'aaa',
      name: 'A',
      enabled: true,
      config: null,
      error: '権限がありません',
    });
  });

  test('設定結果が無いプラグインも config:null 扱い', () => {
    const backup = BackupJson.buildBackup({
      appId: '1',
      appName: '',
      guestSpaceId: '',
      plugins: [samplePlugins[0]],
      configResults: {},
      fetchedAt: 'x',
    });
    expect(backup.plugins[0].config).toBeNull();
    expect(backup.plugins[0].error).toBeTruthy();
  });
});

describe('stringify / checkSize', () => {
  test('整形済みJSON文字列にする', () => {
    const text = BackupJson.stringify({ a: 1 });
    expect(text).toBe('{\n  "a": 1\n}');
  });

  test('上限以下なら ok', () => {
    expect(BackupJson.checkSize('abc', 3)).toEqual({ ok: true, length: 3 });
  });

  test('上限超過ならエラー', () => {
    const r = BackupJson.checkSize('abcd', 3);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/文字/);
  });

  test('既定の上限は65535文字', () => {
    expect(BackupJson.MAX_TEXT_LENGTH).toBe(65535);
  });
});

describe('parseBackup', () => {
  const valid = {
    format: BackupJson.FORMAT,
    version: 1,
    app: { id: '1', name: 'x' },
    guestSpaceId: '',
    fetchedAt: 'x',
    plugins: [{ order: 1, id: 'a', name: 'A', enabled: true, config: {} }],
  };

  test('空文字列は empty', () => {
    expect(BackupJson.parseBackup('')).toEqual({ ok: false, empty: true });
    expect(BackupJson.parseBackup('  \n')).toEqual({ ok: false, empty: true });
  });

  test('正しいJSON', () => {
    const r = BackupJson.parseBackup(JSON.stringify(valid));
    expect(r.ok).toBe(true);
    expect(r.data.plugins).toHaveLength(1);
  });

  test('不正なJSON', () => {
    const r = BackupJson.parseBackup('{');
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/JSON/);
  });

  test('pluginsが配列でなければエラー', () => {
    const r = BackupJson.parseBackup(JSON.stringify({ ...valid, plugins: {} }));
    expect(r.ok).toBe(false);
  });

  test('formatが異なればエラー', () => {
    const r = BackupJson.parseBackup(
      JSON.stringify({ ...valid, format: 'other' }),
    );
    expect(r.ok).toBe(false);
  });

  test('IDが文字列でないプラグインがあればエラー', () => {
    const r = BackupJson.parseBackup(
      JSON.stringify({ ...valid, plugins: [{ name: 'x', config: {} }] }),
    );
    expect(r.ok).toBe(false);
  });

  test('configに文字列以外の値があればエラー(PUT APIは文字列のみ受け付けるため)', () => {
    const r = BackupJson.parseBackup(
      JSON.stringify({
        ...valid,
        plugins: [
          { order: 1, id: 'a', name: 'A', enabled: true, config: { k: 1 } },
        ],
      }),
    );
    expect(r.ok).toBe(false);
  });
});

describe('formatConfigValue', () => {
  test('JSONオブジェクト文字列は整形して json:true', () => {
    expect(BackupJson.formatConfigValue('{"a":1}')).toEqual({
      text: '{\n  "a": 1\n}',
      json: true,
    });
  });

  test('JSON配列文字列も整形する', () => {
    expect(BackupJson.formatConfigValue('[1,2]').json).toBe(true);
  });

  test('数値や真偽値の文字列はそのまま(JSON扱いしない)', () => {
    expect(BackupJson.formatConfigValue('true')).toEqual({
      text: 'true',
      json: false,
    });
    expect(BackupJson.formatConfigValue('12')).toEqual({
      text: '12',
      json: false,
    });
  });

  test('壊れたJSONっぽい文字列はそのまま', () => {
    expect(BackupJson.formatConfigValue('{abc')).toEqual({
      text: '{abc',
      json: false,
    });
  });

  test('null/undefinedは空文字列', () => {
    expect(BackupJson.formatConfigValue(undefined)).toEqual({
      text: '',
      json: false,
    });
  });
});
