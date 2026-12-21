'use strict';

// OFLフォント(TrueType)の輪郭を、印影のSVGパスを組み立てるための軽量なデータへ変換する開発用ツール。
// プラグイン本体には含まれない。外部パッケージは使わない。
//
//   node build-glyph-data.js <font.ttf> <OFL.txt> <データID> <出力先.js>
//
// 出力形式は src/js/lib/glyph-store.js の冒頭コメントを参照(エンコードとデコードは対になっている)。

const fs = require('fs');
const path = require('path');
const { encodeGlyph } = require('../src/js/lib/glyph-store');

const [, , fontPath, licensePath, fontId, outPath] = process.argv;
const buf = fs.readFileSync(fontPath);

const tables = {};
for (let i = 0; i < buf.readUInt16BE(4); i++) {
  const o = 12 + i * 16;
  tables[buf.toString('latin1', o, o + 4)] = buf.readUInt32BE(o + 8);
}
const upm = buf.readUInt16BE(tables.head + 18);
const isLongLoca = buf.readInt16BE(tables.head + 50) === 1;
const glyphOffset = (i) =>
  isLongLoca
    ? buf.readUInt32BE(tables.loca + i * 4)
    : buf.readUInt16BE(tables.loca + i * 2) * 2;

const readCmap = () => {
  const map = new Map();
  for (let i = 0; i < buf.readUInt16BE(tables.cmap + 2); i++) {
    const s = tables.cmap + buf.readUInt32BE(tables.cmap + 8 + i * 8);
    const format = buf.readUInt16BE(s);
    if (format === 12) {
      for (let g = 0; g < buf.readUInt32BE(s + 12); g++) {
        const o = s + 16 + g * 12;
        const start = buf.readUInt32BE(o);
        const end = buf.readUInt32BE(o + 4);
        for (let c = start; c <= end; c++) {
          map.set(c, buf.readUInt32BE(o + 8) + c - start);
        }
      }
    } else if (format === 4) {
      const segX2 = buf.readUInt16BE(s + 6);
      for (let k = 0; k < segX2; k += 2) {
        const end = buf.readUInt16BE(s + 14 + k);
        const start = buf.readUInt16BE(s + 16 + segX2 + k);
        const delta = buf.readUInt16BE(s + 16 + segX2 * 2 + k);
        const rangeAt = s + 16 + segX2 * 3 + k;
        const range = buf.readUInt16BE(rangeAt);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let g = c;
          if (range) {
            g = buf.readUInt16BE(rangeAt + range + (c - start) * 2);
            if (g === 0) continue;
          }
          g = (g + delta) & 0xffff;
          if (g && !map.has(c)) map.set(c, g);
        }
      }
    }
  }
  return map;
};

// 戻り値: 輪郭ごとの [{x, y, on}]
const readContours = (gid) => {
  const start = glyphOffset(gid);
  if (start === glyphOffset(gid + 1)) return [];
  let p = tables.glyf + start;
  const count = buf.readInt16BE(p);
  p += 10;
  if (count < 0) {
    const out = [];
    let flags;
    do {
      flags = buf.readUInt16BE(p);
      const child = buf.readUInt16BE(p + 2);
      p += 4;
      let dx;
      let dy;
      if (flags & 1) {
        dx = buf.readInt16BE(p);
        dy = buf.readInt16BE(p + 2);
        p += 4;
      } else {
        dx = buf.readInt8(p);
        dy = buf.readInt8(p + 1);
        p += 2;
      }
      if (!(flags & 2)) {
        dx = 0;
        dy = 0;
      }
      const f = () => {
        p += 2;
        return buf.readInt16BE(p - 2) / 16384;
      };
      let m = [1, 0, 0, 1];
      if (flags & 8) {
        const v = f();
        m = [v, 0, 0, v];
      } else if (flags & 0x40) m = [f(), 0, 0, f()];
      else if (flags & 0x80) m = [f(), f(), f(), f()];
      readContours(child).forEach((c) =>
        out.push(
          c.map((q) => ({
            x: q.x * m[0] + q.y * m[2] + dx,
            y: q.x * m[1] + q.y * m[3] + dy,
            on: q.on,
          })),
        ),
      );
    } while (flags & 0x20);
    return out;
  }
  const ends = [];
  for (let i = 0; i < count; i++) ends.push(buf.readUInt16BE(p + i * 2));
  p += count * 2;
  p += 2 + buf.readUInt16BE(p);
  const n = ends[count - 1] + 1;
  const flags = [];
  while (flags.length < n) {
    const f = buf[p++];
    flags.push(f);
    if (f & 8) for (let r = buf[p++]; r > 0; r--) flags.push(f);
  }
  const axis = (shortBit, sameBit) => {
    let v = 0;
    return flags.map((f) => {
      if (f & shortBit) v += f & sameBit ? buf[p++] : -buf[p++];
      else if (!(f & sameBit)) {
        v += buf.readInt16BE(p);
        p += 2;
      }
      return v;
    });
  };
  const xs = axis(2, 16);
  const ys = axis(4, 32);
  return ends.map((e, i) => {
    const out = [];
    for (let k = i ? ends[i - 1] + 1 : 0; k <= e; k++)
      out.push({ x: xs[k], y: ys[k], on: !!(flags[k] & 1) });
    return out;
  });
};

