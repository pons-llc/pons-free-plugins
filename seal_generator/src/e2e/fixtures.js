'use strict';

const kintoneAdmin = require('../../../scripts/kintone-admin');

const SEAL_FIELD = 'sealg_image';
const NAME_FIELD = 'sealg_name';
const POST_FIELD = 'sealg_post';

const ensureTargetAppFields = (env, appId) =>
  kintoneAdmin.ensureFormFields(env, appId, {
    [SEAL_FIELD]: {
      type: 'MULTI_LINE_TEXT',
      code: SEAL_FIELD,
      label: '印影データ(印鑑生成テスト用)',
    },
    [NAME_FIELD]: {
      type: 'SINGLE_LINE_TEXT',
      code: NAME_FIELD,
      label: '氏名(印鑑生成テスト用)',
    },
    [POST_FIELD]: {
      type: 'DROP_DOWN',
      code: POST_FIELD,
      label: '役職(印鑑生成テスト用)',
      options: {
        代表取締役印: { label: '代表取締役印', index: '0' },
        支店長印: { label: '支店長印', index: '1' },
      },
    },
  });

module.exports = { SEAL_FIELD, NAME_FIELD, POST_FIELD, ensureTargetAppFields };
