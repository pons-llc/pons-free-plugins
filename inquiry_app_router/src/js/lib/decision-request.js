(function (root) {
  'use strict';

  const AppList =
    typeof module !== 'undefined' && module.exports
      ? require('./app-list')
      : root.InquiryAppRouter.AppList;

  // Gemini Decisions API(AI Studioのドキュメント https://aistudio.google.com/docs/decisions-api で確認)。
  // setProxyConfig()/proxy()はURLの前方一致で秘匿ヘッダー(x-goog-api-key)を付与するため、
  // 両方でこの定数を使う。設定値から任意のURLを組み立てることはしない。
  const DECISIONS_URL =
    'https://generativelanguage.googleapis.com/v1beta/decisions';
  const MODEL = 'gemini-decision-1';

  // 1リクエストの質問数上限(ドキュメント上は1,000問)。
  const MAX_QUESTIONS = 1000;
  // 入力上限は262,144トークン(共有入力+全質問)。文字数での概算のため余裕を持たせる。
  const MAX_TOKENS = 200000;

  // 共有入力(input)は1リクエストにつき1回だけ課金・計上されるが、質問(instructions/criteria)は
  // 質問ごとに計上される。アプリ数×質問の長さがそのまま1分あたりのトークン数(TPM)を押し上げ、
  // 無料枠(50,000TPM)では1回で上限に達したため、判定の基準など全質問に共通する文言は
  // 共有入力側に1回だけ書き、各質問はアプリ名と説明だけにする(criteriaは任意項目なので付けない)。
  const buildInput = (inquiry) =>
    [
      'あなたは社内のkintoneアプリの案内係です。',
      '以下の問い合わせについて、各質問で示すkintoneアプリが、問い合わせの目的(申請・登録・確認・相談など)を達成できるアプリかどうかを判定してください。',
      '無関係なアプリや、別のアプリで扱うべき内容の場合は「いいえ」と判定してください。',
      '',
      '【社内からの問い合わせ内容】',
      String(inquiry || '').trim(),
    ].join('\n');

  const buildQuestion = (app, descMaxLength) => {
    const description = AppList.stripDescription(
      app.description,
      descMaxLength,
    );
    const name = AppList.stripDescription(app.name, 100);
    return {
      key: `app_${app.appId}`,
      question: {
        type: 'noul',
        instructions: `このアプリで対応できますか? アプリ名: ${name} / 説明: ${description || '(なし)'}`,
      },
    };
  };

  // トークン数の概算。日本語は1文字≒1トークン以上になりうるため、文字数をそのまま使う
  // (英数字では過大評価になるが、上限超過を避ける方向の誤差なので許容する)。
  const estimateTokens = (text) => Array.from(String(text || '')).length;

  // 質問キー・型などJSON構造ぶんの余裕として固定値を足す
  const estimateQuestionTokens = (question) =>
    estimateTokens(question.instructions) + 10;

  // 分割後の全リクエストの概算トークン合計(共有入力はリクエストごとに計上される)。
  const estimateRequestsTokens = (requests) =>
    (requests || []).reduce(
      (sum, request) =>
        sum +
        estimateTokens(request.input) +
        Object.values(request.questions).reduce(
          (qSum, question) => qSum + estimateQuestionTokens(question),
          0,
        ),
      0,
    );

  // アプリごとのnoul質問を作り、質問数・トークン概算の上限で複数リクエストに分割する。
  // 各リクエストには同じ問い合わせ本文(共有入力)を入れる。
  const buildRequests = (
    inquiry,
    apps,
    {
      descMaxLength,
      maxQuestions = MAX_QUESTIONS,
      maxTokens = MAX_TOKENS,
    } = {},
  ) => {
    const input = buildInput(inquiry);
    const inputTokens = estimateTokens(input);
    const requests = [];
    let questions = {};
    let count = 0;
    let tokens = inputTokens;

    const flush = () => {
      if (count > 0) {
        requests.push({ model: MODEL, input, questions });
      }
      questions = {};
      count = 0;
      tokens = inputTokens;
    };

    (apps || []).forEach((app) => {
      const { key, question } = buildQuestion(app, descMaxLength);
      const questionTokens = estimateQuestionTokens(question);
      if (
        count > 0 &&
        (count >= maxQuestions || tokens + questionTokens > maxTokens)
      ) {
        flush();
      }
      questions[key] = question;
      count++;
      tokens += questionTokens;
    });
    flush();
    return requests;
  };

  const DecisionRequest = {
    DECISIONS_URL,
    MODEL,
    MAX_QUESTIONS,
    buildInput,
    buildQuestion,
    estimateTokens,
    estimateQuestionTokens,
    estimateRequestsTokens,
    buildRequests,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = DecisionRequest;
  } else {
    root.InquiryAppRouter = root.InquiryAppRouter || {};
    root.InquiryAppRouter.DecisionRequest = DecisionRequest;
  }
})(typeof window !== 'undefined' ? window : globalThis);
