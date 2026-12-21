(function (root) {
  'use strict';

  // 印影1つを決めるパラメーター。設定画面の既定値・作成ダイアログ・保存済みの印影の3か所で同じ形を使う。
  // name: フィールドの選択肢として保存する値(変えると保存済みのレコードが読めなくなる) / label: 画面の表示
  const TYPES = [
    { id: 'mitome', name: '認印', label: '認印(丸・名字)' },
    { id: 'kaku', name: '角印', label: '角印(会社印)' },
    { id: 'maru', name: '丸印', label: '丸印(代表者印)' },
  ];
  const FONTS = [
    { id: 'brush', name: '古印体風', label: '古印体風(筆文字)' },
    { id: 'antique', name: '明朝', label: '明朝(アンチック)' },
  ];
  const WEIGHTS = [
    { id: 'normal', name: '標準', label: '標準' },
    { id: 'bold', name: '太い', label: '太い' },
    { id: 'heavy', name: 'とても太い', label: 'とても太い' },
  ];
  const WEATHERINGS = [
    { id: 'none', name: 'なし', label: 'なし(くっきり)' },
    { id: 'weak', name: '弱い', label: '弱い' },
    { id: 'medium', name: 'ふつう', label: 'ふつう' },
    { id: 'strong', name: '強い', label: '強い' },
  ];
  const MAX_TILT = 15;
  const MAX_TEXT_LENGTH = 40;

  const DEFAULTS = {
    type: 'mitome',
    text: '',
    innerText: '代表取締役印',
    fill: true,
    font: 'brush',
    weight: 'normal',
    color: '#c82c2c',
    tilt: 0,
    weathering: 'weak',
    seed: 1,
  };

  const pick = (list, value, fallback) =>
    list.some((item) => item.id === value) ? value : fallback;

  const toInteger = (value, min, max, fallback) => {
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };

  const toText = (value, fallback) =>
    typeof value === 'string'
      ? Array.from(value).slice(0, MAX_TEXT_LENGTH).join('')
      : fallback;

  // 保存済みの設定・印影は第三者が書き換えられる文字列なので、型と範囲を必ずここで整える。
  // 色はSVGの属性に入るため、#rrggbb以外は受け付けない。
  const normalize = (raw) => {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      type: pick(TYPES, src.type, DEFAULTS.type),
      text: toText(src.text, DEFAULTS.text),
      innerText: toText(src.innerText, DEFAULTS.innerText),
      fill: typeof src.fill === 'boolean' ? src.fill : DEFAULTS.fill,
      font: pick(FONTS, src.font, DEFAULTS.font),
      weight: pick(WEIGHTS, src.weight, DEFAULTS.weight),
      color: /^#[0-9a-f]{6}$/i.test(src.color) ? src.color : DEFAULTS.color,
      tilt: toInteger(src.tilt, -MAX_TILT, MAX_TILT, DEFAULTS.tilt),
      weathering: pick(WEATHERINGS, src.weathering, DEFAULTS.weathering),
      seed: toInteger(src.seed, 1, 9999, DEFAULTS.seed),
    };
  };

  const SealParams = {
    TYPES,
    FONTS,
    WEIGHTS,
    WEATHERINGS,
    MAX_TILT,
    MAX_TEXT_LENGTH,
    DEFAULTS,
    normalize,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SealParams;
  } else {
    root.SealGenerator = root.SealGenerator || {};
    root.SealGenerator.SealParams = SealParams;
  }
})(typeof window !== 'undefined' ? window : globalThis);
