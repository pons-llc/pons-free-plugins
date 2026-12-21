(function (root) {
  'use strict';

  // 同梱フォントの輪郭データ(js/data/glyphs-*.js)を読み出す。
  //
  // データは「1文字 + エンコード済み輪郭」を1行とするテキスト。輪郭は1000×1000の座標を
  // GRID単位に丸め、直前の点からの差分で並べたもので、差分1つを次のどちらかで表す。
  //   - -44〜44   : 1文字
  //   - それ以外  : ESCAPE + 2文字
  // 輪郭と輪郭の間はSEPARATORで区切る。元のフォント(約8MB)のままではレコード画面で読み込むには
  // 大きすぎるため、この形式にして数分の1に抑えている。
  const ALPHABET = Array.from({ length: 94 }, (_, i) =>
    String.fromCharCode(33 + i),
  )
    // JSの文字列リテラルでエスケープが必要な文字と、HTMLとして解釈されうる文字は使わない
    .filter((c) => !'"\\<'.includes(c))
    .join('');
  const SEPARATOR = ' ';
  const ESCAPE = ALPHABET[89];
  const BASE = 89;
  const HALF = 44;
  const WIDE_OFFSET = 3960;

  const GRID = 3;

  const encodeNumber = (n) => {
    if (n >= -HALF && n <= HALF) {
      return ALPHABET[n + HALF];
    }
    const v = n + WIDE_OFFSET;
    return ESCAPE + ALPHABET[Math.floor(v / BASE)] + ALPHABET[v % BASE];
  };

  const encodeGlyph = (contours) => {
    let x = 0;
    let y = 0;
    return contours
      .map((contour) =>
        contour
          .map((point) => {
            const [px, py] = point.map((v) => Math.round(v / GRID));
            const s = encodeNumber(px - x) + encodeNumber(py - y);
            x = px;
            y = py;
            return s;
          })
          .join(''),
      )
      .join(SEPARATOR);
  };

  const decodeGlyph = (encoded) => {
    let x = 0;
    let y = 0;
    return encoded.split(SEPARATOR).map((part) => {
      const contour = [];
      let i = 0;
      const next = () => {
        if (part[i] === ESCAPE) {
          i += 3;
          return (
            ALPHABET.indexOf(part[i - 2]) * BASE +
            ALPHABET.indexOf(part[i - 1]) -
            WIDE_OFFSET
          );
        }
        i += 1;
        return ALPHABET.indexOf(part[i - 1]) - HALF;
      };
      while (i < part.length) {
        x += next();
        y += next();
        contour.push([x * GRID, y * GRID]);
      }
      return contour;
    });
  };

  const measure = (contours) => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    contours.forEach((contour) =>
      contour.forEach(([x, y]) => {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }),
    );
    return { minX, minY, width: maxX - minX, height: maxY - minY };
  };

  // dataSourceは { フォントID: データ文字列 }。索引作りは数千行の分割になるため、印影を実際に
  // 作るときまで行わない(レコードを閲覧するだけの画面では何も処理しない)。
  const create = (dataSource) => {
    const indexes = {};
    const getIndex = (fontId) => {
      if (!indexes[fontId]) {
        const index = new Map();
        (dataSource[fontId] || '').split('\n').forEach((line) => {
          if (line) {
            const char = String.fromCodePoint(line.codePointAt(0));
            index.set(char, line.slice(char.length));
          }
        });
        indexes[fontId] = index;
      }
      return indexes[fontId];
    };
    // 収録していない文字はnullを返す
    const get = (fontId, char) => {
      const encoded = getIndex(fontId).get(char);
      if (!encoded) {
        return null;
      }
      const contours = decodeGlyph(encoded);
      return { contours, box: measure(contours) };
    };
    return { get };
  };

  const GlyphStore = { create, encodeGlyph, decodeGlyph };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = GlyphStore;
  } else {
    root.SealGenerator = root.SealGenerator || {};
    root.SealGenerator.GlyphStore = GlyphStore;
  }
})(typeof window !== 'undefined' ? window : globalThis);
