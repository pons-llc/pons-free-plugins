(function (root) {
  'use strict';

  // フィールドに保存された文字列を、印影として扱ってよいか確かめて読み出す。
  //
  // 保存先はただの文字列フィールドなので、REST APIやCSV読み込みで任意のSVGを入れられる。
  // 表示は<img>で行うためスクリプトは動かないが、「SVGで保存」したファイルを直接開くと動いてしまう。
  // そのため、このプラグインが書き出す要素・属性だけで構成された文字列以外は印影とみなさない。
  const isNode = typeof module !== 'undefined' && module.exports;
  const SealParams = isNode
    ? require('./seal-params')
    : root.SealGenerator.SealParams;

  const MAX_LENGTH = 200000;
  const ELEMENTS = new Set(
    (
      'svg g path circle rect text filter ' +
      'feTurbulence feDisplacementMap feColorMatrix feComposite'
    ).split(' '),
  );
  const ATTRIBUTES = new Set(
    (
      'xmlns width height viewBox data-inkan id x y rx r cx cy d in in2 result ' +
      'fill stroke stroke-width stroke-linejoin filter transform type seed scale ' +
      'values operator baseFrequency numOctaves xChannelSelector yChannelSelector ' +
      'color-interpolation-filters font-size font-family text-anchor dominant-baseline'
    ).split(' '),
  );
  const TAG = /^<(\/?)([a-zA-Z]+)((?: [a-zA-Z0-9-]+="[^"<>]*")*)(\/?)>$/;

  const isSafeTag = (tag) => {
    const match = TAG.exec(tag);
    if (!match || !ELEMENTS.has(match[2])) {
      return false;
    }
    return Array.from(match[3].matchAll(/ ([a-zA-Z0-9-]+)="([^"]*)"/g)).every(
      ([, name, value]) =>
        ATTRIBUTES.has(name) &&
        (name === 'data-inkan' ||
          !/url\s*\(/i.test(value) ||
          value === 'url(#ink)'),
    );
  };

  const isSeal = (value) => {
    if (
      typeof value !== 'string' ||
      value.length > MAX_LENGTH ||
      !/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" /.test(value) ||
      !value.endsWith('</svg>')
    ) {
      return false;
    }
    const tags = value.match(/<[^>]*>?/g);
    return tags.every(isSafeTag);
  };

  const unescapeXml = (value) =>
    value
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');

  // 作り直すときに前回の内容から始められるよう、印影に埋め込んだパラメーターを取り出す
  const readParams = (value) => {
    if (!isSeal(value)) {
      return null;
    }
    const match = /^<svg [^>]*data-inkan="([^"]*)"/.exec(value);
    if (!match) {
      return null;
    }
    try {
      return SealParams.normalize(JSON.parse(unescapeXml(match[1])));
    } catch {
      return null;
    }
  };

  const toDataUri = (svg) =>
    `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

  const toFileName = (params, extension) => {
    const text = params ? params.text.replace(/[\\/:*?"<>|\s.]/g, '') : '';
    return `印影${text ? `_${text}` : ''}.${extension}`;
  };

  const SealData = { isSeal, readParams, toDataUri, toFileName };

  if (isNode) {
    module.exports = SealData;
  } else {
    root.SealGenerator = root.SealGenerator || {};
    root.SealGenerator.SealData = SealData;
  }
})(typeof window !== 'undefined' ? window : globalThis);
