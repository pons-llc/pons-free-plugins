(function (root) {
  'use strict';

  // Gemini Decisions API(https://aistudio.google.com/docs/decisions-api で確認)。
  // setProxyConfig()/proxy()はURLの前方一致で秘匿ヘッダー(x-goog-api-key)を付与するため両方で使う。
  const DECISIONS_URL =
    'https://generativelanguage.googleapis.com/v1beta/decisions';
  const MODEL = 'gemini-decision-1';

  // 質問キーは[A-Za-z0-9_-]+・64文字以内(ドキュメントの制約)
  const QUESTION_KEY = 'category';

  // 問い合わせ本文の送信上限(長文でも分類には冒頭で十分なため。トークン消費も抑える)
  const MAX_INQUIRY_LENGTH = 2000;

  // 確信度(=選ばれた選択肢の確率)がこれ未満なら分類せず空欄のままにする
  const MIN_CONFIDENCE = 0.4;

  // 分類カテゴリ(ハードコード)。choiceの選択肢はcriteriaのキーで決まる。
  // キーはASCIIにしておき(ドキュメント上は日本語も可だが例が無いため)、表示名=フィールドに入れる値はlabel。
  // ドキュメントの推奨に従い、どれにも当てはまらない場合の受け皿として「other」を用意する。
  const CATEGORIES = [
    {
      key: 'hr',
      label: '人事',
      description:
        '人事: 採用、異動、昇格・昇給、人事評価、組織・配置、研修・人材育成、退職手続きなど、人の配置や評価に関すること',
    },
    {
      key: 'labor',
      label: '労務',
      description:
        '労務: 勤怠、休暇・休職、労働時間・残業、給与計算、社会保険、福利厚生、労災、ハラスメント相談など、働く環境や労働条件に関すること',
    },
    {
      key: 'finance',
      label: '財務',
      description:
        '財務: 経費精算、立替、支払、請求書、予算、会計処理、決算、資金など、お金の出入りや会計に関すること',
    },
    {
      key: 'contract',
      label: '契約',
      description:
        '契約: 契約書の作成・審査・締結・更新・解約、押印、取引先との合意内容、NDAなど、契約や法務に関すること',
    },
  ];
  const OTHER = {
    key: 'other',
    description: 'その他: 上記のいずれにも当てはまらない問い合わせ',
  };

  const truncate = (text, max) => Array.from(text).slice(0, max).join('');

  const buildRequest = (inquiry) => {
    const criteria = {};
    CATEGORIES.forEach((c) => {
      criteria[c.key] = c.description;
    });
    criteria[OTHER.key] = OTHER.description;
    return {
      model: MODEL,
      input: `【社内からの問い合わせ内容】\n${truncate(String(inquiry || '').trim(), MAX_INQUIRY_LENGTH)}`,
      questions: {
        [QUESTION_KEY]: {
          type: 'choice',
          instructions:
            'この社内問い合わせを担当部門のカテゴリに分類してください。どのカテゴリに最も当てはまりますか?',
          criteria,
        },
      },
    };
  };

  // 応答({answers: {category: {type:'choice', choice, probabilities, confidence}}})から
  // フィールドに入れるカテゴリ名を取り出す。分類しない場合はlabel=null。
  const pickCategory = (response) => {
    const answer =
      response && response.answers && response.answers[QUESTION_KEY];
    if (!answer || answer.type !== 'choice') {
      return { label: null, confidence: null };
    }
    const confidence =
      typeof answer.confidence === 'number' ? answer.confidence : null;
    const category = CATEGORIES.find((c) => c.key === answer.choice);
    if (!category || confidence === null || confidence < MIN_CONFIDENCE) {
      return { label: null, confidence };
    }
    return { label: category.label, confidence };
  };

  const parseJson = (text) => {
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  };

  const errorMessage = (status, body) => {
    const data = parseJson(body);
    const message = String((data && data.error && data.error.message) || '');
    const detail = message
      ? `\n(詳細: ${message.replace(/\s+/g, ' ').slice(0, 200)})`
      : '';
    if (
      status === 401 ||
      status === 403 ||
      /API_KEY_INVALID|API key/i.test(message)
    ) {
      return 'AIによる自動分類に失敗しました(APIキーが正しくない、または権限がありません)。アプリ管理者にプラグイン設定のAPIキーを確認してもらってください。';
    }
    if (status === 429) {
      return `AIの利用上限に達したため、自動分類できませんでした。${detail}`;
    }
    return `AIによる自動分類に失敗しました(状態コード: ${status})。${detail}`;
  };

  // 分類先フィールドの選択肢に4カテゴリが揃っているか(ドロップダウンのみ確認)。
  // field は kintone.app.getFormFields() の1フィールド分({type, options: {ラベル: {...}}})。
  const missingOptions = (field) => {
    if (!field || field.type !== 'DROP_DOWN') {
      return [];
    }
    const options = field.options || {};
    return CATEGORIES.map((c) => c.label).filter((label) => !options[label]);
  };

  const Classify = {
    DECISIONS_URL,
    MODEL,
    QUESTION_KEY,
    MAX_INQUIRY_LENGTH,
    MIN_CONFIDENCE,
    CATEGORIES,
    buildRequest,
    pickCategory,
    parseJson,
    errorMessage,
    missingOptions,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Classify;
  } else {
    root.InquiryClassifier = root.InquiryClassifier || {};
    root.InquiryClassifier.Classify = Classify;
  }
})(typeof window !== 'undefined' ? window : globalThis);
