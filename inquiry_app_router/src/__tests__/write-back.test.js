const WriteBack = require('../js/lib/write-back');

const candidates = [
  { appId: '101', name: '旅費精算申請', probability: 0.97 },
  { appId: '102', name: '経費精算', probability: 0.736 },
];

const config = {
  resultIdField: 'app_id',
  resultNameField: 'app_name',
  resultLinkField: 'app_link',
  resultListField: 'app_list',
};

describe('buildCandidateListText', () => {
  test('「順位. アプリ名(xx%)」の改行区切り', () => {
    expect(WriteBack.buildCandidateListText(candidates)).toBe(
      '1. 旅費精算申請(97%)\n2. 経費精算(74%)',
    );
  });
});

describe('buildWriteBackValues', () => {
  test('設定されたフィールドすべてに値を作る', () => {
    expect(
      WriteBack.buildWriteBackValues(
        candidates[1],
        candidates,
        config,
        'https://example.cybozu.com/k/102/',
      ),
    ).toEqual({
      app_id: '102',
      app_name: '経費精算',
      app_link: 'https://example.cybozu.com/k/102/',
      app_list: '1. 旅費精算申請(97%)\n2. 経費精算(74%)',
    });
  });

  test('未設定のフィールドは含めない', () => {
    expect(
      WriteBack.buildWriteBackValues(
        candidates[0],
        candidates,
        { resultIdField: 'app_id' },
        'https://x/k/101/',
      ),
    ).toEqual({ app_id: '101' });
  });

  test('httpsでないURLはリンクに書かない', () => {
    const values = WriteBack.buildWriteBackValues(
      candidates[0],
      candidates,
      config,
      'javascript:alert(1)',
    );
    expect(values).not.toHaveProperty('app_link');
  });

  test('appIdが数字でなければnull', () => {
    expect(
      WriteBack.buildWriteBackValues(
        { appId: '1x', name: 'n' },
        candidates,
        config,
        '',
      ),
    ).toBeNull();
  });
});

describe('applyToRecord', () => {
  test('存在するフィールドだけ値を書き換え、無いフィールドコードを返す', () => {
    const record = {
      app_id: { type: 'NUMBER', value: '' },
      app_name: { type: 'SINGLE_LINE_TEXT', value: 'old' },
    };
    const missing = WriteBack.applyToRecord(record, {
      app_id: '102',
      app_name: '経費精算',
      app_list: 'x',
    });
    expect(record.app_id.value).toBe('102');
    expect(record.app_name.value).toBe('経費精算');
    expect(missing).toEqual(['app_list']);
  });
});

describe('toPutRecord', () => {
  test('REST API用の{code: {value}}形式', () => {
    expect(WriteBack.toPutRecord({ a: '1', b: 'x' })).toEqual({
      a: { value: '1' },
      b: { value: 'x' },
    });
  });
});

describe('isSafePageUrl', () => {
  test('https:// か / 始まりのみ許可', () => {
    expect(WriteBack.isSafePageUrl('https://a.cybozu.com/k/1/')).toBe(true);
    expect(WriteBack.isSafePageUrl('/k/1/')).toBe(true);
    expect(WriteBack.isSafePageUrl('//evil.example/')).toBe(false);
    expect(WriteBack.isSafePageUrl('javascript:alert(1)')).toBe(false);
    expect(WriteBack.isSafePageUrl(undefined)).toBe(false);
  });
});
