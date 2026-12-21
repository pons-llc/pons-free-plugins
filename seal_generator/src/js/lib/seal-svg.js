(function (root) {
  'use strict';

  // 印影のSVG文字列を組み立てる。文字はフォント名ではなく輪郭のパスとして書き出すので、
  // 閲覧する端末に入っているフォントに関係なく、どこで開いても同じ印影になる。
  const isNode = typeof module !== 'undefined' && module.exports;
  const SealLayout = isNode
    ? require('./seal-layout')
    : root.SealGenerator.SealLayout;
  const SealParams = isNode
    ? require('./seal-params')
    : root.SealGenerator.SealParams;

  const CENTER = 500;
  // 縦横の伸縮率の差の上限(「一」が太い棒に、「ト」が横に広がりすぎるのを防ぐ)
  const MAX_ANISOTROPY = 1.6;
  // 小書きの「ャ」や「・」をマスいっぱいに引き伸ばさないための、全角文字に対する拡大の上限
  const MAX_ENLARGE = 1.3;
  // 丸印は文字が小さいので、標準でもわずかに太らせ、太い側は潰れないように抑える
  const STROKE_WIDTHS = {
    mitome: { normal: 0, bold: 9, heavy: 18 },
    kaku: { normal: 0, bold: 7, heavy: 14 },
    maru: { normal: 3, bold: 6, heavy: 10 },
  };
  // threshold: ノイズがこの値を下回る部分のインクを抜く(かすれ) / blur: 輪郭のゆがみ(にじみ)
  const WEATHERING = {
    weak: { threshold: 0.22, blur: 7 },
    medium: { threshold: 0.275, blur: 11 },
    strong: { threshold: 0.33, blur: 15 },
  };

  const escapeXml = (value) =>
    String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const rotatePoint = ([x, y], angle) => {
    const rad = (angle * Math.PI) / 180;
    return [
      x * Math.cos(rad) - y * Math.sin(rad),
      x * Math.sin(rad) + y * Math.cos(rad),
    ];
  };

  const glyphToPath = (glyph, placement) => {
    const { box, contours } = glyph;
    const boxWidth = placement.vertical ? box.height : box.width;
    const boxHeight = placement.vertical ? box.width : box.height;
    const fitX = placement.width / Math.max(1, boxWidth);
    const fitY = placement.height / Math.max(1, boxHeight);
    const limitX = Math.min(fitX, (placement.width / 900) * MAX_ENLARGE);
    const scaleY = Math.min(fitY, limitX * MAX_ANISOTROPY);
    const scaleX = Math.min(limitX, scaleY * MAX_ANISOTROPY);
    const midX = box.minX + box.width / 2;
    const midY = box.minY + box.height / 2;

    return contours
      .map((contour) => {
        let prev = null;
        let d = '';
        contour.forEach(([px, py]) => {
          const local = placement.vertical
            ? [-(py - midY), px - midX]
            : [px - midX, py - midY];
          const [rx, ry] = rotatePoint(
            [local[0] * scaleX, local[1] * scaleY],
            placement.angle,
          );
          const x = Math.round(placement.cx + rx);
          const y = Math.round(placement.cy + ry);
          if (!prev) {
            d = `M${x} ${y}l`;
          } else if (x !== prev[0] || y !== prev[1]) {
            d += `${d.endsWith('l') ? '' : ' '}${x - prev[0]} ${y - prev[1]}`;
          }
          prev = [x, y];
        });
        return d.endsWith('l') ? '' : `${d}z`;
      })
      .join('');
  };

  // 収録していない文字は端末のフォントで描く(この文字だけ見え方が端末によって変わる)
  const fallbackText = (placement) => {
    const size = Math.round(Math.min(placement.width, placement.height));
    const x = Math.round(placement.cx);
    const y = Math.round(placement.cy);
    return (
      `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle"` +
      ` dominant-baseline="central" font-family="serif" stroke="none"` +
      ` transform="rotate(${Math.round(placement.angle)} ${x} ${y})">` +
      `${escapeXml(placement.char)}</text>`
    );
  };

  const frameToSvg = (frame) => {
    const stroke = `fill="none" stroke-width="${frame.strokeWidth}"`;
    if (frame.shape === 'circle') {
      return `<circle cx="${CENTER}" cy="${CENTER}" r="${frame.r}" ${stroke}/>`;
    }
    const at = CENTER - frame.size / 2;
    return (
      `<rect x="${at}" y="${at}" width="${frame.size}" height="${frame.size}"` +
      ` rx="${frame.radius}" ${stroke}/>`
    );
  };

  const buildFilter = ({ weathering, seed }) => {
    const level = WEATHERING[weathering];
    if (!level) {
      return '';
    }
    const gain = 9;
    const offset = (-gain * level.threshold).toFixed(2);
    return (
      '<filter id="ink" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">' +
      `<feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="${seed}" result="edge"/>` +
      `<feDisplacementMap in="SourceGraphic" in2="edge" scale="${level.blur}" xChannelSelector="R" yChannelSelector="G" result="ink"/>` +
      `<feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves="4" seed="${seed + 1}"/>` +
      `<feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${gain} 0 0 0 ${offset}" result="grain"/>` +
      '<feComposite in="ink" in2="grain" operator="in"/>' +
      '</filter>'
    );
  };

  // 傾けたときに枠の角が画像からはみ出さないように縮める
  const buildTransform = ({ type, tilt }) => {
    if (!tilt) {
      return '';
    }
    const rad = (Math.abs(tilt) * Math.PI) / 180;
    const scale = type === 'kaku' ? 1 / (Math.cos(rad) + Math.sin(rad)) : 1;
    return (
      ` transform="translate(${CENTER} ${CENTER}) rotate(${tilt})` +
      ` scale(${scale.toFixed(3)}) translate(-${CENTER} -${CENTER})"`
    );
  };

  // 戻り値: { svg, missing }。missingは同梱フォントに収録されていない文字の一覧
  const render = (rawParams, glyphStore) => {
    const params = SealParams.normalize(rawParams);
    const glyphs = new Map();
    const getGlyph = (char) => {
      if (!glyphs.has(char)) {
        glyphs.set(char, glyphStore.get(params.font, char));
      }
      return glyphs.get(char);
    };
    const { frames, placements } = SealLayout.build(
      params,
      (char, vertical) => {
        const glyph = getGlyph(char);
        if (!glyph) {
          return 900;
        }
        return vertical ? glyph.box.width : glyph.box.height;
      },
    );

    const missing = [];
    let path = '';
    let texts = '';
    placements.forEach((placement) => {
      const glyph = getGlyph(placement.char);
      if (glyph) {
        path += glyphToPath(glyph, placement);
      } else {
        texts += fallbackText(placement);
        if (!missing.includes(placement.char)) {
          missing.push(placement.char);
        }
      }
    });

    const filter = buildFilter(params);
    const strokeWidth = STROKE_WIDTHS[params.type][params.weight];
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 1000 1000"' +
      ` data-inkan="${escapeXml(JSON.stringify(params))}">` +
      filter +
      `<g fill="${params.color}" stroke="${params.color}"${filter ? ' filter="url(#ink)"' : ''}${buildTransform(params)}>` +
      frames.map(frameToSvg).join('') +
      (path
        ? `<path stroke-width="${strokeWidth}" stroke-linejoin="round" d="${path}"/>`
        : '') +
      texts +
      '</g></svg>';
    return { svg, missing };
  };

  const SealSvg = { render };

  if (isNode) {
    module.exports = SealSvg;
  } else {
    root.SealGenerator = root.SealGenerator || {};
    root.SealGenerator.SealSvg = SealSvg;
  }
})(typeof window !== 'undefined' ? window : globalThis);
