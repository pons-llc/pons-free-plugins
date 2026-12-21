(function (root) {
  'use strict';

  // 印影の枠と、文字1つずつの配置(中心・幅・高さ・回転)を計算する。座標系は1000×1000。
  const SealText =
    typeof module !== 'undefined' && module.exports
      ? require('./seal-text')
      : root.SealGenerator.SealText;

  const CENTER = 500;
  const OUTER_RADIUS = 470;
  const OUTER_STROKE = 34;
  // 代表者印の内側の円と、外周の文字を置く帯
  const INNER_RADIUS = 288;
  const RING_RADIUS = 372;
  const RING_HEIGHT = 128;
  // 外周の文字の間隔(度)。文字数が少ないときに間延びしないよう上限を設ける
  const MAX_RING_STEP = 44;
  const CELL_FILL = 0.93;

  // 縦書きで90度回す文字(長音・ダッシュ・括弧)
  const ROTATED_IN_VERTICAL = new Set(
    Array.from(
      'ー―‐－-−～〜~…‥＝=:：()（）[]［］{}｛｝「」『』【】〔〕〈〉《》',
    ),
  );

  // 「一」のように背の低い文字に他と同じ高さを割り当てると間が空くので、字形の高さで行の高さを配分する
  const rowWeight = (height) => Math.min(1, Math.max(0.5, height / 800));

  const placeColumns = (columns, area, getHeight) => {
    const cellWidth = area.width / columns.length;
    return columns.flatMap((chars, columnIndex) => {
      const cx =
        area.cx + area.width / 2 - cellWidth * columnIndex - cellWidth / 2;
      const weights = chars.map((char) =>
        rowWeight(getHeight(char, ROTATED_IN_VERTICAL.has(char))),
      );
      const total = weights.reduce((a, b) => a + b, 0);
      let top = area.cy - area.height / 2;
      return chars.map((char, i) => {
        const height = (area.height * weights[i]) / total;
        const placement = {
          char,
          cx,
          cy: top + height / 2,
          width: cellWidth * CELL_FILL,
          height: height * CELL_FILL,
          angle: 0,
          vertical: ROTATED_IN_VERTICAL.has(char),
        };
        top += height;
        return placement;
      });
    });
  };

  // 円に内接する長方形。文字の並びが縦長なほど長方形も縦長にする。字形の角は空いていることが
  // 多いので、内接よりわずかに大きくして円の余白を減らす。
  const areaInCircle = (columns, radius) => {
    const rows = Math.max(...columns.map((c) => c.length));
    const aspect = Math.max(0.7, Math.pow(rows / columns.length, 0.7));
    const unit = (2 * radius * 1.04) / Math.hypot(1, aspect);
    return { cx: CENTER, cy: CENTER, width: unit, height: unit * aspect };
  };

  const placeRing = (chars) => {
    const step = Math.min(MAX_RING_STEP, 360 / (chars.length + 0.6));
    const width = 2 * RING_RADIUS * Math.sin((step * Math.PI) / 360);
    return chars.map((char, i) => {
      const angle = (i - (chars.length - 1) / 2) * step;
      const rad = (angle * Math.PI) / 180;
      return {
        char,
        cx: CENTER + RING_RADIUS * Math.sin(rad),
        cy: CENTER - RING_RADIUS * Math.cos(rad),
        width: Math.min(width * 0.94, RING_HEIGHT * 1.25),
        height: RING_HEIGHT,
        angle,
        vertical: false,
      };
    });
  };

  // getHeight(char, vertical): 字形の高さ(1000分率)を返す関数
  const build = (params, getHeight) => {
    const circle = (r, strokeWidth) => ({ shape: 'circle', r, strokeWidth });
    if (params.type === 'kaku') {
      const columns = SealText.toColumns('kaku', params.text, {
        fill: params.fill,
      });
      return {
        frames: [{ shape: 'square', size: 940, radius: 16, strokeWidth: 40 }],
        placements: placeColumns(
          columns,
          { cx: CENTER, cy: CENTER, width: 850, height: 850 },
          getHeight,
        ),
      };
    }
    if (params.type === 'maru') {
      const inner = SealText.toColumns('inner', params.innerText);
      return {
        frames: [circle(OUTER_RADIUS, OUTER_STROKE), circle(INNER_RADIUS, 16)],
        placements: placeRing(SealText.toChars(params.text)).concat(
          inner.length
            ? placeColumns(inner, areaInCircle(inner, 262), getHeight)
            : [],
        ),
      };
    }
    const columns = SealText.toColumns('mitome', params.text);
    return {
      frames: [circle(OUTER_RADIUS, OUTER_STROKE)],
      placements: columns.length
        ? placeColumns(columns, areaInCircle(columns, 420), getHeight)
        : [],
    };
  };

  const SealLayout = { build };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SealLayout;
  } else {
    root.SealGenerator = root.SealGenerator || {};
    root.SealGenerator.SealLayout = SealLayout;
  }
})(typeof window !== 'undefined' ? window : globalThis);
