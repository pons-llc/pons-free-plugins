const ConfigStore = require('../js/lib/config-store');

describe('load / serialize', () => {
  test('未設定なら既定値', () => {
    expect(ConfigStore.load(null)).toEqual({
      inquiryField: '',
      categoryField: '',
      apiKeyConfigured: false,
    });
  });

  test('往復できる', () => {
    const config = {
      inquiryField: 'body',
      categoryField: 'category',
      apiKeyConfigured: true,
    };
    expect(ConfigStore.load(ConfigStore.serialize(config))).toEqual(config);
  });
});

describe('validate', () => {
  const fields = {
    body: { type: 'MULTI_LINE_TEXT' },
    title: { type: 'SINGLE_LINE_TEXT' },
    category: {
      type: 'DROP_DOWN',
      options: { 人事: {}, 労務: {}, 財務: {}, 契約: {} },
    },
    category_partial: { type: 'DROP_DOWN', options: { 人事: {} } },
    radio: { type: 'RADIO_BUTTON', options: {} },
  };
  const base = {
    inquiryField: 'body',
    categoryField: 'category',
    apiKeyConfigured: true,
  };
  const opts = { apiKeyEntered: false };

  test('正常', () => {
    expect(ConfigStore.validate(base, fields, opts)).toEqual([]);
    expect(
      ConfigStore.validate(
        { ...base, categoryField: 'title', inquiryField: 'body' },
        fields,
        opts,
      ),
    ).toEqual([]);
  });

  test('必須項目', () => {
    expect(
      ConfigStore.validate(
        { ...base, inquiryField: '', categoryField: '' },
        fields,
        opts,
      ),
    ).toHaveLength(2);
  });

  test('APIキー', () => {
    expect(
      ConfigStore.validate({ ...base, apiKeyConfigured: false }, fields, opts),
    ).toHaveLength(1);
    expect(
      ConfigStore.validate({ ...base, apiKeyConfigured: false }, fields, {
        apiKeyEntered: true,
      }),
    ).toEqual([]);
  });

  test('分類先はドロップダウンか文字列1行のみ(ラジオボタンは常に値があるため不可)', () => {
    expect(
      ConfigStore.validate({ ...base, categoryField: 'radio' }, fields, opts),
    ).toHaveLength(1);
  });

  test('ドロップダウンに足りないカテゴリがあればエラー', () => {
    const errors = ConfigStore.validate(
      { ...base, categoryField: 'category_partial' },
      fields,
      opts,
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('労務');
  });

  test('問い合わせ本文と分類先が同じならエラー', () => {
    expect(
      ConfigStore.validate(
        { ...base, inquiryField: 'title', categoryField: 'title' },
        fields,
        opts,
      ),
    ).toHaveLength(1);
  });
});
