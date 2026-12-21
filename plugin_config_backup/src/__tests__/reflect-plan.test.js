const ReflectPlan = require('../js/lib/reflect-plan.js');

const backupPlugins = [
  { order: 1, id: 'a', name: 'A', enabled: true, config: { k: '1' } },
  { order: 2, id: 'b', name: 'B', enabled: false, config: {} },
  { order: 3, id: 'c', name: 'C', enabled: true, config: null, error: 'x' },
  { order: 4, id: 'd', name: 'D', enabled: true, config: { z: '9' } },
];

describe('buildReflectPlan', () => {
  test('現在の並び順を基準に並べ、未追加のプラグインは末尾に付ける', () => {
    const current = [
      { id: 'b', name: 'B(現在)', enabled: true },
      { id: 'x', name: 'X', enabled: true },
      { id: 'a', name: 'A', enabled: true },
      { id: 'c', name: 'C', enabled: true },
    ];
    const plan = ReflectPlan.buildReflectPlan(current, backupPlugins);
    expect(plan.map((r) => [r.id, r.status])).toEqual([
      ['b', ReflectPlan.STATUS.apply],
      ['x', ReflectPlan.STATUS.noBackup],
      ['a', ReflectPlan.STATUS.apply],
      ['c', ReflectPlan.STATUS.unavailable],
      ['d', ReflectPlan.STATUS.notAdded],
    ]);
  });

  test('現在の並び順(currentOrder)を1始まりで付け、未追加はnull', () => {
    const plan = ReflectPlan.buildReflectPlan(
      [{ id: 'a', name: 'A', enabled: true }],
      backupPlugins,
    );
    expect(plan[0].currentOrder).toBe(1);
    expect(plan.find((r) => r.id === 'd').currentOrder).toBeNull();
  });

  test('名前は現在の名前を優先し、未追加ならバックアップの名前', () => {
    const plan = ReflectPlan.buildReflectPlan(
      [{ id: 'b', name: 'B新', enabled: false }],
      backupPlugins,
    );
    expect(plan.find((r) => r.id === 'b').name).toBe('B新');
    expect(plan.find((r) => r.id === 'a').name).toBe('A');
  });

  test('ON/OFFが食い違う場合は enabledMismatch', () => {
    const plan = ReflectPlan.buildReflectPlan(
      [
        { id: 'a', name: 'A', enabled: false },
        { id: 'b', name: 'B', enabled: false },
      ],
      backupPlugins,
    );
    expect(plan.find((r) => r.id === 'a').enabledMismatch).toBe(true);
    expect(plan.find((r) => r.id === 'b').enabledMismatch).toBe(false);
  });

  test('既定の選択: apply はON、notAdded はOFF、他は選択不可', () => {
    const plan = ReflectPlan.buildReflectPlan(
      [
        { id: 'a', name: 'A', enabled: true },
        { id: 'x', name: 'X', enabled: true },
        { id: 'c', name: 'C', enabled: true },
      ],
      backupPlugins,
    );
    const byId = Object.fromEntries(plan.map((r) => [r.id, r]));
    expect(byId.a).toMatchObject({ selectable: true, defaultChecked: true });
    expect(byId.d).toMatchObject({ selectable: true, defaultChecked: false });
    expect(byId.x).toMatchObject({ selectable: false, defaultChecked: false });
    expect(byId.c).toMatchObject({ selectable: false, defaultChecked: false });
  });

  test('バックアップの configKeyCount を持つ', () => {
    const plan = ReflectPlan.buildReflectPlan(
      [{ id: 'a', name: 'A', enabled: true }],
      backupPlugins,
    );
    expect(plan[0].configKeyCount).toBe(1);
  });

  test('未追加かつ取得失敗のプラグインは unavailable', () => {
    const plan = ReflectPlan.buildReflectPlan([], backupPlugins);
    expect(plan.find((r) => r.id === 'c').status).toBe(
      ReflectPlan.STATUS.unavailable,
    );
  });
});

describe('buildExecution', () => {
  test('選択されたIDから追加対象と設定反映対象を作る', () => {
    const plan = ReflectPlan.buildReflectPlan(
      [{ id: 'a', name: 'A', enabled: true }],
      backupPlugins,
    );
    const exec = ReflectPlan.buildExecution(plan, backupPlugins, ['a', 'd']);
    expect(exec.addIds).toEqual(['d']);
    expect(exec.configUpdates).toEqual([
      { id: 'a', name: 'A', config: { k: '1' } },
      { id: 'd', name: 'D', config: { z: '9' } },
    ]);
  });

  test('選択不可の行はIDが含まれていても無視する', () => {
    const plan = ReflectPlan.buildReflectPlan(
      [
        { id: 'x', name: 'X', enabled: true },
        { id: 'c', name: 'C', enabled: true },
      ],
      backupPlugins,
    );
    const exec = ReflectPlan.buildExecution(plan, backupPlugins, ['x', 'c']);
    expect(exec.addIds).toEqual([]);
    expect(exec.configUpdates).toEqual([]);
  });
});

describe('estimateApiCalls', () => {
  test('追加1回(あれば)+設定反映件数+デプロイ1回+ポーリング最低1回', () => {
    expect(
      ReflectPlan.estimateApiCalls({ addIds: ['d'], configUpdates: [1, 2] }),
    ).toBe(5);
    expect(
      ReflectPlan.estimateApiCalls({ addIds: [], configUpdates: [1] }),
    ).toBe(3);
  });
});
