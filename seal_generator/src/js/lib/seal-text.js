(function (root) {
  'use strict';

  // 印影の文字列を「列」に分ける。列は右から左の順(columns[0]が右端)、列の中は上から下の順。

  // 文字数の上限。これを超えると1文字が小さくなりすぎて読めない。
  const LIMITS = { mitome: 8, kaku: 30, maru: 30, inner: 12 };

  // 制御文字・書式文字(ゼロ幅など)・異体字セレクターは1文字として配置できないので除く
  const INVISIBLE = /[\p{Cc}\p{Cf}\p{Variation_Selector}]/gu;

  const splitSegments = (text) =>
    String(text || '')
      .split(/\s+/u)
      .map((s) => Array.from(s.replace(INVISIBLE, '')))
      .filter((chars) => chars.length > 0);

  const toChars = (text) => splitSegments(text).flat();

  const chunk = (chars, size) => {
    const out = [];
    for (let i = 0; i < chars.length; i += size) {
      out.push(chars.slice(i, i + size));
    }
    return out;
  };

  // 正方形に近いマス目にするときの列数と、1列の文字数
  const gridSize = (count) => {
    const columns = Math.max(1, Math.round(Math.sqrt(count)));
    return { columns, rows: Math.ceil(count / columns) };
  };

  // マス目が1〜2文字だけ余るとき、慣例にならって「印」「之印」で埋める
  const addFiller = (chars) => {
    const { columns, rows } = gridSize(chars.length);
    const shortage = columns * rows - chars.length;
    if (chars.length < 3 || chars[chars.length - 1] === '印') {
      return chars;
    }
    if (shortage === 1) {
      return chars.concat('印');
    }
    return shortage === 2 ? chars.concat('之', '印') : chars;
  };

  const toGrid = (chars) => chunk(chars, gridSize(chars.length).rows);

  // 空白で区切られていれば、その区切りをそのまま列にする(自動の割り付けより利用者の指定を優先)
  const toColumns = (kind, text, { fill = false } = {}) => {
    const segments = splitSegments(text);
    if (segments.length > 1) {
      return segments;
    }
    const chars = segments[0] || [];
    if (chars.length === 0) {
      return [];
    }
    if (kind === 'mitome') {
      return chars.length <= 4
        ? [chars]
        : chunk(chars, Math.ceil(chars.length / 2));
    }
    return toGrid(kind === 'kaku' && fill ? addFiller(chars) : chars);
  };

  // フィールドの値から印影の文字の初期値を作る。
  //   認印: 「山田 太郎」のように空白があれば名字だけ
  //   角印・丸印: 会社名の空白は列の区切りではないので詰める
  const initialText = (type, value) => {
    const segments = splitSegments(value).map((chars) => chars.join(''));
    return type === 'mitome' ? segments[0] || '' : segments.join('');
  };

  const validate = (params) => {
    const errors = [];
    const count = toChars(params.text).length;
    const limit = LIMITS[params.type];
    if (count === 0) {
      errors.push('印影の文字を入力してください。');
    } else if (count > limit) {
      errors.push(`この種類の印影の文字は${limit}文字までです。`);
    }
    if (
      params.type === 'maru' &&
      toChars(params.innerText).length > LIMITS.inner
    ) {
      errors.push(`中央の文字は${LIMITS.inner}文字までです。`);
    }
    return errors;
  };

  const SealText = { LIMITS, toChars, toColumns, initialText, validate };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SealText;
  } else {
    root.SealGenerator = root.SealGenerator || {};
    root.SealGenerator.SealText = SealText;
  }
})(typeof window !== 'undefined' ? window : globalThis);
