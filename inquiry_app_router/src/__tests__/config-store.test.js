const ConfigStore = require('../js/lib/config-store');

describe('load / serialize', () => {
  test('未設定(null)なら既定値', () => {
    expect(ConfigStore.load(null)).toEqual(ConfigStore.DEFAULTS);
  });

  test('文字列のペイロードを型付きの値に戻す', () => {
    const config = ConfigStore.load({
      inquiryField: 'body',
      buttonSpace: 'sp',
      buttonLabel: '探す',
      topN: '7',
      threshold: '0.45',
      spaceIds: '1,2',
      excludeAppIds: '3',
      descMaxLength: '200',
      cacheMinutes: '0',
      tokenBudget: '3000000',
      resultIdField: 'aid',
      resultNameField: 'aname',
      resultLinkField: 'alink',
      resultListField: 'alist',
      apiKeyConfigured: 'true',
    });
    expect(config).toEqual({
      inquiryField: 'body',
      buttonSpace: 'sp',
      buttonLabel: '探す',
      topN: 7,
      threshold: 0.45,
      spaceIds: '1,2',
      excludeAppIds: '3',
      descMaxLength: 200,
      cacheMinutes: 0,
      tokenBudget: 3000000,
      resultIdField: 'aid',
      resultNameField: 'aname',
      resultLinkField: 'alink',
      resultListField: 'alist',
      apiKeyConfigured: true,
    });
  });

  test('壊れた数値は既定値に戻す', () => {
    const config = ConfigStore.load({
      topN: 'abc',
      threshold: '',
      descMaxLength: '-1',
    });
    expect(config.topN).toBe(ConfigStore.DEFAULTS.topN);
    expect(config.threshold).toBe(ConfigStore.DEFAULTS.threshold);
    expect(config.descMaxLength).toBe(ConfigStore.DEFAULTS.descMaxLength);
  });

  test('serializeはすべて文字列で、loadと往復できる', () => {
    const config = {
      ...ConfigStore.DEFAULTS,
      inquiryField: 'body',
      apiKeyConfigured: true,
    };
    const payload = ConfigStore.serialize(config);
    Object.values(payload).forEach((v) => expect(typeof v).toBe('string'));
    expect(ConfigStore.load(payload)).toEqual(config);
  });
});

describe('validate', () => {
  const fields = {
    body: { type: 'MULTI_LINE_TEXT' },
    memo: { type: 'MULTI_LINE_TEXT' },
    title: { type: 'SINGLE_LINE_TEXT' },
    num: { type: 'NUMBER' },
    link: { type: 'LINK' },
    date: { type: 'DATE' },
  };
  const base = {
    ...ConfigStore.DEFAULTS,
    inquiryField: 'body',
    apiKeyConfigured: true,
  };

  test('正常', () => {
    expect(
      ConfigStore.validate(base, fields, { apiKeyEntered: false }),
    ).toEqual([]);
  });

  test('問い合わせ本文フィールドは必須で、文字列1行/複数行のみ', () => {
    expect(
      ConfigStore.validate({ ...base, inquiryField: '' }, fields, {
        apiKeyEntered: false,
      }),
    ).toHaveLength(1);
    expect(
      ConfigStore.validate({ ...base, inquiryField: 'date' }, fields, {
        apiKeyEntered: false,
      }),
    ).toHaveLength(1);
  });

  test('APIキーは保存済みか今回入力されていれば良い', () => {
    const noKey = { ...base, apiKeyConfigured: false };
    expect(
      ConfigStore.validate(noKey, fields, { apiKeyEntered: false }),
    ).toHaveLength(1);
    expect(
      ConfigStore.validate(noKey, fields, { apiKeyEntered: true }),
    ).toEqual([]);
  });

  test('数値の範囲', () => {
    const errors = ConfigStore.validate(
      {
        ...base,
        topN: 0,
        threshold: 1,
        descMaxLength: 5,
        cacheMinutes: -1,
        tokenBudget: 100,
      },
      fields,
      { apiKeyEntered: false },
    );
    expect(errors).toHaveLength(5);
  });

  test('既定値は無料枠でも収まりやすい値(説明100文字・1分あたり45,000トークン)', () => {
    expect(ConfigStore.DEFAULTS.descMaxLength).toBe(100);
    expect(ConfigStore.DEFAULTS.tokenBudget).toBe(45000);
  });

  test('書き戻し先フィールドの型', () => {
    expect(
      ConfigStore.validate(
        {
          ...base,
          resultIdField: 'num',
          resultNameField: 'title',
          resultLinkField: 'link',
          resultListField: 'memo',
        },
        fields,
        { apiKeyEntered: false },
      ),
    ).toEqual([]);
    expect(
      ConfigStore.validate(
        {
          ...base,
          resultIdField: 'date',
          resultNameField: 'num',
          resultLinkField: 'num',
          resultListField: 'title',
        },
        fields,
        { apiKeyEntered: false },
      ),
    ).toHaveLength(4);
  });

  test('書き戻し先が問い合わせ本文や他の書き戻し先と重複していたらエラー', () => {
    expect(
      ConfigStore.validate({ ...base, resultListField: 'body' }, fields, {
        apiKeyEntered: false,
      }),
    ).toHaveLength(1);
    expect(
      ConfigStore.validate(
        { ...base, resultIdField: 'title', resultNameField: 'title' },
        fields,
        { apiKeyEntered: false },
      ),
    ).toHaveLength(1);
  });
});
