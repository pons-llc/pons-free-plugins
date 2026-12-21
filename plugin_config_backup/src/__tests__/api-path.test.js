const ApiPath = require('../js/lib/api-path.js');

describe('buildApiPath', () => {
  test('ゲストスペースIDが空なら通常のパス', () => {
    expect(ApiPath.buildApiPath('/k/v1/app/plugins.json', '')).toBe(
      '/k/v1/app/plugins.json',
    );
  });

  test('ゲストスペースIDがあれば /k/guest/{id}/v1/ に置き換える', () => {
    expect(
      ApiPath.buildApiPath('/k/v1/preview/app/plugin/config.json', '7'),
    ).toBe('/k/guest/7/v1/preview/app/plugin/config.json');
  });

  test('数値のIDも受け付ける', () => {
    expect(ApiPath.buildApiPath('/k/v1/app.json', 12)).toBe(
      '/k/guest/12/v1/app.json',
    );
  });

  test('/k/v1/ で始まらないパスは例外', () => {
    expect(() => ApiPath.buildApiPath('/v1/users.json', '')).toThrow();
  });
});

describe('resolveTarget', () => {
  const GUEST = 'ゲストスペース';
  const NORMAL = '通常スペース';

  test('通常スペースのアプリ', () => {
    expect(
      ApiPath.resolveTarget({
        appId: '123',
        guestLabel: NORMAL,
        guestSpaceId: '',
      }),
    ).toEqual({ ok: true, appId: '123', guestSpaceId: '' });
  });

  test('通常スペースならゲストスペースIDが入っていても無視する', () => {
    expect(
      ApiPath.resolveTarget({
        appId: '123',
        guestLabel: NORMAL,
        guestSpaceId: '5',
      }),
    ).toEqual({ ok: true, appId: '123', guestSpaceId: '' });
  });

  test('ゲストスペースのアプリ', () => {
    expect(
      ApiPath.resolveTarget({
        appId: '9',
        guestLabel: GUEST,
        guestSpaceId: '5',
      }),
    ).toEqual({ ok: true, appId: '9', guestSpaceId: '5' });
  });

  test('アプリID未入力はエラー', () => {
    const r = ApiPath.resolveTarget({
      appId: '',
      guestLabel: NORMAL,
      guestSpaceId: '',
    });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/アプリID/);
  });

  test.each(['0', '-1', '1.5', 'abc'])(
    '不正なアプリID(%s)はエラー',
    (appId) => {
      const r = ApiPath.resolveTarget({
        appId,
        guestLabel: NORMAL,
        guestSpaceId: '',
      });
      expect(r.ok).toBe(false);
    },
  );

  test('ゲストスペースなのにID未入力はエラー', () => {
    const r = ApiPath.resolveTarget({
      appId: '9',
      guestLabel: GUEST,
      guestSpaceId: '',
    });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/ゲストスペースID/);
  });

  test('ゲストスペースIDが不正ならエラー', () => {
    const r = ApiPath.resolveTarget({
      appId: '9',
      guestLabel: GUEST,
      guestSpaceId: 'x',
    });
    expect(r.ok).toBe(false);
  });
});

describe('describeApiError', () => {
  test('APIラボ無効(GAIA_OF02)なら有効化手順を案内する', () => {
    const msg = ApiPath.describeApiError({
      code: 'GAIA_OF02',
      message:
        'このAPIを使用するためのアップデートオプションの機能が無効です。',
    });
    expect(msg).toMatch(/検討中の新機能/);
  });

  test('通常のkintoneエラーはmessageを返す', () => {
    expect(
      ApiPath.describeApiError({ code: 'GAIA_AP01', message: '存在しません' }),
    ).toBe('存在しません');
  });

  test('Errorオブジェクトはmessageを返す', () => {
    expect(ApiPath.describeApiError(new Error('boom'))).toBe('boom');
  });

  test('文字列はそのまま返す', () => {
    expect(ApiPath.describeApiError('raw')).toBe('raw');
  });
});
