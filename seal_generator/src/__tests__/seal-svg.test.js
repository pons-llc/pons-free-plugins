'use strict';

const SealSvg = require('../js/lib/seal-svg');
const SealData = require('../js/lib/seal-data');
const SealParams = require('../js/lib/seal-params');
const { store } = require('./helpers');

const render = (params) => SealSvg.render(params, store);
const pathNumbers = (svg) => {
  let x = 0;
  let y = 0;
  const points = [];
  / d="([^"]*)"/
    .exec(svg)[1]
    .split('z')
    .filter(Boolean)
    .forEach((part) => {
      const [head, tail] = part.slice(1).split('l');
      [x, y] = head.split(' ').map(Number);
      points.push([x, y]);
      const deltas = tail.split(' ').map(Number);
      for (let i = 0; i < deltas.length; i += 2) {
        x += deltas[i];
        y += deltas[i + 1];
        points.push([x, y]);
      }
    });
  return points;
};

describe('SealSvg.render', () => {
  test.each([
    ['mitome', '一'],
    ['mitome', '長谷川'],
    ['mitome', 'スミスー'],
    ['maru', '株式会社山田商事'],
  ])('%s「%s」の文字は外枠の円からはみ出さない', (type, text) => {
    const { svg, missing } = render({ type, text });
    expect(missing).toEqual([]);
    pathNumbers(svg).forEach(([x, y]) => {
      expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
      expect(Math.hypot(x - 500, y - 500)).toBeLessThan(460);
    });
  });

  test('角印の文字は枠の内側に収まる', () => {
    pathNumbers(render({ type: 'kaku', text: '株式会社山田商事' }).svg).forEach(
      ([x, y]) => {
        expect(Math.min(x, y)).toBeGreaterThan(50);
        expect(Math.max(x, y)).toBeLessThan(950);
      },
    );
  });

  test('かすれ「なし」ではフィルターを付けない', () => {
    expect(render({ text: '山田', weathering: 'none' }).svg).not.toContain(
      'filter',
    );
    expect(render({ text: '山田', weathering: 'strong' }).svg).toContain(
      'filter="url(#ink)"',
    );
  });

  test('傾きを付けた角印は、枠の角がはみ出さないように縮める', () => {
    const { svg } = render({ type: 'kaku', text: '山田', tilt: -10 });
    expect(svg).toContain('rotate(-10)');
    expect(Number(/ scale\(([\d.]+)\)/.exec(svg)[1])).toBeLessThan(1);
  });

  test('収録外の文字はtext要素で補い、missingで知らせる', () => {
    const { svg, missing } = render({ text: '𠮷田𠮷' });
    expect(missing).toEqual(['𠮷']);
    expect(svg).toContain('𠮷</text>');
    expect(SealData.isSeal(svg)).toBe(true);
  });

  test('不正な色や特殊文字を渡しても、余計な要素・属性は入らない', () => {
    const { svg } = render({
      text: '"><script>',
      color: '#fff" onload="alert(1)',
      type: 'kaku',
    });
    expect(svg).not.toContain('<script');
    expect(svg).toContain(`fill="${SealParams.DEFAULTS.color}"`);
    expect(SealData.isSeal(svg)).toBe(true);
  });

  test('上限いっぱいの文字数でも、フィールドに保存できる大きさに収まる', () => {
    const { svg } = render({
      type: 'maru',
      text: '驚'.repeat(30),
      innerText: '鬱'.repeat(12),
    });
    expect(svg.length).toBeLessThan(60000);
  });
});

describe('SealData', () => {
  const params = SealParams.normalize({
    type: 'maru',
    text: '山田&<"商事">',
    innerText: '社長',
    tilt: 5,
    seed: 77,
    weathering: 'medium',
  });
  const { svg } = render(params);

  test('印影から作成時の内容を取り出せる', () => {
    expect(SealData.isSeal(svg)).toBe(true);
    expect(SealData.readParams(svg)).toEqual(params);
  });

  test.each([
    ['空', ''],
    ['undefined', undefined],
    ['ただの文字列', '山田'],
    ['script要素', svg.replace('<g ', '<script>alert(1)</script><g ')],
    ['イベント属性', svg.replace('<g ', '<g onload="alert(1)" ')],
    ['style属性', svg.replace('<g ', '<g style="x" ')],
    [
      'image要素',
      svg.replace('<g ', '<image href="https://example.com/"/><g '),
    ],
    ['外部URL参照', svg.replace('url(#ink)', 'url(https://example.com/#a)')],
    ['属性のシングルクォート', svg.replace('<g ', "<g id='a' ")],
    ['DOCTYPE', svg.replace('<g ', '<!DOCTYPE x><g ')],
    ['閉じていないタグ', svg.replace('</g></svg>', '<g </svg>')],
    ['後ろに余計な文字列', `${svg}<script>`],
    ['長すぎる', svg.replace('</g>', `${' '.repeat(200000)}</g>`)],
  ])('%s は印影とみなさない', (_name, value) => {
    expect(SealData.isSeal(value)).toBe(false);
    expect(SealData.readParams(value)).toBeNull();
  });

  test('埋め込まれた内容が壊れていれば、作成時の内容はnull', () => {
    expect(
      SealData.readParams(
        svg.replace(/data-inkan="[^"]*"/, 'data-inkan="{broken"'),
      ),
    ).toBeNull();
  });

  test('ファイル名に使えない文字を除く', () => {
    expect(SealData.toFileName({ text: '山田/ 商:事' }, 'png')).toBe(
      '印影_山田商事.png',
    );
    expect(SealData.toFileName(null, 'svg')).toBe('印影.svg');
  });
});
