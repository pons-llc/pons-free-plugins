'use strict';

const SealText = require('../js/lib/seal-text');

const join = (columns) => columns.map((c) => c.join(''));

describe('SealText.toColumns', () => {
  test.each([
    ['林', ['林']],
    ['長谷川', ['長谷川']],
    ['勅使河原', ['勅使河原']],
    ['グリーン山', ['グリー', 'ン山']],
  ])('認印: %s は4文字まで縦1列、5文字から2列', (text, expected) => {
    expect(join(SealText.toColumns('mitome', text))).toEqual(expected);
  });

  test.each([
    ['山田商事', ['山田', '商事']],
    ['株式会社山田', ['株式会', '社山田']],
    ['株式会社山田商', ['株式会', '社山田', '商']],
    ['株式会社山田商事㈱', ['株式会', '社山田', '商事㈱']],
  ])('角印: %s を正方形に近い列に分ける', (text, expected) => {
    expect(join(SealText.toColumns('kaku', text))).toEqual(expected);
  });

  test.each([
    ['1文字余れば印', '株式会社山田商事', ['株式会', '社山田', '商事印']],
    ['2文字余れば之印', '株式会社山田商', ['株式会', '社山田', '商之印']],
    ['余らなければ何も足さない', '株式会社山田', ['株式会', '社山田']],
    [
      'すでに印で終わるなら足さない',
      '株式会社山田商印',
      ['株式会', '社山田', '商印'],
    ],
    ['2文字以下には足さない', '山田', ['山田']],
  ])('角印の補完: %s', (_name, text, expected) => {
    expect(join(SealText.toColumns('kaku', text, { fill: true }))).toEqual(
      expected,
    );
  });

  test('空白(全角を含む)で区切ると、その区切りが列になり補完もしない', () => {
    expect(
      join(SealText.toColumns('kaku', '株式会社　山田 之印', { fill: true })),
    ).toEqual(['株式会社', '山田', '之印']);
  });

  test('空文字は列なし', () => {
    expect(SealText.toColumns('mitome', ' 　')).toEqual([]);
    expect(SealText.toColumns('kaku', undefined)).toEqual([]);
  });

  test('サロゲートペアは1文字、異体字セレクターは無視する', () => {
    expect(SealText.toChars('𠮷野')).toEqual(['𠮷', '野']);
    expect(SealText.toChars('葛\u{e0100}城\ufe00')).toEqual(['葛', '城']);
  });
});

describe('SealText.initialText', () => {
  test('認印は名字だけ、角印・丸印は空白を詰めた全体を使う', () => {
    expect(SealText.initialText('mitome', '山田　太郎')).toBe('山田');
    expect(SealText.initialText('kaku', '株式会社 山田商事')).toBe(
      '株式会社山田商事',
    );
    expect(SealText.initialText('maru', undefined)).toBe('');
  });
});

describe('SealText.validate', () => {
  test('未入力と文字数超過をエラーにする', () => {
    expect(SealText.validate({ type: 'mitome', text: ' ' })).toHaveLength(1);
    expect(
      SealText.validate({ type: 'mitome', text: 'あいうえおかきくけ' }),
    ).toEqual(['この種類の印影の文字は8文字までです。']);
    expect(
      SealText.validate({
        type: 'maru',
        text: '山田商事',
        innerText: 'あ'.repeat(13),
      }),
    ).toEqual(['中央の文字は12文字までです。']);
  });

  test('中央の文字は空でもよく、丸印以外では見ない', () => {
    expect(
      SealText.validate({ type: 'maru', text: '山田', innerText: '' }),
    ).toEqual([]);
    expect(
      SealText.validate({
        type: 'kaku',
        text: '山田',
        innerText: 'あ'.repeat(13),
      }),
    ).toEqual([]);
  });
});
