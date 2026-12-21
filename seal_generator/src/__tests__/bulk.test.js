'use strict';

const Bulk = require('../js/lib/bulk');
const SealParams = require('../js/lib/seal-params');

const config = {
  sealFieldCode: 'seal',
  textFieldCode: 'name',
  innerFieldCode: '',
};
const options = { config, params: SealParams.DEFAULTS, overwrite: false };
const record = (id, name, seal = '') => ({
  $id: { value: String(id) },
  $revision: { value: '3' },
  name: { type: 'SINGLE_LINE_TEXT', value: name },
  seal: { type: 'MULTI_LINE_TEXT', value: seal },
});

const apiError = Object.assign(new Error('権限がありません。'), {
  code: 'CB_NO02',
});

describe('Bulk.classify', () => {
  test('レコードの値で印影の内容を作り、模様はレコードごとに変える', () => {
    const a = Bulk.classify(record(1, '山田 太郎'), options);
    const b = Bulk.classify(record(2, '佐藤'), options);
    expect(a).toMatchObject({ kind: 'target', id: '1', revision: '3' });
    expect(a.params.text).toBe('山田');
    expect(b.params.text).toBe('佐藤');
    expect(a.params.seed).not.toBe(b.params.seed);
  });

  test('作成済みは飛ばし、上書きを選んだときだけ対象にする', () => {
    const done = record(1, '山田', '<svg/>');
    expect(Bulk.classify(done, options).kind).toBe('existing');
    expect(Bulk.classify(done, { ...options, overwrite: true }).kind).toBe(
      'target',
    );
  });

  test('文字が空なら、既定の文字があっても作らない', () => {
    const params = { ...SealParams.DEFAULTS, text: '既定' };
    expect(Bulk.classify(record(1, ''), { ...options, params }).kind).toBe(
      'empty',
    );
  });

  test('文字数が多すぎるレコードは理由を付けて外す', () => {
    const item = Bulk.classify(record(7, 'あいうえおかきくけこ'), options);
    expect(item).toMatchObject({ kind: 'invalid', id: '7' });
    expect(item.reason).toContain('8文字まで');
  });
});

describe('Bulk.classify(見た目のフィールドを使う場合)', () => {
  const styled = {
    ...options,
    config: { ...config, useStyleFields: true },
  };
  const target = {
    ...record(1, '山田 太郎'),
    印鑑_種類: { value: '角印' },
    印鑑_書体: { value: '' },
  };

  test('値があればそれを使い、空なら画面の設定を使う。使った内容はフィールドにも残す', () => {
    const item = Bulk.classify(target, styled);
    expect(item.params).toMatchObject({
      type: 'kaku',
      text: '山田太郎',
      font: 'brush',
    });
    expect(item.values).toEqual({ 印鑑_種類: '角印', 印鑑_書体: '古印体風' });
  });

  test('「すべてそろえる」ではフィールドの値を使わない', () => {
    const item = Bulk.classify(target, { ...styled, ignoreStyleFields: true });
    expect(item.params.type).toBe('mitome');
    expect(item.values.印鑑_種類).toBe('認印');
  });
});

describe('Bulk.collect', () => {
  test('空のページをはさんでも最後まで読む', async () => {
    const pages = [
      { records: [record(1, '山田')], next: true },
      { records: [], next: true },
      { records: [record(2, ''), record(3, '林', 'x')], next: false },
    ];
    const deleteCursor = jest.fn();
    const plan = await Bulk.collect(
      {
        createCursor: async () => ({ id: 'c' }),
        getCursor: async () => pages.shift(),
        deleteCursor,
      },
      options,
    );
    expect(plan.target.map((t) => t.id)).toEqual(['1']);
    expect(plan.empty).toHaveLength(1);
    expect(plan.existing).toHaveLength(1);
    expect(deleteCursor).not.toHaveBeenCalled();
  });

  test('途中で失敗したらカーソルを片付けて元のエラーを返す', async () => {
    const deleteCursor = jest.fn().mockRejectedValue(new Error('x'));
    await expect(
      Bulk.collect(
        {
          createCursor: async () => ({ id: 'c' }),
          getCursor: async () => {
            throw new Error('読み取り失敗');
          },
          deleteCursor,
        },
        options,
      ),
    ).rejects.toThrow('読み取り失敗');
    expect(deleteCursor).toHaveBeenCalledWith('c');
  });
});

describe('Bulk.write', () => {
  const targets = (n) =>
    Array.from({ length: n }, (_, i) => ({
      id: String(i + 1),
      revision: '1',
      params: {},
    }));
  const run = async (n, putRecords) => {
    const put = jest.fn(putRecords);
    const result = await Bulk.write(targets(n), {
      render: () => '<svg/>',
      putRecords: put,
    });
    return { result, put };
  };

  test('50件ずつ書き込む', async () => {
    const { result, put } = await run(120, async () => {});
    expect(put.mock.calls.map(([r]) => r.length)).toEqual([50, 50, 20]);
    expect(result).toEqual({ updated: 120, failed: [], unprocessed: 0 });
  });

  test('一部が失敗したまとまりは1件ずつ送り直し、失敗した分だけを報告する', async () => {
    const { result } = await run(60, async (records) => {
      if (records.some((r) => r.id === '3')) {
        throw apiError;
      }
    });
    expect(result).toEqual({
      updated: 59,
      failed: [{ id: '3', reason: '権限がありません。' }],
      unprocessed: 0,
    });
  });

  test('失敗が続くときは打ち切り、残りの件数を報告する', async () => {
    const { result } = await run(300, async () => {
      throw apiError;
    });
    expect(result.updated).toBe(0);
    expect(result.failed).toHaveLength(Bulk.MAX_CONSECUTIVE_FAILURES);
    expect(result.unprocessed).toBe(300 - Bulk.MAX_CONSECUTIVE_FAILURES);
  });

  test('通信エラーでは1件ずつ送り直さずに止める', async () => {
    const { result, put } = await run(60, async () => {
      throw new Error('Network Error');
    });
    expect(put).toHaveBeenCalledTimes(1);
    expect(result.failed.length + result.unprocessed).toBe(60);
  });
});

test('summarize: 起きたことだけを件数付きで並べる', () => {
  const plan = {
    target: [],
    existing: [{ id: '1' }],
    empty: [],
    invalid: [{ id: '9', reason: '長すぎます。' }],
  };
  expect(Bulk.summarize(plan, { updated: 2, failed: [], unprocessed: 0 })).toBe(
    [
      '印影を作成しました: 2件',
      '作成済みのため飛ばしました: 1件',
      '作成できませんでした: 1件',
      '・レコードID 9: 長すぎます。',
    ].join('\n'),
  );
});
