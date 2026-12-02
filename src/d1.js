export function d1Adapter(binding) {
  const statement = (sql, args = []) => binding.prepare(sql).bind(...args);
  const result = (r) => ({
    changes: r.meta.changes,
    lastId: r.meta.last_row_id,
  });
  return {
    first: (sql, args) => statement(sql, args).first(),
    all: async (sql, args) => (await statement(sql, args).all()).results,
    run: async (sql, args) => result(await statement(sql, args).run()),
    batch: async (statements) =>
      (
        await binding.batch(
          statements.map(([sql, args]) => statement(sql, args)),
        )
      ).map(result),
  };
}
