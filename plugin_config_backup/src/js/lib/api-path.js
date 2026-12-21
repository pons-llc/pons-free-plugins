(function (root) {
  'use strict';

  const GUEST_LABEL = 'ゲストスペース';

  // ゲストスペースのアプリはREST APIのURLが /k/guest/{ゲストスペースID}/v1/... になる
  // (kintone REST APIの共通仕様)。kintone.api.url(path, true)は「今開いているアプリ」の
  // ゲストスペースしか判定できないため、別アプリ用のパスはここで組み立てて kintone.api() に渡す
  // (kintone.api()の第1引数はURLだけでなくパスも受け付ける)。
  const buildApiPath = (path, guestSpaceId) => {
    if (!/^\/k\/v1\//.test(path)) {
      throw new Error(`/k/v1/ で始まるパスを指定してください: ${path}`);
    }
    const id =
      guestSpaceId === undefined || guestSpaceId === null
        ? ''
        : String(guestSpaceId);
    if (!id) {
      return path;
    }
    return path.replace(/^\/k\/v1\//, `/k/guest/${id}/v1/`);
  };

  const isPositiveInteger = (value) =>
    /^[1-9][0-9]*$/.test(String(value || '').trim());

  // レコードの入力値(アプリID・ゲストスペースかどうか・ゲストスペースID)から対象アプリを決める。
  const resolveTarget = ({ appId, guestLabel, guestSpaceId }) => {
    const app = String(appId || '').trim();
    if (!app) {
      return { ok: false, error: 'アプリIDを入力してください。' };
    }
    if (!isPositiveInteger(app)) {
      return { ok: false, error: `アプリIDが正しくありません: ${app}` };
    }
    if (guestLabel !== GUEST_LABEL) {
      return { ok: true, appId: app, guestSpaceId: '' };
    }
    const guest = String(guestSpaceId || '').trim();
    if (!guest) {
      return {
        ok: false,
        error:
          'ゲストスペースのアプリの場合は、ゲストスペースIDを入力してください。',
      };
    }
    if (!isPositiveInteger(guest)) {
      return {
        ok: false,
        error: `ゲストスペースIDが正しくありません: ${guest}`,
      };
    }
    return { ok: true, appId: app, guestSpaceId: guest };
  };

  // kintone.api()の失敗時に渡されるエラー(kintoneのエラーオブジェクト/Error/文字列)を表示用文言にする。
  // GAIA_OF02 は「検討中の新機能」(APIラボ)が無効な場合のエラー(検証環境で実際に確認)。
  const describeApiError = (err) => {
    if (!err) {
      return '不明なエラーが発生しました。';
    }
    if (typeof err === 'string') {
      return err;
    }
    if (err.code === 'GAIA_OF02') {
      return (
        'プラグイン設定情報のREST APIが無効です。kintoneシステム管理 → アップデートオプション → ' +
        '「検討中の新機能」で「アプリに追加されているプラグインの設定情報を取得または更新するREST API」を' +
        '有効にしてください。'
      );
    }
    return err.message || String(err);
  };

  const ApiPath = {
    GUEST_LABEL,
    buildApiPath,
    resolveTarget,
    describeApiError,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ApiPath;
  } else {
    root.PluginConfigBackup = root.PluginConfigBackup || {};
    root.PluginConfigBackup.ApiPath = ApiPath;
  }
})(typeof window !== 'undefined' ? window : globalThis);
