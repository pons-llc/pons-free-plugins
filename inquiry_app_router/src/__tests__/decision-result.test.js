const DecisionResult = require('../js/lib/decision-result');

const apps = [
  { appId: '1', name: 'A', description: '' },
  { appId: '2', name: 'B', description: '' },
  { appId: '3', name: 'C', description: '' },
  { appId: '10', name: 'D', description: '' },
];

const noul = (p) => ({ type: 'noul', noul: p, confidence: Math.max(p, 1 - p) });

describe('rankApps', () => {
  test('複数レスポンスをマージし、確率の降順・しきい値以上・上位N件', () => {
    const responses = [
      { answers: { app_1: noul(0.2), app_2: noul(0.9) } },
      { answers: { app_3: noul(0.5), app_10: noul(0.7) } },
    ];
    const result = DecisionResult.rankApps(apps, responses, {
      topN: 2,
      threshold: 0.3,
    });
    expect(result.map((r) => [r.appId, r.probability])).toEqual([
      ['2', 0.9],
      ['10', 0.7],
    ]);
    expect(result[0].name).toBe('B');
  });

  test('同率はappIdの数値昇順', () => {
    const responses = [
      {
        answers: { app_10: noul(0.8), app_2: noul(0.8), app_3: noul(0.8) },
      },
    ];
    const result = DecisionResult.rankApps(apps, responses, {
      topN: 5,
      threshold: 0.1,
    });
    expect(result.map((r) => r.appId)).toEqual(['2', '3', '10']);
  });

  test('回答が無い・型が違う・数値でないものは無視する', () => {
    const responses = [
      {
        answers: {
          app_1: { type: 'choice', choice: 'x' },
          app_2: { type: 'noul', noul: 'abc' },
          app_3: noul(0.6),
        },
      },
      null,
      {},
    ];
    const result = DecisionResult.rankApps(apps, responses, {
      topN: 5,
      threshold: 0.3,
    });
    expect(result.map((r) => r.appId)).toEqual(['3']);
  });

  test('しきい値ちょうどは含める', () => {
    const result = DecisionResult.rankApps(
      apps,
      [{ answers: { app_1: noul(0.3) } }],
      { topN: 5, threshold: 0.3 },
    );
    expect(result).toHaveLength(1);
  });
});

describe('formatPercent', () => {
  test('四捨五入した%表記', () => {
    expect(DecisionResult.formatPercent(0.974)).toBe('97%');
    expect(DecisionResult.formatPercent(0.015)).toBe('2%');
  });
});

describe('parseJson', () => {
  test('不正なJSONはnull', () => {
    expect(DecisionResult.parseJson('{')).toBeNull();
    expect(DecisionResult.parseJson('{"a":1}')).toEqual({ a: 1 });
  });
});

describe('errorMessage', () => {
  test('APIキーの不備(400 API_KEY_INVALID / 401 / 403)', () => {
    expect(
      DecisionResult.errorMessage(
        400,
        JSON.stringify({
          error: {
            status: 'INVALID_ARGUMENT',
            message: 'API key not valid. reason: API_KEY_INVALID',
          },
        }),
      ),
    ).toContain('APIキー');
    expect(DecisionResult.errorMessage(401, '')).toContain('APIキー');
    expect(DecisionResult.errorMessage(403, '')).toContain('APIキー');
  });

  test('429は利用上限', () => {
    expect(DecisionResult.errorMessage(429, '')).toContain('上限');
  });

  test('429は上限の種類(1分あたりのトークン数/1日のリクエスト数)を区別し、詳細を添える', () => {
    const perMinute = DecisionResult.errorMessage(
      429,
      JSON.stringify({
        error: {
          status: 'RESOURCE_EXHAUSTED',
          message:
            'Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_input_token_count, limit: 50000, model: gemini-decision-1. Please retry in 41s.',
          details: [
            {
              violations: [
                {
                  quotaId:
                    'GenerateContentInputTokensPerModelPerMinute-FreeTier',
                },
              ],
            },
          ],
        },
      }),
    );
    expect(perMinute).toContain('1分あたり');
    expect(perMinute).toContain('limit: 50000');

    const perDay = DecisionResult.errorMessage(
      429,
      JSON.stringify({
        error: {
          message: 'Quota exceeded',
          details: [
            {
              violations: [
                {
                  quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier',
                },
              ],
            },
          ],
        },
      }),
    );
    expect(perDay).toContain('1日');
  });

  test('安全性フィルター(400 + error.code)', () => {
    expect(
      DecisionResult.errorMessage(
        400,
        JSON.stringify({ error: { code: 'safety' } }),
      ),
    ).toContain('判定できない内容');
  });

  test('その他は状態コードを含めた汎用メッセージ', () => {
    expect(DecisionResult.errorMessage(500, 'oops')).toContain('500');
  });

  test('詳細は200文字で切り詰める', () => {
    const message = DecisionResult.errorMessage(
      500,
      JSON.stringify({ error: { message: 'x'.repeat(500) } }),
    );
    expect(message).toContain('x'.repeat(200));
    expect(message).not.toContain('x'.repeat(201));
  });
});

describe('tokenBudgetMessage', () => {
  test('見積もりトークン数・アプリ数・対処法を含む', () => {
    const message = DecisionResult.tokenBudgetMessage(62000, 45000, 210);
    expect(message).toContain('62,000');
    expect(message).toContain('45,000');
    expect(message).toContain('210');
    expect(message).toContain('対象スペース');
  });
});
