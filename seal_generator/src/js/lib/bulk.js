(function (root) {
  'use strict';

  // 一括作成の「どのレコードに何を作るか」の決定と、書き込みの進め方。
  // kintoneのAPI呼び出しは引数で受け取り、このファイル自体はkintoneに依存しない。
  const isNode = typeof module !== 'undefined' && module.exports;
  const SealText = isNode
    ? require('./seal-text')
    : root.SealGenerator.SealText;
  const StyleFields = isNode
    ? require('./style-fields')
    : root.SealGenerator.StyleFields;
  const RecordParams = isNode
    ? require('./record-params')
    : root.SealGenerator.RecordParams;

  // APIの上限は100件だが、印影は1件で数万文字になることがあるため控えめにする
  const BATCH_SIZE = 50;
  // 権限不足などで1件も書き込めない状態のまま、リクエストを送り続けないための打ち切り
  const MAX_CONSECUTIVE_FAILURES = 100;

  // 1レコード分の扱いを決める。戻り値のkindは target / existing / empty / invalid
  const classify = (
    record,
    { config, params, overwrite, ignoreStyleFields },
  ) => {
    const id = record.$id.value;
    const sealField = record[config.sealFieldCode];
    if (!overwrite && sealField && sealField.value) {
      return { kind: 'existing', id };
    }
    const source = RecordParams.readSource(record, config);
    // 初期値の文字で全レコード同じ印影を作ってしまわないよう、フィールドが空なら作らない
    if (!source.text) {
      return { kind: 'empty', id };
    }
    // 種類によって文字の初期値(名字だけ・全体)が変わるので、見た目を先に決める
    const styled =
      config.useStyleFields && !ignoreStyleFields
        ? StyleFields.apply(params, record)
        : params;
    const applied = RecordParams.applySource(styled, source);
    const errors = SealText.validate(applied);
    if (errors.length > 0) {
      return { kind: 'invalid', id, reason: errors.join('') };
    }
    return {
      kind: 'target',
      id,
      revision: record.$revision.value,
      // かすれの模様が全部同じだと不自然なので、レコードごとに変える
      params: { ...applied, seed: ((params.seed + Number(id)) % 9999) + 1 },
      // 実際に使った見た目をフィールドにも残す
      values: config.useStyleFields
        ? StyleFields.toValues(applied, record)
        : {},
    };
  };

  // deps: createCursor() / getCursor(id) / deleteCursor(id)
  // 印影の文字列は大きいので、ページごとに必要な情報だけを残して捨てる
  const collect = async (deps, options) => {
    const plan = { target: [], existing: [], empty: [], invalid: [] };
    const { id } = await deps.createCursor();
    try {
      for (;;) {
        const page = await deps.getCursor(id);
        page.records.forEach((record) => {
          const item = classify(record, options);
          plan[item.kind].push(item);
        });
        if (!page.next) {
          return plan;
        }
      }
    } catch (err) {
      // 最後まで読み終えたカーソルは自動で消えるが、途中で止めたものは残る(同時10個まで)
      await deps.deleteCursor(id).catch(() => {});
      throw err;
    }
  };

  const toMessage = (err) => (err && err.message) || '通信エラー';

  // deps: render(params) → SVG文字列 / putRecords([{id, revision, svg, values}])
  // 複数レコードの更新は1件でも失敗すると全体が取り消されるため、失敗したまとまりは1件ずつ送り直し、
  // 編集権限がない・他の人が先に更新した、といったレコードだけを飛ばす。
  const write = async (targets, deps) => {
    const result = { updated: 0, failed: [], unprocessed: 0 };
    let consecutive = 0;
    const abort = (from) => {
      result.unprocessed = targets.length - from;
      return result;
    };
    for (let start = 0; start < targets.length; start += BATCH_SIZE) {
      const batch = targets
        .slice(start, start + BATCH_SIZE)
        .map(({ id, revision, params, values }) => ({
          id,
          revision,
          values,
          svg: deps.render(params),
        }));
      try {
        await deps.putRecords(batch);
        result.updated += batch.length;
        consecutive = 0;
        continue;
      } catch (err) {
        // kintoneが返したエラーでなければ(通信断など)、続けても成功しない
        if (!err || !err.code) {
          result.failed.push({ id: batch[0].id, reason: toMessage(err) });
          return abort(start + 1);
        }
      }
      for (let i = 0; i < batch.length; i++) {
        try {
          await deps.putRecords([batch[i]]);
          result.updated += 1;
          consecutive = 0;
        } catch (err) {
          result.failed.push({ id: batch[i].id, reason: toMessage(err) });
          consecutive += 1;
          if (consecutive >= MAX_CONSECUTIVE_FAILURES) {
            return abort(start + i + 1);
          }
        }
      }
    }
    return result;
  };

  const MAX_DETAILS = 20;
  const summarize = (plan, result) => {
    const lines = [`印影を作成しました: ${result.updated}件`];
    const add = (count, text) => {
      if (count > 0) {
        lines.push(`${text}: ${count}件`);
      }
    };
    add(plan.existing.length, '作成済みのため飛ばしました');
    add(plan.empty.length, '印影の文字のフィールドが空のため飛ばしました');
    const problems = plan.invalid.concat(result.failed);
    add(problems.length, '作成できませんでした');
    problems.slice(0, MAX_DETAILS).forEach(({ id, reason }) => {
      lines.push(`・レコードID ${id}: ${reason}`);
    });
    if (problems.length > MAX_DETAILS) {
      lines.push(`・ほか${problems.length - MAX_DETAILS}件`);
    }
    add(result.unprocessed, 'エラーが続いたため中断し、処理していません');
    return lines.join('\n');
  };

  const Bulk = {
    BATCH_SIZE,
    MAX_CONSECUTIVE_FAILURES,
    classify,
    collect,
    write,
    summarize,
  };

  if (isNode) {
    module.exports = Bulk;
  } else {
    root.SealGenerator = root.SealGenerator || {};
    root.SealGenerator.Bulk = Bulk;
  }
})(typeof window !== 'undefined' ? window : globalThis);
