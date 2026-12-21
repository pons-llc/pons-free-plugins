(function (root) {
  'use strict';

  const parseJson = (text) => {
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  };

  // 複数のDecisions APIレスポンス({answers: {app_<id>: {type:'noul', noul, confidence}}})を
  // マージし、確率の降順(同率はappIdの数値昇順)で、しきい値以上の上位topN件を返す。
  const rankApps = (apps, responses, { topN, threshold }) => {
    const probabilityByKey = {};
    (responses || []).forEach((response) => {
      const answers = (response && response.answers) || {};
      Object.keys(answers).forEach((key) => {
        const answer = answers[key];
        if (
          answer &&
          answer.type === 'noul' &&
          typeof answer.noul === 'number' &&
          Number.isFinite(answer.noul)
        ) {
          probabilityByKey[key] = answer.noul;
        }
      });
    });

    return (apps || [])
      .map((app) => ({
        appId: String(app.appId),
        name: app.name,
        description: app.description,
        spaceId: app.spaceId,
        probability: probabilityByKey[`app_${app.appId}`],
      }))
      .filter(
        (c) => typeof c.probability === 'number' && c.probability >= threshold,
      )
      .sort(
        (a, b) =>
          b.probability - a.probability || Number(a.appId) - Number(b.appId),
      )
      .slice(0, topN);
  };

  const formatPercent = (probability) => `${Math.round(probability * 100)}%`;

  const DETAIL_MAX_LENGTH = 200;

  // Googleのエラー本文(error.message)を、原因の切り分け用に短くして添える。
  // 表示はtextContentで行う(呼び出し側)。APIキー自体はレスポンスに含まれない。
  const detailSuffix = (message) => {
    const text = String(message || '')
      .replace(/\s+/g, ' ')
      .trim();
    return text ? `\n(詳細: ${text.slice(0, DETAIL_MAX_LENGTH)})` : '';
  };

  // 429の原因(1分あたり/1日/金額)を、メッセージとdetails[].violations[].quotaId等から推定する。
  const quotaKind = (error) => {
    const haystack = `${error.message || ''} ${JSON.stringify(error.details || [])}`;
    if (/per\s*minute|perminute|per_minute|retry in \d+/i.test(haystack)) {
      return 'minute';
    }
    if (/per\s*day|perday|per_day/i.test(haystack)) {
      return 'day';
    }
    if (/spend|billing|budget/i.test(haystack)) {
      return 'spend';
    }
    return '';
  };

  const QUOTA_MESSAGES = {
    minute:
      'AIの1分あたりの利用上限(リクエスト数またはトークン数)に達しました。1分ほど待ってから再度お試しください。繰り返し発生する場合は、アプリ管理者がプラグイン設定で対象スペースやアプリ説明の文字数を絞るか、課金を有効にしたAPIキーに切り替えてください。',
    day: 'AIの1日あたりの利用上限に達しました。明日(太平洋時間の0時以降)に再度お試しいただくか、アプリ管理者に課金を有効にしたAPIキーへの切り替えを依頼してください。',
    spend:
      'AIの利用金額の上限に達しました。アプリ管理者にGoogle側の上限設定を確認してもらってください。',
    '': 'AIの利用上限に達しました。しばらく待ってから再度お試しください。',
  };

  // Decisions APIのエラーを利用者向けの日本語メッセージにする。
  const errorMessage = (status, body) => {
    const data = parseJson(body);
    const error = (data && data.error) || {};
    const message = String(error.message || '');
    const code = String(error.code || '');

    if (
      status === 401 ||
      status === 403 ||
      /API_KEY_INVALID|API key/i.test(message)
    ) {
      return 'AIの判定に失敗しました(APIキーが正しくない、または権限がありません)。アプリ管理者にプラグイン設定のAPIキーを確認してもらってください。';
    }
    if (status === 429) {
      return QUOTA_MESSAGES[quotaKind(error)] + detailSuffix(message);
    }
    if (
      status === 400 &&
      /^(safety|prohibited_content|blocklist|image_safety|content_blocked)$/.test(
        code,
      )
    ) {
      return 'AIが判定できない内容が含まれていました。問い合わせ内容を見直してください。';
    }
    return (
      `AIの判定に失敗しました(状態コード: ${status})。時間をおいて再度お試しください。` +
      detailSuffix(message)
    );
  };

  // 送信前の見積もりが1分あたりのトークン上限を超える場合のメッセージ(APIを呼ばずに止める)。
  const tokenBudgetMessage = (estimated, budget, appCount) =>
    `判定対象のアプリが多く(${appCount}件、見積もり約${estimated.toLocaleString('en-US')}トークン)、` +
    `プラグイン設定の「1分あたりのトークン上限」(${budget.toLocaleString('en-US')})を超えるため送信を中止しました。` +
    'アプリ管理者は、対象スペースIDの指定・除外アプリの追加・アプリ説明の最大文字数の削減のいずれかで対象を絞るか、' +
    '課金を有効にしたAPIキーに切り替えたうえで上限値を引き上げてください。';

  const DecisionResult = {
    parseJson,
    rankApps,
    formatPercent,
    errorMessage,
    tokenBudgetMessage,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = DecisionResult;
  } else {
    root.InquiryAppRouter = root.InquiryAppRouter || {};
    root.InquiryAppRouter.DecisionResult = DecisionResult;
  }
})(typeof window !== 'undefined' ? window : globalThis);
