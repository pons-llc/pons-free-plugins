'use strict';

const GlyphStore = require('../js/lib/glyph-store');
const { store } = require('./helpers');

describe('GlyphStore', () => {
  test('エンコードした輪郭を同じ座標に戻せる(大きな差分・負の差分・複数輪郭)', () => {
    const contours = [
      [
        [0, 0],
        [999, -300],
        [132, 135],
      ],
      [
        [-600, 1200],
        [-597, 1197],
        [0, 3],
      ],
    ];
    expect(GlyphStore.decodeGlyph(GlyphStore.encodeGlyph(contours))).toEqual(
      contours,
    );
  });

  test.each(['brush', 'antique'])(
    '%s: 名字・会社名でよく使う文字と異体字を収録している',
    (font) => {
      const chars = Array.from(
        '株式会社有限合同之印代表取締役山田佐藤鈴木高橋髙﨑齋齊邊邉濵德々ヶァンーAZ09&・',
      );
      expect(chars.filter((c) => !store.get(font, c))).toEqual([]);
    },
  );

  test('字形は1000×1000の枠におおむね収まる', () => {
    const { box } = store.get('brush', '印');
    expect(box.width).toBeGreaterThan(600);
    expect(box.height).toBeGreaterThan(600);
    expect(box.minX).toBeGreaterThan(-100);
    expect(box.minX + box.width).toBeLessThan(1100);
  });

  test('収録していない文字・フォントはnull', () => {
    expect(store.get('brush', '😀')).toBeNull();
    expect(store.get('unknown', '印')).toBeNull();
  });
});
