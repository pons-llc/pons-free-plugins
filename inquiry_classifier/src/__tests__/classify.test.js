const Classify = require('../js/lib/classify');

describe('CATEGORIES', () => {
  test('人事・労務・財務・契約の4カテゴリ(ハードコード)', () => {
    expect(Classify.CATEGORIES.map((c) => c.label)).toEqual([
      '人事',
      '労務',
      '財務',
      '契約',
    ]);
  });
});

describe('buildRequest', () => {
  test('1問のchoice質問。選択肢はcriteriaのキーで、4カテゴリ+その他', () => {
    const body = Classify.buildRequest('交通費の立替精算をしたい');
    expect(body.model).toBe('gemini-decision-1');
    expect(body.input).toContain('交通費の立替精算をしたい');
    const question = body.questions[Classify.QUESTION_KEY];
    expect(question.type).toBe('choice');
    expect(question.instructions).toBeTruthy();
    expect(Object.keys(question.criteria).sort()).toEqual(
      ['contract', 'finance', 'hr', 'labor', 'other'].sort(),
    );
    Object.values(question.criteria).forEach((d) => expect(d).toBeTruthy());
  });

  test('質問キーは[A-Za-z0-9_-]で64文字以内', () => {
    expect(Classify.QUESTION_KEY).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
  });

  test('問い合わせ本文は前後の空白を除き、最大文字数で切り詰める', () => {
    const body = Classify.buildRequest(`  ${'あ'.repeat(5000)}  `);
    expect(body.input).toContain('あ'.repeat(Classify.MAX_INQUIRY_LENGTH));
    expect(body.input).not.toContain(
      'あ'.repeat(Classify.MAX_INQUIRY_LENGTH + 1),
    );
  });
});

describe('pickCategory', () => {
  const response = (choice, confidence) => ({
    answers: {
      [Classify.QUESTION_KEY]: {
        type: 'choice',
        choice,
        probabilities: {},
        confidence,
      },
    },
  });

  test('選ばれたキーをカテゴリ名にして返す', () => {
    expect(Classify.pickCategory(response('finance', 0.92))).toEqual({
      label: '財務',
      confidence: 0.92,
    });
    expect(Classify.pickCategory(response('hr', 0.6)).label).toBe('人事');
    expect(Classify.pickCategory(response('labor', 0.6)).label).toBe('労務');
    expect(Classify.pickCategory(response('contract', 0.6)).label).toBe('契約');
  });

  test('「その他」は分類しない(null)', () => {
    expect(Classify.pickCategory(response('other', 0.9)).label).toBeNull();
  });

  test('確信度が最低値未満なら分類しない(null)', () => {
    expect(
      Classify.pickCategory(response('finance', Classify.MIN_CONFIDENCE - 0.01))
        .label,
    ).toBeNull();
    expect(
      Classify.pickCategory(response('finance', Classify.MIN_CONFIDENCE)).label,
    ).toBe('財務');
  });

  test('応答の形が想定外ならnull', () => {
    expect(Classify.pickCategory(null).label).toBeNull();
    expect(Classify.pickCategory({}).label).toBeNull();
    expect(Classify.pickCategory(response('unknown', 0.9)).label).toBeNull();
    expect(
      Classify.pickCategory({
        answers: { [Classify.QUESTION_KEY]: { type: 'noul', noul: 0.9 } },
      }).label,
    ).toBeNull();
  });
});

describe('errorMessage', () => {
  test('APIキー不備', () => {
    expect(Classify.errorMessage(403, '')).toContain('APIキー');
    expect(
      Classify.errorMessage(
        400,
        JSON.stringify({ error: { message: 'API key not valid' } }),
      ),
    ).toContain('APIキー');
  });

  test('429は利用上限', () => {
    expect(Classify.errorMessage(429, '')).toContain('上限');
  });

  test('その他は状態コード', () => {
    expect(Classify.errorMessage(500, '')).toContain('500');
  });
});

describe('isCategoryFieldReady', () => {
  test('ドロップダウンは4カテゴリすべてを選択肢に持つ必要がある', () => {
    const options = { 人事: {}, 労務: {}, 財務: {}, 契約: {} };
    expect(Classify.missingOptions({ type: 'DROP_DOWN', options })).toEqual([]);
    expect(
      Classify.missingOptions({
        type: 'DROP_DOWN',
        options: { 人事: {}, 財務: {} },
      }),
    ).toEqual(['労務', '契約']);
  });

  test('文字列1行は選択肢の確認不要', () => {
    expect(Classify.missingOptions({ type: 'SINGLE_LINE_TEXT' })).toEqual([]);
  });
});
