(function (global, kintone) {
  'use strict';

  // モバイルでは保存済みの印影の表示だけを行う(作成はPC版の画面で行う)
  const NS = global.SealGenerator;
  const config = NS.ConfigStore.load(
    kintone.plugin.app.getConfig(kintone.$PLUGIN_ID),
  );
  if (!config.sealFieldCode) {
    return;
  }

  kintone.events.on(
    [
      'mobile.app.record.create.show',
      'mobile.app.record.edit.show',
      'mobile.app.record.detail.show',
    ],
    (event) => {
      const field = event.record[config.sealFieldCode];
      const spaceEl = kintone.mobile.app.getHeaderSpaceElement();
      if (!field || !spaceEl) {
        return event;
      }
      if (config.hideSealField) {
        kintone.mobile.app.record.setFieldShown(config.sealFieldCode, false);
      }
      const oldEl = spaceEl.querySelector('.sealg-header');
      if (oldEl) {
        oldEl.remove();
      }
      if (NS.SealData.isSeal(field.value)) {
        const containerEl = document.createElement('div');
        containerEl.className = 'sealg-header';
        const imageEl = document.createElement('img');
        imageEl.className = 'sealg-image';
        imageEl.alt = '印影';
        imageEl.width = config.displaySize;
        imageEl.height = config.displaySize;
        imageEl.src = NS.SealData.toDataUri(field.value);
        containerEl.appendChild(imageEl);
        spaceEl.appendChild(containerEl);
      }
      return event;
    },
  );
})(window, kintone);
