(function (root) {
  'use strict';

  // レコードのフィールドの値から、印影の「印影の文字」「中央の文字」を決める。
  // 1件ずつの作成と一括作成の両方で使う。
  const SealText =
    typeof module !== 'undefined' && module.exports
      ? require('./seal-text')
      : root.SealGenerator.SealText;

  // 値が文字列のフィールド / 値が[{code, name}]のフィールド / 値が{code, name}のフィールド
  const STRING_TYPES = ['SINGLE_LINE_TEXT', 'DROP_DOWN', 'RADIO_BUTTON'];
  const LIST_TYPES = ['USER_SELECT', 'ORGANIZATION_SELECT'];
  const PERSON_TYPES = ['CREATOR', 'MODIFIER'];
  const TEXT_FIELD_TYPES = [...STRING_TYPES, ...LIST_TYPES, ...PERSON_TYPES];

  // 複数のユーザー・組織が選ばれているときは先頭の1つを使う。閲覧権限がないフィールドは
  // recordに含まれず、未入力の値はundefined/null/''のいずれもありうるため、すべて空文字にそろえる。
  const readText = (field) => {
    if (!field || !field.value) {
      return '';
    }
    if (STRING_TYPES.includes(field.type)) {
      return String(field.value).trim();
    }
    const item = LIST_TYPES.includes(field.type) ? field.value[0] : field.value;
    return item && item.name ? String(item.name).trim() : '';
  };

  const readSource = (record, config) => ({
    text: readText(record[config.textFieldCode]),
    innerText: readText(record[config.innerFieldCode]),
  });

  // フィールドが空、または対応させていない項目は、paramsの値をそのまま使う
  const applySource = (params, source) => ({
    ...params,
    text: source.text
      ? SealText.initialText(params.type, source.text)
      : params.text,
    innerText: source.innerText || params.innerText,
  });

  // 見た目だけを変えるときのparams。種類が変わると名字だけ・会社名全体といった文字の作り方も変わるため、
  // 文字を手で直していなければ作り直す。
  const changeStyle = (before, after, source) => {
    const isUntouched =
      !!source.text &&
      before.text === SealText.initialText(before.type, source.text);
    return isUntouched
      ? { ...after, text: SealText.initialText(after.type, source.text) }
      : after;
  };

  const RecordParams = {
    TEXT_FIELD_TYPES,
    readText,
    readSource,
    applySource,
    changeStyle,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = RecordParams;
  } else {
    root.SealGenerator = root.SealGenerator || {};
    root.SealGenerator.RecordParams = RecordParams;
  }
})(typeof window !== 'undefined' ? window : globalThis);
