const AppList = require('../js/lib/app-list');

describe('stripDescription', () => {
  test('HTMLタグを除去し空白を詰める', () => {
    expect(
      AppList.stripDescription(
        '<div>出張旅費の<b>精算</b>を</div><div>申請します。</div>',
        300,
      ),
    ).toBe('出張旅費の精算を 申請します。');
  });

  test('script/styleの中身は捨てる', () => {
    expect(
      AppList.stripDescription(
        '<style>.a{color:red}</style>本文<script>alert(1)</script>',
        300,
      ),
    ).toBe('本文');
  });

  test('brや改行・連続空白は1つの空白にする', () => {
    expect(AppList.stripDescription('a<br>b\n\n  c\t d', 300)).toBe('a b c d');
  });

  test('文字実体参照・数値参照を復号する', () => {
    expect(
      AppList.stripDescription(
        'A&amp;B &lt;x&gt; &quot;q&quot; &#39;s&#39; &#x41;&#66;&nbsp;z',
        300,
      ),
    ).toBe('A&B <x> "q" \'s\' AB z');
  });

  test('最大文字数を超えたら切り詰めて…を付ける', () => {
    expect(AppList.stripDescription('あいうえおかきくけこ', 5)).toBe(
      'あいうえお…',
    );
    expect(AppList.stripDescription('あいうえお', 5)).toBe('あいうえお');
  });

  test('null/undefined/空文字は空文字', () => {
    expect(AppList.stripDescription(null, 300)).toBe('');
    expect(AppList.stripDescription(undefined, 300)).toBe('');
    expect(AppList.stripDescription('', 300)).toBe('');
  });
});

describe('parseIdList', () => {
  test('カンマ・読点・空白区切りの数字だけを重複なく取り出す', () => {
    expect(AppList.parseIdList('1, 2、3 4,,abc,2, 05x')).toEqual([
      '1',
      '2',
      '3',
      '4',
    ]);
  });

  test('空・未定義は空配列', () => {
    expect(AppList.parseIdList('')).toEqual([]);
    expect(AppList.parseIdList(undefined)).toEqual([]);
  });
});

describe('filterApps', () => {
  const apps = [
    { appId: '1', name: 'A', spaceId: null },
    { appId: '2', name: 'B', spaceId: '10' },
    { appId: '3', name: 'C', spaceId: '20' },
    { appId: '4', name: 'D', spaceId: '10' },
  ];

  test('自アプリと除外アプリを除く', () => {
    const result = AppList.filterApps(apps, {
      selfAppId: '1',
      excludeIds: ['3'],
      spaceIds: [],
    });
    expect(result.map((a) => a.appId)).toEqual(['2', '4']);
  });

  test('対象スペースが指定されていればそのスペースのアプリだけ残す', () => {
    const result = AppList.filterApps(apps, {
      selfAppId: 1,
      excludeIds: [],
      spaceIds: ['10'],
    });
    expect(result.map((a) => a.appId)).toEqual(['2', '4']);
  });

  test('appIdが数字でないものは除く', () => {
    const result = AppList.filterApps([{ appId: 'x' }, { appId: '5' }], {
      selfAppId: '1',
      excludeIds: [],
      spaceIds: [],
    });
    expect(result.map((a) => a.appId)).toEqual(['5']);
  });
});

describe('fetchAllApps', () => {
  const makeApps = (from, count) =>
    Array.from({ length: count }, (_, i) => ({ appId: String(from + i) }));

  test('100件未満が返るまでoffsetを進めて取得する', async () => {
    const calls = [];
    const fetchPage = async (offset, limit) => {
      calls.push([offset, limit]);
      if (offset === 0) return makeApps(1, 100);
      if (offset === 100) return makeApps(101, 100);
      return makeApps(201, 30);
    };
    const apps = await AppList.fetchAllApps(fetchPage);
    expect(apps).toHaveLength(230);
    expect(calls).toEqual([
      [0, 100],
      [100, 100],
      [200, 100],
    ]);
  });

  test('ちょうど100件の倍数なら空ページで止まる', async () => {
    const fetchPage = async (offset) => (offset === 0 ? makeApps(1, 100) : []);
    const apps = await AppList.fetchAllApps(fetchPage);
    expect(apps).toHaveLength(100);
  });

  test('ページ数の上限で打ち切る', async () => {
    let count = 0;
    const fetchPage = async (offset) => {
      count++;
      return makeApps(offset + 1, 100);
    };
    const apps = await AppList.fetchAllApps(fetchPage, { maxPages: 3 });
    expect(count).toBe(3);
    expect(apps).toHaveLength(300);
  });
});
