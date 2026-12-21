(function (root) {
  'use strict';

  // GET /k/v1/apps.json の1回あたりの最大取得件数(kintone_doc MCPで確認済み: limitは1〜100)。
  const PAGE_LIMIT = 100;
  // 取得ページ数の安全上限(100件×100ページ=1万アプリ)。無限ループ防止のための保険。
  const DEFAULT_MAX_PAGES = 100;

  const NAMED_ENTITIES = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
  };

  const decodeEntities = (text) =>
    text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
      if (entity[0] === '#') {
        const code =
          entity[1] === 'x' || entity[1] === 'X'
            ? parseInt(entity.slice(2), 16)
            : parseInt(entity.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : '';
      }
      const named = NAMED_ENTITIES[entity.toLowerCase()];
      return named === undefined ? match : named;
    });

  // アプリの説明(HTMLを含みうる)を、判定に渡すプレーンテキストにする。
  // 結果はDOMに挿入せずAPIリクエストの文字列にだけ使う(表示時もtextContentで出す)。
  const stripDescription = (html, maxLength) => {
    if (!html) {
      return '';
    }
    const text = decodeEntities(
      String(html)
        .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/<\/(p|div|li|tr|h[1-6])\s*>/gi, ' ')
        .replace(/<[^>]*>/g, ''),
    )
      .replace(/\s+/g, ' ')
      .trim();
    // 文字数はコードポイント単位で数える(サロゲートペアを途中で切らない)
    const chars = Array.from(text);
    if (maxLength > 0 && chars.length > maxLength) {
      return `${chars.slice(0, maxLength).join('')}…`;
    }
    return text;
  };

  // 「1, 2、3 4」のような入力から数字のIDだけを重複なく取り出す。
  const parseIdList = (raw) => {
    if (!raw) {
      return [];
    }
    const ids = String(raw)
      .split(/[\s,、]+/)
      .filter((s) => /^\d+$/.test(s));
    return Array.from(new Set(ids));
  };

  const filterApps = (apps, { selfAppId, excludeIds, spaceIds }) => {
    const self = String(selfAppId);
    const excluded = new Set((excludeIds || []).map(String));
    const spaces = new Set((spaceIds || []).map(String));
    return (apps || []).filter((app) => {
      const id = String(app.appId);
      if (!/^\d+$/.test(id) || id === self || excluded.has(id)) {
        return false;
      }
      if (spaces.size > 0 && !spaces.has(String(app.spaceId))) {
        return false;
      }
      return true;
    });
  };

  // fetchPage(offset, limit) は apps 配列で解決するPromiseを返す関数(kintone.api呼び出しは呼び出し側)。
  const fetchAllApps = async (
    fetchPage,
    { maxPages = DEFAULT_MAX_PAGES } = {},
  ) => {
    const all = [];
    for (let page = 0; page < maxPages; page++) {
      // ページングは前ページの件数に依存するため逐次実行する

      const apps = (await fetchPage(page * PAGE_LIMIT, PAGE_LIMIT)) || [];
      all.push(...apps);
      if (apps.length < PAGE_LIMIT) {
        break;
      }
    }
    return all;
  };

  const AppList = {
    PAGE_LIMIT,
    stripDescription,
    parseIdList,
    filterApps,
    fetchAllApps,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AppList;
  } else {
    root.InquiryAppRouter = root.InquiryAppRouter || {};
    root.InquiryAppRouter.AppList = AppList;
  }
})(typeof window !== 'undefined' ? window : globalThis);
