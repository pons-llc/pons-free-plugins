(function (root) {
  'use strict';

  // バックアップアプリ(このプラグインを追加したアプリ)に作成するフィールドとスペースの定義。
  // フィールドコードは既存フィールドと衝突しにくいよう pcbk_ 接頭辞で統一する
  // (plugin_catalog_builderで汎用的なコード「テーブル」が既存フィールドと衝突した教訓)。
  const CODES = {
    appId: 'pcbk_app_id',
    appName: 'pcbk_app_name',
    guest: 'pcbk_guest',
    guestSpaceId: 'pcbk_guest_space_id',
    pluginsJson: 'pcbk_plugins_json',
    savedAt: 'pcbk_saved_at',
  };

  const SPACER_ELEMENT_ID = 'pcbk_view';

  const GUEST_OPTIONS = {
    normal: '通常スペース',
    guest: 'ゲストスペース',
  };

  const FIELD_DEFINITIONS = [
    {
      code: CODES.appId,
      type: 'NUMBER',
      label: 'アプリID',
      noLabel: false,
      required: true,
      unique: true,
      minValue: '1',
      maxValue: '',
      digit: false,
      displayScale: '',
      defaultValue: '',
    },
    {
      code: CODES.appName,
      type: 'SINGLE_LINE_TEXT',
      label: 'アプリ名',
      noLabel: false,
      required: false,
      unique: false,
      minLength: '',
      maxLength: '',
      defaultValue: '',
    },
    {
      code: CODES.guest,
      type: 'RADIO_BUTTON',
      label: 'ゲストスペース',
      noLabel: false,
      required: true,
      align: 'HORIZONTAL',
      defaultValue: GUEST_OPTIONS.normal,
      options: {
        [GUEST_OPTIONS.normal]: { label: GUEST_OPTIONS.normal, index: '0' },
        [GUEST_OPTIONS.guest]: { label: GUEST_OPTIONS.guest, index: '1' },
      },
    },
    {
      code: CODES.guestSpaceId,
      type: 'NUMBER',
      label: 'ゲストスペースID(ゲストスペースのアプリのみ)',
      noLabel: false,
      required: false,
      unique: false,
      minValue: '1',
      maxValue: '',
      digit: false,
      displayScale: '',
      defaultValue: '',
    },
    {
      code: CODES.pluginsJson,
      type: 'MULTI_LINE_TEXT',
      label: 'プラグイン設定情報(JSON)',
      noLabel: false,
      required: false,
      defaultValue: '',
    },
    {
      code: CODES.savedAt,
      type: 'DATETIME',
      label: '設定取得日時',
      noLabel: false,
      required: false,
      unique: false,
      defaultValue: '',
      defaultNowValue: false,
    },
  ];

  // 既存フィールド一覧(GET .../form/fields.jsonのproperties)に無い定義だけを抽出する(冪等性)。
  const diffMissingFields = (existingProperties) => {
    const existingCodes = new Set(Object.keys(existingProperties || {}));
    return FIELD_DEFINITIONS.filter((def) => !existingCodes.has(def.code));
  };

  const buildAddFieldsPayload = (definitions) => {
    const properties = {};
    definitions.forEach((def) => {
      properties[def.code] = def;
    });
    return properties;
  };

  // レイアウト(GET .../form/layout.jsonのlayout)にelementIdのスペースがあるか。GROUP内も走査する。
  const hasSpacer = (layout, elementId) =>
    (layout || []).some((row) => {
      if (row.type === 'GROUP') {
        return hasSpacer(row.layout, elementId);
      }
      return (row.fields || []).some(
        (f) => f.type === 'SPACER' && f.elementId === elementId,
      );
    });

  // スペースはフィールド追加APIでは作れないため、レイアウトの末尾に1行追加する。
  const appendSpacerRow = (layout, elementId) => {
    const rows = layout || [];
    if (hasSpacer(rows, elementId)) {
      return rows;
    }
    return rows.concat([
      {
        type: 'ROW',
        fields: [
          {
            type: 'SPACER',
            elementId,
            size: { width: '800', height: '60' },
          },
        ],
      },
    ]);
  };

  const FieldDefs = {
    CODES,
    SPACER_ELEMENT_ID,
    GUEST_OPTIONS,
    FIELD_DEFINITIONS,
    diffMissingFields,
    buildAddFieldsPayload,
    hasSpacer,
    appendSpacerRow,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = FieldDefs;
  } else {
    root.PluginConfigBackup = root.PluginConfigBackup || {};
    root.PluginConfigBackup.FieldDefs = FieldDefs;
  }
})(typeof window !== 'undefined' ? window : globalThis);
