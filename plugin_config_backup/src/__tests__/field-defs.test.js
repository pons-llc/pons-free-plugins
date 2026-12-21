const FieldDefs = require('../js/lib/field-defs.js');

describe('FIELD_DEFINITIONS', () => {
  test('アプリIDは必須・重複禁止のNUMBER', () => {
    const def = FieldDefs.FIELD_DEFINITIONS.find(
      (d) => d.code === FieldDefs.CODES.appId,
    );
    expect(def.type).toBe('NUMBER');
    expect(def.required).toBe(true);
    expect(def.unique).toBe(true);
  });

  test('ゲストスペースは通常スペースが既定のRADIO_BUTTON', () => {
    const def = FieldDefs.FIELD_DEFINITIONS.find(
      (d) => d.code === FieldDefs.CODES.guest,
    );
    expect(def.type).toBe('RADIO_BUTTON');
    expect(def.defaultValue).toBe(FieldDefs.GUEST_OPTIONS.normal);
    expect(Object.keys(def.options)).toEqual([
      FieldDefs.GUEST_OPTIONS.normal,
      FieldDefs.GUEST_OPTIONS.guest,
    ]);
  });

  test('フィールドコードはすべて pcbk_ で始まる(既存フィールドとの衝突回避)', () => {
    FieldDefs.FIELD_DEFINITIONS.forEach((d) => {
      expect(d.code).toMatch(/^pcbk_/);
    });
  });
});

describe('diffMissingFields', () => {
  test('既存が空なら全定義を返す', () => {
    expect(FieldDefs.diffMissingFields({})).toHaveLength(
      FieldDefs.FIELD_DEFINITIONS.length,
    );
  });

  test('null/undefinedでも全定義を返す', () => {
    expect(FieldDefs.diffMissingFields(undefined)).toHaveLength(
      FieldDefs.FIELD_DEFINITIONS.length,
    );
  });

  test('既存コードは除外する', () => {
    const missing = FieldDefs.diffMissingFields({
      pcbk_app_id: { type: 'NUMBER' },
      pcbk_plugins_json: { type: 'MULTI_LINE_TEXT' },
    });
    const codes = missing.map((d) => d.code);
    expect(codes).not.toContain('pcbk_app_id');
    expect(codes).not.toContain('pcbk_plugins_json');
    expect(codes).toContain('pcbk_saved_at');
  });

  test('全て揃っていれば空', () => {
    const props = {};
    FieldDefs.FIELD_DEFINITIONS.forEach((d) => {
      props[d.code] = { type: d.type };
    });
    expect(FieldDefs.diffMissingFields(props)).toEqual([]);
  });
});

describe('buildAddFieldsPayload', () => {
  test('フィールドコードをキーにしたオブジェクトにする', () => {
    const payload = FieldDefs.buildAddFieldsPayload([
      { code: 'a', type: 'NUMBER' },
      { code: 'b', type: 'DATETIME' },
    ]);
    expect(payload).toEqual({
      a: { code: 'a', type: 'NUMBER' },
      b: { code: 'b', type: 'DATETIME' },
    });
  });
});

describe('hasSpacer / appendSpacerRow', () => {
  const spacerRow = {
    type: 'ROW',
    fields: [{ type: 'SPACER', elementId: 'pcbk_view' }],
  };

  test('通常の行にあれば true', () => {
    expect(FieldDefs.hasSpacer([spacerRow], 'pcbk_view')).toBe(true);
  });

  test('グループ内にあれば true', () => {
    const layout = [{ type: 'GROUP', code: 'g', layout: [spacerRow] }];
    expect(FieldDefs.hasSpacer(layout, 'pcbk_view')).toBe(true);
  });

  test('別のelementIdしか無ければ false', () => {
    const layout = [
      { type: 'ROW', fields: [{ type: 'SPACER', elementId: 'other' }] },
    ];
    expect(FieldDefs.hasSpacer(layout, 'pcbk_view')).toBe(false);
  });

  test('SUBTABLE行(fieldsにSPACERを持たない)も安全に走査する', () => {
    const layout = [
      { type: 'SUBTABLE', code: 't', fields: [{ type: 'NUMBER', code: 'n' }] },
    ];
    expect(FieldDefs.hasSpacer(layout, 'pcbk_view')).toBe(false);
  });

  test('無ければ末尾に1行追加し、元の配列は変更しない', () => {
    const layout = [{ type: 'ROW', fields: [] }];
    const next = FieldDefs.appendSpacerRow(layout, 'pcbk_view');
    expect(next).toHaveLength(2);
    expect(layout).toHaveLength(1);
    expect(FieldDefs.hasSpacer(next, 'pcbk_view')).toBe(true);
  });

  test('既にあれば同じ配列を返す(冪等)', () => {
    const layout = [spacerRow];
    expect(FieldDefs.appendSpacerRow(layout, 'pcbk_view')).toBe(layout);
  });
});
