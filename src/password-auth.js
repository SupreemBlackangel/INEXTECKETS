import { scrypt, randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { admin, createApp, json, body, fail, text, userInput } from "./app.js";
const derive = promisify(scrypt),
  digest = (v) => createHash("sha256").update(v).digest("hex");
export async function hashPassword(password) {
  text(password, 12, 128, "كلمة المرور (12 إلى 128 حرفًا)");
  const salt = randomBytes(16).toString("hex"),
    key = await derive(password, salt, 64, {
      N: 32768,
      r: 8,
      p: 3,
      maxmem: 64 * 1024 * 1024,
    });
  return `scrypt:${salt}:${key.toString("hex")}`;
}
async function verifyPassword(password, hash) {
  const [, salt, key] = hash.split(":");
  if (typeof password !== "string" || password.length > 128) return false;
  const actual = await derive(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  });
  return timingSafeEqual(actual, Buffer.from(key, "hex"));
}
export async function createPasswordApp({ db, origin, assets, allowSetup }) {
  await db.run(
    "CREATE TABLE IF NOT EXISTS employee_invite (id INTEGER PRIMARY KEY CHECK(id=1), code_digest TEXT NOT NULL)",
  );
  const secure = new URL(origin).protocol === "https:" ? "; Secure" : "";
  const dummyHash = await hashPassword(randomBytes(24).toString("hex"));
  function session(req) {
    const v = req.headers
      .get("cookie")
      ?.match(/(?:^|;\s*)support_session=([a-f0-9]{64})(?:;|$)/)?.[1];
    return v ? digest(v) : null;
  }
  async function authenticate(req) {
    const token = session(req);
    if (!token) return null;
    return db.first(
      "SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1",
      [token, Date.now()],
    );
  }
  async function authRoutes(req, path) {
    if (path === "/api/employee-invite") {
      const user = await authenticate(req);
      if (!user) fail(401, "سجّل الدخول للمتابعة");
      admin(user);
      if (req.method === "GET")
        return json({
          active: Boolean(
            await db.first("SELECT id FROM employee_invite WHERE id=1"),
          ),
        });
      if (req.method === "POST") {
        const code = randomBytes(24).toString("base64url");
        await db.run(
          "INSERT INTO employee_invite(id,code_digest) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET code_digest=excluded.code_digest",
          [digest(code)],
        );
        return json({ code }, 201);
      }
      if (req.method === "DELETE") {
        await db.run("DELETE FROM employee_invite WHERE id=1");
        return json({ active: false });
      }
    }
    if (path === "/api/register" && req.method === "POST") {
      const b = await body(req);
      const code = typeof b.code === "string" ? b.code.trim() : "";
      const invalidCode =
        "رمز تسجيل الموظفين غير صالح. اطلب رمزًا ساريًا من مدير النظام.";
      if (!/^[A-Za-z0-9_-]{32}$/.test(code)) fail(403, invalidCode);
      const codeDigest = digest(code);
      const invite = await db.first(
        "SELECT code_digest FROM employee_invite WHERE id=1",
      );
      if (
        !invite ||
        !timingSafeEqual(
          Buffer.from(invite.code_digest, "hex"),
          Buffer.from(codeDigest, "hex"),
        )
      )
        fail(403, invalidCode);
      const v = userInput({ ...b, role: "requester" });
      const hash = await hashPassword(b.password);
      const [created] = await db.batch([
        [
          "INSERT INTO users(email,name,role,password_hash) SELECT ?,?,'requester',? WHERE EXISTS(SELECT 1 FROM employee_invite WHERE id=1 AND code_digest=?) ON CONFLICT(email) DO NOTHING",
          [v.email, v.name, hash, codeDigest],
        ],
        [
          "INSERT INTO user_events(actor_id,target_id,action,details) SELECT id,id,'created',? FROM users WHERE email=? AND password_hash=?",
          [
            JSON.stringify({ ...v, source: "employee_registration" }),
            v.email,
            hash,
          ],
        ],
      ]);
      if (!created.changes) {
        const stillActive = await db.first(
          "SELECT id FROM employee_invite WHERE id=1 AND code_digest=?",
          [codeDigest],
        );
        if (!stillActive) fail(403, invalidCode);
        fail(409, "البريد مسجل مسبقًا");
      }
      return json({ ok: true }, 201);
    }
    if (path === "/api/setup" && req.method === "POST") {
      if (!allowSetup) fail(404, "الصفحة المطلوبة غير موجودة");
      if (await db.first("SELECT id FROM users LIMIT 1"))
        fail(409, "تم إعداد النظام مسبقًا");
      const b = await body(req),
        v = userInput({ ...b, role: "admin" }),
        hash = await hashPassword(b.password);
      const r = await db.run(
        "INSERT INTO users(email,name,role,password_hash) SELECT ?,?,'admin',? WHERE NOT EXISTS(SELECT 1 FROM users)",
        [v.email, v.name, hash],
      );
      if (!r.changes) fail(409, "تم إعداد النظام مسبقًا");
      return json({ ok: true }, 201);
    }
    if (path === "/api/login" && req.method === "POST") {
      const b = await body(req),
        email =
          typeof b.email === "string"
            ? b.email.trim().toLowerCase().slice(0, 254)
            : "",
        now = Date.now(),
        key = digest(email);
      await db.run("DELETE FROM login_attempts WHERE until<?", [now]);
      await db.run("DELETE FROM sessions WHERE expires_at<?", [now]);
      const attempt = await db.first(
          "SELECT count FROM login_attempts WHERE key=?",
          [key],
        ),
        global = await db.first(
          "SELECT count FROM login_attempts WHERE key='global'",
        );
      if (attempt?.count >= 10 || global?.count >= 100)
        fail(429, "محاولات كثيرة؛ انتظر 15 دقيقة ثم حاول مجددًا");
      await db.batch([
        [
          "INSERT INTO login_attempts(key,count,until) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=login_attempts.count+1",
          [key, now + 900000],
        ],
        [
          "INSERT INTO login_attempts(key,count,until) VALUES('global',1,?) ON CONFLICT(key) DO UPDATE SET count=login_attempts.count+1",
          [now + 900000],
        ],
      ]);
      const u = await db.first("SELECT * FROM users WHERE email=?", [email]),
        valid = await verifyPassword(b.password, u?.password_hash || dummyHash);
      if (!u || !valid || !u.active)
        fail(401, "البريد الإلكتروني أو كلمة المرور غير صحيحة");
      const token = randomBytes(32).toString("hex");
      await db.run(
        "INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)",
        [digest(token), u.id, now + 28800000],
      );
      await db.run("DELETE FROM login_attempts WHERE key=?", [key]);
      return json({ ok: true }, 200, {
        "set-cookie": `support_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${secure}`,
      });
    }
    if (path === "/api/logout" && req.method === "POST") {
      const token = session(req);
      if (token)
        await db.run("DELETE FROM sessions WHERE token_hash=?", [token]);
      return json({ ok: true }, 200, {
        "set-cookie": `support_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`,
      });
    }
  }
  return createApp({
    db: { ...db, passwordHash: hashPassword },
    authenticate,
    authRoutes,
    origin,
    mode: "local",
    allowSetup,
    assets,
  });
}
