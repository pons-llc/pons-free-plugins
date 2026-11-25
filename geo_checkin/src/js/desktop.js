(function (global, kintone) {
  'use strict';

  const NS = global.GeoCheckin;
  const PLUGIN_ID = kintone.$PLUGIN_ID;

  const config = NS.ConfigStore.load(kintone.plugin.app.getConfig(PLUGIN_ID));

  const GEOLOCATION_OPTIONS = {
    enableHighAccuracy: true,
    timeout: 15000,
    // 常にその場で取得する(キャッシュされた古い位置情報を使わない)。「保存の瞬間の証跡」という
    // プラグインの目的上、位置情報は毎回フレッシュに取得する。
    maximumAge: 0,
  };

  const getCurrentPosition = () =>
    new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('このブラウザは位置情報の取得に対応していません。'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        resolve,
        reject,
        GEOLOCATION_OPTIONS,
      );
    });

  // POSITION_UNAVAILABLE(macOSのkCLErrorLocationUnknown等、位置情報プロバイダー側の一時的な
  // 解決失敗を含む)・TIMEOUTは、少し待って再試行すると成功することが多いため自動リトライする
  // (js/lib/geo-retry.js参照)。PERMISSION_DENIEDや非対応ブラウザは再試行しても無駄なので
  // 1回で諦める。
  const RETRY_OPTIONS = {
    maxAttempts: 3,
    delayMs: 1000,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  };
  const getCurrentPositionWithRetry = () =>
    NS.GeoRetry.withGeoRetry(getCurrentPosition, RETRY_OPTIONS);

  const isConfigured = () =>
    !!(config.latitudeFieldCode && config.longitudeFieldCode);

  // 緯度・経度フィールドは追加・編集・詳細のすべての画面で常に非表示にする(idea.md「常にvisible=false」
  // の仕様)。値そのものはレコードに保存され続けるため、一覧の列やCSVエクスポート・REST APIからは
  // 参照できる。フォーム上で直接見せない/触らせないことを目的とした表示制御であり、
  // アクセス権による制御ではない(UIレベルの制限、idea.md・security-checklist.md参照)。
  const hideFields = () => {
    if (!isConfigured()) {
      return;
    }
    kintone.app.record.setFieldShown(config.latitudeFieldCode, false);
    kintone.app.record.setFieldShown(config.longitudeFieldCode, false);
  };

  // 編集画面・レコード一覧のインライン編集では、非表示に加えてdisabledにもする(二重の防御。
  // 「UIだけの制限」であることはidea.mdに明記し、変更履歴〈リビジョン〉のON運用を案内している)。
  const disableFields = (record) => {
    if (!isConfigured()) {
      return;
    }
    const latField = record[config.latitudeFieldCode];
    const lngField = record[config.longitudeFieldCode];
    if (latField) {
      latField.disabled = true;
    }
    if (lngField) {
      lngField.disabled = true;
    }
  };

  const clearChildren = (el) => {
    while (el.firstChild) {
      el.removeChild(el.firstChild);
    }
  };

  // ヘッダーメニュースペースには「上書きボタン」と「地図」の2つを並べるため、プラグイン専用の
  // コンテナを1つ作り、その中だけを描き直す(.show系イベントが再度発火しても二重に描画しない)。
  const getHeaderContainer = () => {
    const spaceEl = kintone.app.record.getHeaderMenuSpaceElement();
    if (!spaceEl) {
      return null;
    }
    let containerEl = spaceEl.querySelector('.geoc-header');
    if (!containerEl) {
      containerEl = document.createElement('div');
      containerEl.className = 'geoc-header';
      spaceEl.appendChild(containerEl);
    }
    clearChildren(containerEl);
    return containerEl;
  };

  const renderMapMessage = (parentEl, text) => {
    const messageEl = document.createElement('p');
    messageEl.className = 'geoc-map-message';
    messageEl.textContent = text;
    parentEl.appendChild(messageEl);
  };

  // ヘッダーメニュースペース(kintone.app.record.getHeaderMenuSpaceElement())にGoogleマップを
  // iframeで埋め込む。APIキー不要の公開埋め込み形式のみを使い、緯度・経度は数値として検証した
  // 値のみをURLに組み込む(js/lib/map-embed-url.js、外部通信はiframe表示のみでfetch/XHRは行わない)。
  const renderMap = (parentEl, record) => {
    if (!config.showMap || !isConfigured()) {
      return;
    }
    const latField = record[config.latitudeFieldCode];
    const lngField = record[config.longitudeFieldCode];
    const embedUrl = NS.MapEmbedUrl.buildUrl(
      latField ? latField.value : undefined,
      lngField ? lngField.value : undefined,
    );

    if (!embedUrl) {
      renderMapMessage(
        parentEl,
        '位置情報が未登録のため、地図を表示できません(保存すると位置情報が登録されます)。',
      );
      return;
    }

    const iframeEl = document.createElement('iframe');
    iframeEl.className = 'geoc-map-iframe';
    iframeEl.src = embedUrl;
    iframeEl.width = '100%';
    iframeEl.height = '300';
    iframeEl.style.border = 'none';
    iframeEl.setAttribute('frameborder', '0');
    iframeEl.loading = 'lazy';
    iframeEl.title = '位置情報の地図表示';
    parentEl.appendChild(iframeEl);
  };

  const writePosition = (record, position) => {
    const latField = record[config.latitudeFieldCode];
    const lngField = record[config.longitudeFieldCode];
    if (latField) {
      latField.value = String(position.coords.latitude);
    }
    if (lngField) {
      lngField.value = String(position.coords.longitude);
    }
  };

  // 上書きボタン(v2): その場で位置情報を取得し、REST API(kintone.api()、ボタンを押した利用者の
  // セッション=利用者自身のレコード編集権限)で緯度・経度だけを更新して画面を再読み込みする。
  // 取得・更新のどちらに失敗しても、登録済みの位置情報はそのまま残る。
  const overwriteLocation = async (buttonEl) => {
    if (
      !window.confirm(
        '現在地を取得して、このレコードの位置情報を上書きしますか?',
      )
    ) {
      return;
    }
    const originalText = buttonEl.textContent;
    buttonEl.disabled = true;
    buttonEl.textContent = '位置情報を取得しています...';
    try {
      let position;
      try {
        position = await getCurrentPositionWithRetry();
      } catch (err) {
        alert(
          NS.GeoErrorMessage.buildMessage(err, {
            suffix: '位置情報は更新されませんでした。',
          }),
        );
        return;
      }
      const recordBody = {};
      recordBody[config.latitudeFieldCode] = {
        value: String(position.coords.latitude),
      };
      recordBody[config.longitudeFieldCode] = {
        value: String(position.coords.longitude),
      };
      try {
        await kintone.api(kintone.api.url('/k/v1/record.json', true), 'PUT', {
          app: kintone.app.getId(),
          id: kintone.app.record.getId(),
          record: recordBody,
        });
      } catch (err) {
        const detail = err && err.message ? `(${err.message})` : '';
        alert(
          `位置情報の更新に失敗しました${detail}。位置情報は更新されませんでした。`,
        );
        return;
      }
      window.location.reload();
    } finally {
      // 同じボタン要素への代入のみで、await前の状態から計算した値ではないためeslintの誤検知。
      // eslint-disable-next-line require-atomic-updates
      buttonEl.disabled = false;
      // eslint-disable-next-line require-atomic-updates
      buttonEl.textContent = originalText;
    }
  };

  const renderOverwriteButton = (parentEl, record) => {
    if (
      !isConfigured() ||
      !NS.ButtonCondition.shouldShowButton(config, record)
    ) {
      return;
    }
    const buttonEl = document.createElement('button');
    buttonEl.type = 'button';
    buttonEl.className = 'kintoneplugin-button-normal geoc-overwrite-button';
    buttonEl.textContent = '現在地で位置情報を上書き';
    buttonEl.addEventListener('click', () => {
      overwriteLocation(buttonEl);
    });
    parentEl.appendChild(buttonEl);
  };

  kintone.events.on(
    [
      'app.record.create.show',
      'app.record.edit.show',
      'app.record.detail.show',
    ],
    (event) => {
      hideFields();
      if (event.type === 'app.record.edit.show') {
        disableFields(event.record);
      }
      const containerEl = getHeaderContainer();
      if (containerEl) {
        if (event.type === 'app.record.detail.show') {
          renderOverwriteButton(containerEl, event.record);
        }
        renderMap(containerEl, event.record);
      }
      return event;
    },
  );

  // 保存の直前に位置情報を取得し、緯度・経度フィールドへ書き込む。追加画面では常に、編集画面では
  // 「編集時は上書きしない」がOFFの場合(または位置情報が未登録の場合)に「保存の瞬間」の位置情報で
  // 書き込む(js/lib/location-policy.js・idea.md参照)。取得に失敗してもevent.errorは設定せず、
  // レコード登録・更新は継続する。alert()は同期的にブロックするため、保存処理が先に進む前に
  // 必ず利用者に通知できる。
  kintone.events.on(
    ['app.record.create.submit', 'app.record.edit.submit'],
    async (event) => {
      if (!isConfigured()) {
        return event;
      }
      const isEdit = event.type === 'app.record.edit.submit';
      const latField = event.record[config.latitudeFieldCode];
      const lngField = event.record[config.longitudeFieldCode];
      const shouldWrite = NS.LocationPolicy.shouldWriteOnSubmit({
        isEdit,
        keepOnEdit: config.keepOnEdit,
        latitude: latField ? latField.value : undefined,
        longitude: lngField ? lngField.value : undefined,
      });
      if (!shouldWrite) {
        return event;
      }
      try {
        const position = await getCurrentPositionWithRetry();
        writePosition(event.record, position);
      } catch (err) {
        alert(
          NS.GeoErrorMessage.buildMessage(
            err,
            isEdit
              ? {
                  suffix:
                    '位置情報は更新されません(登録済みの値はそのまま残ります)。',
                }
              : undefined,
          ),
        );
      }
      return event;
    },
  );

  // レコード一覧画面のインライン編集では、緯度・経度フィールドの直接編集を禁止する
  // (setFieldShown()はインライン編集では利用できないため、disabledのみで制御する)。
  kintone.events.on('app.record.index.edit.show', (event) => {
    disableFields(event.record);
    return event;
  });
})(window, kintone);
