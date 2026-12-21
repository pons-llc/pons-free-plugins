'use strict';

const SealLayout = require('../js/lib/seal-layout');

const even = () => 800;
const at = (placements, char) => placements.find((p) => p.char === char);

describe('SealLayout.build', () => {
  test('角印は右の列から左へ、上から下へ並ぶ', () => {
    const { placements, frames } = SealLayout.build(
      { type: 'kaku', text: '山田商事', fill: true },
      even,
    );
    expect(frames).toEqual([expect.objectContaining({ shape: 'square' })]);
    expect(at(placements, '山').cx).toBeGreaterThan(at(placements, '商').cx);
    expect(at(placements, '田').cy).toBeGreaterThan(at(placements, '山').cy);
    expect(at(placements, '商').cy).toBeCloseTo(at(placements, '山').cy);
  });

  test.each(['林', '山田', '長谷川', '勅使河原'])(
    '認印: %s は縦1列で中央に揃い、円の中に収まる',
    (text) => {
      const { placements } = SealLayout.build({ type: 'mitome', text }, even);
      expect(placements).toHaveLength(Array.from(text).length);
      placements.forEach((p) => {
        expect(p.cx).toBeCloseTo(500);
        const corner = Math.hypot(
          p.width / 2,
          Math.abs(p.cy - 500) + p.height / 2,
        );
        expect(corner).toBeLessThan(453);
      });
    },
  );

  test('背の低い文字には狭い行を割り当てる', () => {
    const { placements } = SealLayout.build(
      { type: 'mitome', text: '三一' },
      (char) => (char === '一' ? 120 : 800),
    );
    expect(at(placements, '一').height).toBeLessThan(
      at(placements, '三').height,
    );
  });

  test('長音記号は縦書きの列では回転し、外周では回転しない', () => {
    const inColumn = SealLayout.build({ type: 'mitome', text: 'リー' }, even);
    expect(at(inColumn.placements, 'ー').vertical).toBe(true);
    const inRing = SealLayout.build(
      { type: 'maru', text: 'リー', innerText: '' },
      even,
    );
    expect(at(inRing.placements, 'ー').vertical).toBe(false);
  });

  test('丸印は会社名を外周に時計回りで置き、役職を内側の円に収める', () => {
    const { frames, placements } = SealLayout.build(
      { type: 'maru', text: '山田商事会', innerText: '代表取締役印' },
      even,
    );
    expect(frames).toHaveLength(2);
    const ring = placements.slice(0, 5);
    expect(ring.map((p) => p.angle)).toEqual(
      ring.map((p) => p.angle).sort((a, b) => a - b),
    );
    expect(ring[2].angle).toBe(0);
    placements.slice(5).forEach((p) => {
      expect(Math.hypot(p.cx - 500, p.cy - 500)).toBeLessThan(250);
    });
  });

  test('外周の文字は上限の30文字でも1周を超えず、隣と重ならない', () => {
    const { placements } = SealLayout.build(
      { type: 'maru', text: 'あ'.repeat(30), innerText: '' },
      even,
    );
    const step = placements[1].angle - placements[0].angle;
    expect(step * 30).toBeLessThan(360);
    expect(placements[0].width).toBeLessThan((372 * step * Math.PI) / 180);
  });
});