// 2次ベジェを折れ線にする
const flatten = (contour) => {
  const pts = [];
  contour.forEach((q, i) => {
    const next = contour[(i + 1) % contour.length];
    pts.push(q);
    if (!q.on && !next.on)
      pts.push({ x: (q.x + next.x) / 2, y: (q.y + next.y) / 2, on: true });
  });
  const first = pts.findIndex((q) => q.on);
  if (first < 0) return [];
  const r = pts.slice(first).concat(pts.slice(0, first));
  r.push(r[0]);
  const out = [r[0]];
  for (let i = 1; i < r.length; i++) {
    if (r[i].on) {
      out.push(r[i]);
      continue;
    }
    const [a, b, c] = [r[i - 1], r[i], r[i + 1]];
    for (let t = 1; t <= 6; t++) {
      const u = t / 6;
      out.push({
        x: (1 - u) ** 2 * a.x + 2 * u * (1 - u) * b.x + u * u * c.x,
        y: (1 - u) ** 2 * a.y + 2 * u * (1 - u) * b.y + u * u * c.y,
      });
    }
    i++;
  }
  return out;
};

// Ramer–Douglas–Peuckerで点を間引く
const simplify = (pts, tol) => {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  let max = -1;
  let at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const q = pts[i];
    const d = len
      ? Math.abs((b.x - a.x) * (a.y - q.y) - (a.x - q.x) * (b.y - a.y)) / len
      : Math.hypot(q.x - a.x, q.y - a.y);
    if (d > max) {
      max = d;
      at = i;
    }
  }
  if (max <= tol) return [a, b];
  return simplify(pts.slice(0, at + 1), tol)
    .slice(0, -1)
    .concat(simplify(pts.slice(at), tol));
};

const isTarget = (c) =>
  (c > 0x20 && c < 0x7f) || // 半角英数字・記号
  (c >= 0x3001 && c <= 0x301f) || // 句読点・括弧・々〆〇
  (c >= 0x3041 && c <= 0x30ff) || // かな
  (c >= 0x3400 && c <= 0x9fff) || // 漢字
  (c >= 0xf900 && c <= 0xfaff) || // 互換漢字(髙・﨑の類)
  (c >= 0xff01 && c <= 0xff5e) || // 全角英数字
  c >= 0x20000;

// 印影は数十〜数百pxで使うため、1000分の6のずれは見た目に影響しない(2.5〜6で見比べて決めた)
const TOLERANCE = 6;
const lines = [];
let points = 0;
[...readCmap()]
  .filter(([c]) => isTarget(c))
  .sort((a, b) => a[0] - b[0])
  .forEach(([code, gid]) => {
    const contours = readContours(gid)
      .map(flatten)
      .filter((c) => c.length > 3)
      .map((c) =>
        simplify(
          c.map((q) => ({ x: (q.x * 1000) / upm, y: (q.y * 1000) / upm })),
          TOLERANCE,
        )
          .slice(0, -1)
          // SVGの向き(下が正)・1000分割の座標にする。880はem上端の高さ
          .map((q) => [q.x, 880 - q.y]),
      )
      .filter((c) => c.length > 2);
    if (!contours.length) return;
    contours.forEach((c) => (points += c.length));
    lines.push(String.fromCodePoint(code) + encodeGlyph(contours));
  });

const body = `/*!
${fs.readFileSync(licensePath, 'utf8').replace(/\r/g, '').trimEnd()}

----
このファイルは上記フォント(${path.basename(fontPath)})の輪郭を簡略化した派生データです。
seal_generator/tools/build-glyph-data.js で生成しています(手で編集しないこと)。
*/
(function (root) {
  'use strict';
  const data = ${JSON.stringify(lines.join('\n'))};
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = data;
  } else {
    root.SealGenerator = root.SealGenerator || {};
    root.SealGenerator.GlyphData = root.SealGenerator.GlyphData || {};
    root.SealGenerator.GlyphData[${JSON.stringify(fontId)}] = data;
  }
})(typeof window !== 'undefined' ? window : globalThis);
`;
fs.writeFileSync(outPath, body);
console.log(
  `${outPath}: ${lines.length}字 / 平均${Math.round(points / lines.length)}点 / ${(Buffer.byteLength(body) / 1e6).toFixed(2)}MB`,
);
