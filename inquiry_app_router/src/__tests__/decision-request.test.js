const DecisionRequest = require('../js/lib/decision-request');

const app = (id, name, description = '') => ({
  appId: String(id),
  name,
  description,
});

describe('定数', () => {
  test('Decisions APIのURLとモデル', () => {
    expect(DecisionRequest.DECISIONS_URL).toBe(
      'https://generativelanguage.googleapis.com/v1beta/decisions',
    );
    expect(DecisionRequest.MODEL).toBe('gemini-decision-1');
  });
});

describe('buildQuestion', () => {
  test('app_<id>キーのnoul質問を作り、アプリ名と整形済みの説明を含める', () => {
    const { key, question } = DecisionRequest.buildQuestion(
      app(101, '旅費精算申請', '<p>出張旅費・交通費の精算</p>'),
      300,
    );
    expect(key).toBe('app_101');
    expect(question.type).toBe('noul');
    expect(question.instructions).toContain('アプリ名: 旅費精算申請');
    expect(question.instructions).toContain('説明: 出張旅費・交通費の精算');
    expect(question.instructions).not.toContain('<p>');
  });

  test('トークン節約のため、共通の判定基準は質問ごとに付けない(共有入力側に1回だけ入れる)', () => {
    const { question } = DecisionRequest.buildQuestion(
      app(101, '旅費精算申請', '出張旅費の精算'),
      300,
    );
    expect(question.criteria).toBeUndefined();
    expect(question.instructions.length).toBeLessThan(60);
    const input = DecisionRequest.buildInput('交通費を精算したい');
    expect(input).toContain('交通費を精算したい');
    expect(input).toContain('判定');
  });

  test('説明が空なら「説明: (なし)」', () => {
    const { question } = DecisionRequest.buildQuestion(app(1, 'A'), 300);
    expect(question.instructions).toContain('説明: (なし)');
  });

  test('説明は最大文字数で切り詰める', () => {
    const { question } = DecisionRequest.buildQuestion(
      app(1, 'A', 'x'.repeat(50)),
      10,
    );
    expect(question.instructions).toContain(`説明: ${'x'.repeat(10)}…`);
    expect(question.instructions).not.toContain('x'.repeat(11));
  });
});

describe('buildRequests', () => {
  const apps = Array.from({ length: 5 }, (_, i) =>
    app(i + 1, `アプリ${i + 1}`),
  );

  test('1リクエストにまとまる場合', () => {
    const requests = DecisionRequest.buildRequests('交通費を精算したい', apps, {
      descMaxLength: 300,
    });
    expect(requests).toHaveLength(1);
    const body = requests[0];
    expect(body.model).toBe('gemini-decision-1');
    expect(body.input).toContain('交通費を精算したい');
    expect(Object.keys(body.questions)).toEqual([
      'app_1',
      'app_2',
      'app_3',
      'app_4',
      'app_5',
    ]);
  });

  test('1リクエストの質問数上限で分割する', () => {
    const requests = DecisionRequest.buildRequests('q', apps, {
      descMaxLength: 300,
      maxQuestions: 2,
    });
    expect(requests.map((r) => Object.keys(r.questions).length)).toEqual([
      2, 2, 1,
    ]);
  });

  test('トークン見積もりの上限で分割する(各リクエストに問い合わせ本文を含む)', () => {
    const longApps = Array.from({ length: 4 }, (_, i) =>
      app(i + 1, 'A', 'x'.repeat(100)),
    );
    const one = DecisionRequest.estimateQuestionTokens(
      DecisionRequest.buildQuestion(longApps[0], 300).question,
    );
    const requests = DecisionRequest.buildRequests('q', longApps, {
      descMaxLength: 300,
      maxTokens:
        DecisionRequest.estimateTokens(DecisionRequest.buildInput('q')) +
        one * 2,
    });
    expect(requests).toHaveLength(2);
    requests.forEach((r) => expect(r.input).toContain('q'));
  });

  test('estimateRequestsTokensは全リクエストの概算合計(共有入力はリクエストごとに数える)', () => {
    const requests = DecisionRequest.buildRequests('q', apps, {
      descMaxLength: 300,
      maxQuestions: 2,
    });
    const inputTokens = DecisionRequest.estimateTokens(
      DecisionRequest.buildInput('q'),
    );
    const questionTokens = Object.values(
      DecisionRequest.buildRequests('q', apps, { descMaxLength: 300 })[0]
        .questions,
    ).reduce((sum, q) => sum + DecisionRequest.estimateQuestionTokens(q), 0);
    expect(DecisionRequest.estimateRequestsTokens(requests)).toBe(
      inputTokens * 3 + questionTokens,
    );
  });

  test('アプリが0件なら空配列', () => {
    expect(
      DecisionRequest.buildRequests('q', [], { descMaxLength: 300 }),
    ).toEqual([]);
  });
});
