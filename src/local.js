import { DatabaseSync } from "node:sqlite";
import { readFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { createPasswordApp } from "./password-auth.js";
export { hashPassword } from "./password-auth.js";
export async function createLocalApp({ database, origin, assets }) {
  if (!["localhost", "127.0.0.1"].includes(new URL(origin).hostname))
    throw new Error("Local mode only accepts loopback origins");
  await mkdir(dirname(database), { recursive: true });
  const sqlite = new DatabaseSync(database);
  sqlite.exec(
    "PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;",
  );
  try {
    for (const file of [
      "0001_initial.sql",
      "0002_ticket_files.sql",
      "0003_ticket_edit_audit.sql",
    ]) {
      sqlite.exec(
        await readFile(
          new URL("../migrations/" + file, import.meta.url),
          "utf8",
        ),
      );
    }
  } catch (error) {
    sqlite.close();
    throw error;
  }
  const run = (sql, args = []) => {
    const r = sqlite.prepare(sql).run(...args);
    return { changes: Number(r.changes), lastId: Number(r.lastInsertRowid) };
  };
  const db = {
    first: async (sql, args = []) => sqlite.prepare(sql).get(...args),
    all: async (sql, args = []) => sqlite.prepare(sql).all(...args),
    run: async (sql, args = []) => run(sql, args),
    batch: async (statements) => {
      sqlite.exec("BEGIN IMMEDIATE");
      try {
        const r = statements.map(([sql, args]) => run(sql, args));
        sqlite.exec("COMMIT");
        return r;
      } catch (e) {
        sqlite.exec("ROLLBACK");
        throw e;
      }
    },
  };
  try {
    const app = await createPasswordApp({
      db,
      origin,
      assets,
      allowSetup: true,
    });
    return { ...app, db: sqlite, close: () => sqlite.close() };
  } catch (error) {
    sqlite.close();
    throw error;
  }
}
