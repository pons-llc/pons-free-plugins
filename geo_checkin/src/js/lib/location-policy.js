(function (root) {
  'use strict';

  const isBlank = (v) => v === undefined || v === null || v === '';

  // 保存(submit)時に位置情報を書き込むかどうかを決める。
  // - 追加画面: 常に書き込む
  // - 編集画面: 「編集時は上書きしない」(keepOnEdit)がOFFなら常に上書き(v1と同じ)。
  //   ONの場合は登録済みの値を保持し、緯度・経度のどちらかが未登録(取得失敗で空のまま保存された
  //   レコード等)のときだけ書き込む。数値0は登録済みとして扱う(文字列'0'は空ではない)。
  const shouldWriteOnSubmit = ({ isEdit, keepOnEdit, latitude, longitude }) => {
    if (!isEdit || !keepOnEdit) {
      return true;
    }
    return isBlank(latitude) || isBlank(longitude);
  };

  const LocationPolicy = { shouldWriteOnSubmit };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = LocationPolicy;
  } else {
    root.GeoCheckin = root.GeoCheckin || {};
    root.GeoCheckin.LocationPolicy = LocationPolicy;
  }
})(typeof window !== 'undefined' ? window : globalThis);
