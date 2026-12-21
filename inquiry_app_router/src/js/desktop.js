(function (kintone) {
  'use strict';

  const NS = window.InquiryAppRouter;
  const { AppList, ConfigStore, DecisionRequest, DecisionResult, WriteBack } =
    NS;
  const PLUGIN_ID = kintone.$PLUGIN_ID;

  // 設定はレコード画面の表示中に変わらないため、読み込み時に1度だけ取得する。
  const config = ConfigStore.load(kintone.plugin.app.getConfig(PLUGIN_ID));

  const ROOT_CLASS = 'iar-root';
  const CACHE_KEY_PREFIX = 'inquiryAppRouter:apps:';

  // 利用者向けメッセージを持つ例外(DecisionResult.errorMessageの結果などをそのまま表示する)。
  class UserFacingError extends Error {}

  // ---------------------------------------------------------------------------
  // アプリ一覧の取得(GET /k/v1/apps.json。JavaScript APIに同等機能がないためkintone.api()を使う)
  // ---------------------------------------------------------------------------

  const cacheKey = () => `${CACHE_KEY_PREFIX}${kintone.app.getId()}`;

  const readCache = () => {
    if (config.cacheMinutes <= 0) {
      return null;
    }
    try {
      const cached = JSON.parse(
        window.sessionStorage.getItem(cacheKey()) || 'null',
      );
      if (
        cached &&
        Array.isArray(cached.apps) &&
        Date.now() - cached.savedAt < config.cacheMinutes * 60 * 1000
      ) {
        return cached.apps;
      }
    } catch {
      // 壊れたキャッシュ・ストレージ無効時は取得し直す
    }
    return null;
  };

  const writeCache = (apps) => {
    if (config.cacheMinutes <= 0) {
      return;
    }
    try {
      window.sessionStorage.setItem(
        cacheKey(),
        JSON.stringify({ savedAt: Date.now(), apps }),
      );
    } catch {
      // 容量超過などは無視(毎回取得になるだけ)
    }
  };

  // apps.jsonは実行ユーザーが閲覧/追加権限を持つ公開済みアプリだけを返す(kintone_doc MCPで確認済み)。
  // limitは最大100件なのでoffsetでページングする。
  const loadApps = async () => {
    const cached = readCache();
    if (cached) {
      return cached;
    }
    const url = kintone.api.url('/k/v1/apps.json', true);
    const apps = await AppList.fetchAllApps(async (offset, limit) => {
      const resp = await kintone.api(url, 'GET', { offset, limit });
      return resp.apps;
    });
    const slim = apps.map((app) => ({
      appId: app.appId,
      name: app.name,
      description: app.description,
      spaceId: app.spaceId,
    }));
    writeCache(slim);
    return slim;
  };

  // ---------------------------------------------------------------------------
  // Decisions APIの呼び出し(kintone.plugin.app.proxy()経由。APIキーはsetProxyConfig()で
  // 秘匿領域に保存したx-goog-api-keyヘッダーが、URL前方一致・同一メソッドのときだけ付与される)
  // ---------------------------------------------------------------------------

  // successCallback省略時は[body, status, headers]で解決し、通信自体の失敗時はレスポンスボディで
  // 棄却される(kintone_doc MCPで確認済み)。HTTPエラー(4xx/5xx)は解決側にstatusとして返る。
  // dataを文字列で渡すとsetProxyConfig()のdataは付加されない(本プラグインはdataを保存していない)。
  const callDecisions = async (body) => {
    let resp;
    try {
      resp = await kintone.plugin.app.proxy(
        PLUGIN_ID,
        DecisionRequest.DECISIONS_URL,
        'POST',
        { 'Content-Type': 'application/json' },
        JSON.stringify(body),
      );
    } catch (err) {
      console.error('[inquiry_app_router] proxy failed', err);
      throw new UserFacingError(
        'AIへの接続に失敗しました。時間をおいて再度お試しください。',
      );
    }
    const [respBody, status] = resp;
    if (status < 200 || status >= 300) {
      throw new UserFacingError(DecisionResult.errorMessage(status, respBody));
    }
    const data = DecisionResult.parseJson(respBody);
    if (!data) {
      throw new UserFacingError(
        'AIの応答を読み取れませんでした。時間をおいて再度お試しください。',
      );
    }
    if (data.usage) {
      // 実際の消費トークン数(概算値との比較・上限設定の見直し用)
      console.info(
        `[inquiry_app_router] usage.total_tokens=${data.usage.total_tokens}`,
      );
    }
    return data;
  };

  // ---------------------------------------------------------------------------
  // 画面URL
  // ---------------------------------------------------------------------------

  // kintone.buildPageUrl()はゲストスペース内アプリも正しいURLにする(kintone_doc MCPで確認済み。
  // 1分あたり50回を超えると棄却されるため、失敗時は通常スペースのURLにフォールバックする)。
  const buildAppUrl = async (appId) => {
    let url;
    try {
      url = await kintone.buildPageUrl('APP_INDEX', { appId: String(appId) });
    } catch {
      url = `/k/${appId}/`;
    }
    if (!WriteBack.isSafePageUrl(url)) {
      url = `/k/${appId}/`;
    }
    return url.startsWith('/') ? `${window.location.origin}${url}` : url;
  };

  // ---------------------------------------------------------------------------
  // 結果ダイアログ(本文はすべてcreateElement/textContentで組み立てる。createDialog()のbodyは
  // そのまま本文に組み込まれるため、アプリ名・説明などをinnerHTMLに入れない)
  // ---------------------------------------------------------------------------

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  };

  const writeBack = async (screen, candidate, candidates, url) => {
    const values = WriteBack.buildWriteBackValues(
      candidate,
      candidates,
      config,
      url,
    );
    if (!values) {
      throw new UserFacingError('選択したアプリのIDが不正です。');
    }
    if (screen === 'detail') {
      const current = kintone.app.record.get().record;
      const body = {
        app: kintone.app.getId(),
        id: kintone.app.record.getId(),
        record: WriteBack.toPutRecord(values),
      };
      if (current.$revision && current.$revision.value) {
        body.revision = current.$revision.value;
      }
      try {
        await kintone.api(
          kintone.api.url('/k/v1/record.json', true),
          'PUT',
          body,
        );
      } catch (err) {
        console.error('[inquiry_app_router] record update failed', err);
        if (err && err.code === 'GAIA_CO02') {
          throw new UserFacingError(
            '他のユーザーがこのレコードを更新しました。画面を再読み込みしてから選択し直してください。',
          );
        }
        throw new UserFacingError(
          `レコードを更新できませんでした。${(err && err.message) || ''}`.trim(),
        );
      }
      window.location.reload();
      return;
    }
    // 追加・編集画面: kintone.app.record.set()はkintone.events.on()のハンドラー内では使えないが、
    // onclickなどのイベントハンドラー内では使える(kintone_doc MCPで確認済み)。ここはclick起点。
    const current = kintone.app.record.get();
    const missing = WriteBack.applyToRecord(current.record, values);
    if (missing.length > 0) {
      console.warn('[inquiry_app_router] write-back fields not found', missing);
    }
    kintone.app.record.set(current);
  };

  const showResultDialog = async (screen, inquiry, candidates, urls) => {
    const body = el('div', 'iar-dialog');
    const inquiryText = Array.from(inquiry);
    body.appendChild(
      el(
        'p',
        'iar-dialog-inquiry',
        `問い合わせ: ${inquiryText.slice(0, 80).join('')}${inquiryText.length > 80 ? '…' : ''}`,
      ),
    );
    const statusEl = el('p', 'iar-dialog-status');
    statusEl.hidden = true;
    body.appendChild(statusEl);

    let dialog = null;

    if (candidates.length === 0) {
      body.appendChild(
        el(
          'p',
          'iar-dialog-empty',
          '関連するアプリが見つかりませんでした。問い合わせ内容を詳しく書き直すか、窓口担当へお問い合わせください。',
        ),
      );
    } else {
      const canSelect = !!config.resultIdField;
      const table = el('table', 'iar-result-table');
      const thead = el('thead');
      const headRow = el('tr');
      ['順位', 'アプリ', '関連度', '説明']
        .concat(canSelect ? [''] : [])
        .forEach((label) => {
          headRow.appendChild(el('th', null, label));
        });
      thead.appendChild(headRow);
      table.appendChild(thead);

      const tbody = el('tbody');
      const selectButtons = [];
      candidates.forEach((candidate, index) => {
        const row = el('tr');
        row.appendChild(el('td', 'iar-rank', String(index + 1)));

        const nameCell = el('td', 'iar-name');
        const link = el('a', null, candidate.name);
        link.href = urls[index];
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        nameCell.appendChild(link);
        row.appendChild(nameCell);

        row.appendChild(
          el(
            'td',
            'iar-score',
            DecisionResult.formatPercent(candidate.probability),
          ),
        );
        row.appendChild(
          el(
            'td',
            'iar-desc',
            AppList.stripDescription(candidate.description, 80),
          ),
        );

        if (canSelect) {
          const actionCell = el('td', 'iar-action');
          const button = el('button', 'iar-select-button', 'このアプリを選択');
          button.type = 'button';
          button.addEventListener('click', async () => {
            selectButtons.forEach((b) => {
              b.disabled = true;
            });
            statusEl.hidden = false;
            statusEl.className = 'iar-dialog-status';
            statusEl.textContent =
              screen === 'detail'
                ? 'レコードを更新しています…'
                : '反映しています…';
            try {
              await writeBack(screen, candidate, candidates, urls[index]);
              if (dialog) {
                dialog.close();
              }
            } catch (err) {
              statusEl.className = 'iar-dialog-status iar-dialog-status-error';
              statusEl.textContent =
                err instanceof UserFacingError
                  ? err.message
                  : '書き戻しに失敗しました。';
              selectButtons.forEach((b) => {
                b.disabled = false;
              });
            }
          });
          selectButtons.push(button);
          actionCell.appendChild(button);
          row.appendChild(actionCell);
        }
        tbody.appendChild(row);
      });
      table.appendChild(tbody);
      body.appendChild(table);
      body.appendChild(
        el(
          'p',
          'iar-dialog-note',
          '関連度はAI(Gemini Decision 1)による目安です。アプリ名のリンクから内容を確認してください。',
        ),
      );
    }

    dialog = await kintone.createDialog({
      title: '関連するアプリ',
      body,
      okButtonText: '閉じる',
      showCloseButton: true,
    });
    await dialog.show();
  };

  const showMessageDialog = async (message) => {
    const dialog = await kintone.createDialog({
      title: '関連するアプリ',
      body: el('p', 'iar-dialog-error', message),
      okButtonText: '閉じる',
      showCloseButton: true,
    });
    await dialog.show();
  };

  // ---------------------------------------------------------------------------
  // ボタン
  // ---------------------------------------------------------------------------

  const findRelatedApps = async (screen, button) => {
    const record = kintone.app.record.get().record;
    const field = record[config.inquiryField];
    const inquiry = String((field && field.value) || '').trim();
    if (!inquiry) {
      await showMessageDialog('問い合わせ内容を入力してから押してください。');
      return;
    }

    let candidates = [];
    let urls = [];
    let errorText = '';
    button.disabled = true;
    // showLoadingは「データが揃うまで」の区間だけを囲む。dialog.show()は閉じるまで解決しないため、
    // ダイアログ表示まで含めるとオーバーレイが消えずダイアログを閉じられなくなる(CLAUDE.mdの落とし穴)。
    kintone.showLoading('VISIBLE');
    try {
      const apps = AppList.filterApps(await loadApps(), {
        selfAppId: kintone.app.getId(),
        excludeIds: AppList.parseIdList(config.excludeAppIds),
        spaceIds: AppList.parseIdList(config.spaceIds),
      });
      if (apps.length > 0) {
        const requests = DecisionRequest.buildRequests(inquiry, apps, {
          descMaxLength: config.descMaxLength,
        });
        // 1分あたりのトークン上限(TPM)を超える量を送ると、1回目から429になる(無料枠50,000TPM)。
        // 送信前に概算し、超える場合はAPIを呼ばずに対処法を案内する。
        const estimated = DecisionRequest.estimateRequestsTokens(requests);
        console.info(
          `[inquiry_app_router] apps=${apps.length} requests=${requests.length} estimatedTokens=${estimated}`,
        );
        if (estimated > config.tokenBudget) {
          throw new UserFacingError(
            DecisionResult.tokenBudgetMessage(
              estimated,
              config.tokenBudget,
              apps.length,
            ),
          );
        }
        const responses = [];
        // レート制限(RPM/TPM)を考慮し、分割したリクエストは逐次送る
        for (const request of requests) {
          responses.push(await callDecisions(request));
        }
        candidates = DecisionResult.rankApps(apps, responses, {
          topN: config.topN,
          threshold: config.threshold,
        });
        urls = await Promise.all(candidates.map((c) => buildAppUrl(c.appId)));
      }
    } catch (err) {
      console.error('[inquiry_app_router]', err);
      errorText =
        err instanceof UserFacingError
          ? err.message
          : 'アプリ一覧の取得またはAIの判定に失敗しました。時間をおいて再度お試しください。';
    } finally {
      kintone.showLoading('HIDDEN');
      button.disabled = false;
    }

    if (errorText) {
      await showMessageDialog(errorText);
      return;
    }
    await showResultDialog(screen, inquiry, candidates, urls);
  };

  const renderSelectedApp = async (root, record) => {
    const idField = record[config.resultIdField];
    const appId = String((idField && idField.value) || '');
    if (!/^\d+$/.test(appId)) {
      return;
    }
    const nameField = config.resultNameField
      ? record[config.resultNameField]
      : null;
    const name = (nameField && nameField.value) || `アプリID ${appId}`;
    const wrap = el('span', 'iar-selected', '選択済み: ');
    const link = el('a', null, name);
    link.href = await buildAppUrl(appId);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    wrap.appendChild(link);
    root.appendChild(wrap);
  };

  const renderButton = (screen, record) => {
    // スペース未指定時はメニューの上側(追加・編集・詳細画面で利用可。kintone_doc MCPで確認済み)
    const container = config.buttonSpace
      ? kintone.app.record.getSpaceElement(config.buttonSpace)
      : kintone.app.record.getHeaderMenuSpaceElement();
    if (!container || container.querySelector(`.${ROOT_CLASS}`)) {
      return;
    }
    const root = el('div', ROOT_CLASS);
    const button = el('button', 'iar-button', config.buttonLabel);
    button.type = 'button';
    button.addEventListener('click', () => {
      findRelatedApps(screen, button);
    });
    root.appendChild(button);
    container.appendChild(root);

    if (screen === 'detail' && config.resultIdField) {
      renderSelectedApp(root, record);
    }
  };

  const SCREENS = {
    'app.record.create.show': 'create',
    'app.record.edit.show': 'edit',
    'app.record.detail.show': 'detail',
  };

  kintone.events.on(Object.keys(SCREENS), (event) => {
    if (config.inquiryField) {
      renderButton(SCREENS[event.type], event.record);
    }
    return event;
  });
})(kintone);
