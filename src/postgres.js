import { readFile } from "node:fs/promises";
import pg from "pg";
import { userInput } from "./app.js";
import { createPasswordApp, hashPassword } from "./password-auth.js";

const numericTypes = new Set([20, 1700]); // COUNT and SUM
const types = {
  getTypeParser(oid, format) {
    if (numericTypes.has(oid)) return Number;
    if (oid === 3802) return String; // API returns before_json and after_json as text.
    const parse = pg.types.getTypeParser(oid, format);
    if (oid === 1184) return (value) => parse(value).toISOString();
    return parse;
  },
};

function query(connection, sql, args = []) {
  let parameter = 0;
  return connection.query(
    sql.replaceAll("?", () => "$" + ++parameter),
    args,
  );
}

async function run(connection, sql, args) {
  const returnsId = /^INSERT INTO (tickets|users)\(/i.test(sql);
  const result = await query(
    connection,
    returnsId ? sql + " RETURNING id" : sql,
    args,
  );
  return { changes: result.rowCount, lastId: result.rows[0]?.id };
}

async function transaction(pool, work) {
  const client = await pool.connect();
  let discard = false;
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      discard = true;
    }
    throw error;
  } finally {
    client.release(discard);
  }
}

export async function createPostgresApp({
  connectionString,
  origin,
  assets,
  bootstrap,
  requireTls = true,
}) {
  let database;
  try {
    database = new URL(connectionString);
    if (!["postgres:", "postgresql:"].includes(database.protocol))
      throw new Error();
  } catch {
    throw new Error("DATABASE_URL must be a PostgreSQL connection URL.");
  }
  if (requireTls) database.searchParams.set("sslmode", "verify-full");
  const pool = new pg.Pool({
    connectionString: database.toString(),
    types,
    max: 5,
    connectionTimeoutMillis: 10000,
    query_timeout: 10000,
    enableChannelBinding: true,
  });
  pool.on("error", () =>
    console.error("An idle database connection closed unexpectedly."),
  );

  const db = {
    first: async (sql, args) => (await query(pool, sql, args)).rows[0],
    all: async (sql, args) => (await query(pool, sql, args)).rows,
    run: (sql, args) => run(pool, sql, args),
    batch: (statements) =>
      transaction(pool, async (client) => {
        const results = [];
        for (const [sql, args] of statements)
          results.push(await run(client, sql, args));
        return results;
      }),
    ticketSearch:
      "(strpos(lower(t.title),lower(?))>0 OR strpos('SUP-' || lpad(t.id::text,greatest(6,length(t.id::text)),'0'),upper(?))>0)",
    ticketRemovalLock: " FOR UPDATE",
  };

  try {
    const schema = await readFile(
      new URL("../migrations-postgres/0001_initial.sql", import.meta.url),
      "utf8",
    );
    await transaction(pool, async (client) => {
      await client.query("SELECT pg_advisory_xact_lock(86309412)");
      await client.query(schema);
      await client.query(
        await readFile(
          new URL("../migrations/0002_ticket_files.sql", import.meta.url),
          "utf8",
        ),
      );
      if ((await client.query("SELECT id FROM users LIMIT 1")).rowCount) return;
      if (
        !bootstrap?.email ||
        !bootstrap.name ||
        !bootstrap.password ||
        bootstrap.password.length < 16
      )
        throw new Error(
          "Set INEX_ADMIN_EMAIL, INEX_ADMIN_NAME and INEX_ADMIN_PASSWORD (16+ characters) for the first launch.",
        );
      const admin = userInput({ ...bootstrap, role: "admin" });
      const hash = await hashPassword(bootstrap.password);
      await run(
        client,
        "INSERT INTO users(email,name,role,password_hash) VALUES(?,?,?,?)",
        [admin.email, admin.name, admin.role, hash],
      );
    });
    const app = await createPasswordApp({
      db,
      origin,
      assets,
      allowSetup: false,
    });
    return { ...app, close: () => pool.end() };
  } catch (error) {
    await pool.end();
    throw error;
  }
}
