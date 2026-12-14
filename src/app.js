import { translateFor } from "./locale.js";
import {
  attachmentType,
  encodeTicketFile,
  readTicketFile,
  serveTicketFile,
} from "./ticket-files.js";

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function fail(status, message) {
  throw new HttpError(status, message);
}
export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
}
export async function body(request) {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    fail(415, "نوع الطلب غير مدعوم");
  const reader = request.body?.getReader();
  let size = 0,
    parts = [];
  if (reader)
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 24000) {
        await reader.cancel();
        fail(413, "حجم الطلب أكبر من المسموح");
      }
      parts.push(value);
    }
  try {
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const p of parts) {
      bytes.set(p, offset);
      offset += p.length;
    }
    const b = JSON.parse(new TextDecoder().decode(bytes));
    if (!b || typeof b !== "object" || Array.isArray(b))
      fail(400, "طلب غير صالح");
    return b;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    fail(400, "طلب غير صالح");
  }
}
export function text(value, min, max, label) {
  if (
    typeof value !== "string" ||
    value.trim().length < min ||
    value.trim().length > max
  )
    fail(400, `تحقق من ${label}`);
  return value.trim();
}
export function userInput(b) {
  const email = text(b.email, 3, 254, "البريد الإلكتروني").toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    fail(400, "البريد الإلكتروني غير صالح");
  const name = text(b.name, 1, 100, "الاسم");
  if (!["requester", "technician", "admin"].includes(b.role))
    fail(400, "الصلاحية غير صالحة");
  return { email, name, role: b.role };
}
export const roles = {
  requester: "مقدم الطلب",
  technician: "فني",
  admin: "مدير",
};
export const statuses = {
  open: "مفتوحة",
  in_progress: "قيد المعالجة",
  closed: "مغلقة",
};
export const priorities = {
  low: "منخفضة",
  normal: "عادية",
  high: "عالية",
  urgent: "عاجلة",
};
const ticketSelect =
  "SELECT t.*,u.name requester_name,a.name assignee_name FROM tickets t JOIN users u ON u.id=t.requester_id LEFT JOIN users a ON a.id=t.assignee_id";
const visibleTicket =
  "NOT EXISTS(SELECT 1 FROM ticket_removals r WHERE r.ticket_id=t.id)";
function scope(u) {
  const access =
    u.role === "admin"
      ? { sql: "1=1", args: [] }
      : u.role === "technician"
        ? { sql: "(t.assignee_id=? OR t.requester_id=?)", args: [u.id, u.id] }
        : { sql: "t.requester_id=?", args: [u.id] };
  return { sql: `${visibleTicket} AND ${access.sql}`, args: access.args };
}
function ticketOut(t) {
  return { ...t, number: `SUP-${String(t.id).padStart(6, "0")}` };
}
export function admin(u) {
  if (u.role !== "admin") fail(403, "هذه العملية متاحة للمدير فقط");
}
function monthRange(value) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value || ""))
    fail(400, "اختر شهرًا صحيحًا");
  const [y, m] = value.split("-").map(Number);
  if (y < 2000 || y > 2100) fail(400, "السنة خارج النطاق");
  return [
    new Date(Date.UTC(y, m - 1, 1) - 10800000).toISOString(),
    new Date(Date.UTC(y, m, 1) - 10800000).toISOString(),
  ];
}
export function secureResponse(r) {
  const h = new Headers(r.headers);
  for (const [k, v] of Object.entries({
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "same-origin",
    "x-frame-options": "DENY",
    "permissions-policy": "camera=(), microphone=(), geolocation=()",
    "content-security-policy":
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
  }))
    h.set(k, v);
  return new Response(r.body, { status: r.status, headers: h });
}
export function createApp({
  db,
  authenticate,
  authRoutes,
  origin,
  mode,
  allowSetup = false,
  assets,
}) {
  async function route(request) {
    const url = new URL(request.url),
      path = url.pathname;
    if (url.origin !== origin) fail(403, "عنوان الموقع غير مسموح");
    if (
      !["GET", "HEAD"].includes(request.method) &&
      (request.headers.get("origin") !== origin ||
        request.headers.get("x-requested-with") !== "support-desk")
    )
      fail(403, "تعذر التحقق من مصدر الطلب؛ أعد تحميل الصفحة");
    if (path === "/api/config" && request.method === "GET")
      return json({
        mode,
        setup: allowSetup && !(await db.first("SELECT id FROM users LIMIT 1")),
      });
    if (authRoutes) {
      const r = await authRoutes(request, path);
      if (r) return r;
    }
    if (!path.startsWith("/api/"))
      return assets
        ? assets(request)
        : new Response("Not found", { status: 404 });
    const user = await authenticate(request);
    if (!user) fail(401, "سجّل الدخول للمتابعة");
    if (path === "/api/me" && request.method === "GET")
      return json({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      });
    if (path === "/api/technicians" && request.method === "GET") {
      admin(user);
      return json(
        await db.all(
          "SELECT id,name FROM users WHERE role='technician' AND active=1 ORDER BY name",
        ),
      );
    }
    if (path === "/api/users") {
      admin(user);
      if (request.method === "GET")
        return json(
          await db.all(
            "SELECT id,email,name,role,active FROM users ORDER BY id",
          ),
        );
      if (request.method === "POST") {
        const b = await body(request),
          v = userInput(b),
          hash = mode === "local" ? await db.passwordHash(b.password) : null;
        let result;
        try {
          result = await db.batch([
            [
              "INSERT INTO users(email,name,role,password_hash) VALUES(?,?,?,?)",
              [v.email, v.name, v.role, hash],
            ],
            [
              "INSERT INTO user_events(actor_id,target_id,action,details) SELECT CAST(? AS INTEGER),id,'created',? FROM users WHERE email=?",
              [user.id, JSON.stringify(v), v.email],
            ],
          ]);
        } catch (e) {
          if (e.code === "23505" || /UNIQUE/.test(e.message))
            fail(409, "البريد مسجل مسبقًا");
          throw e;
        }
        return json({ id: result[0].lastId }, 201);
      }
    }
    const um = path.match(/^\/api\/users\/(\d+)$/);
    if (um && request.method === "PATCH") {
      admin(user);
      const id = Number(um[1]),
        b = await body(request);
      if (id === user.id) fail(400, "لا يمكنك تغيير صلاحيات حسابك من هنا");
      const target = await db.first("SELECT * FROM users WHERE id=?", [id]);
      if (!target) fail(404, "المستخدم غير موجود");
      if (b.active !== undefined && b.active !== 0 && b.active !== 1)
        fail(400, "حالة المستخدم غير صالحة");
      if (b.role !== undefined && !Object.keys(roles).includes(b.role))
        fail(400, "الصلاحية غير صالحة");
      const active = b.active ?? target.active,
        role = b.role ?? target.role;
      if (
        target.role === "technician" &&
        (active === 0 || role !== "technician") &&
        (await db.first(
          `SELECT id FROM tickets t WHERE assignee_id=? AND status<>'closed' AND ${visibleTicket} LIMIT 1`,
          [id],
        ))
      )
        fail(409, "أعد تعيين تذاكر الفني المفتوحة أولًا");
      const r = await db.batch([
        ["UPDATE users SET active=?,role=? WHERE id=?", [active, role, id]],
        ["DELETE FROM sessions WHERE user_id=?", [id]],
        [
          "INSERT INTO user_events(actor_id,target_id,action,details) VALUES(?,?,'updated',?)",
          [user.id, id, JSON.stringify({ active, role })],
        ],
      ]);
      return json({ updated: r[0].changes === 1 });
    }
    if (path === "/api/tickets" && request.method === "POST") {
      const b = await body(request),
        title = text(b.title, 1, 200, "عنوان التذكرة (حتى 200 حرف)"),
        description = text(
          b.description,
          1,
          10000,
          "وصف المشكلة (حتى 10000 حرف)",
        );
      if (!Object.keys(priorities).includes(b.priority))
        fail(400, "الأولوية غير صالحة");
      const r = await db.run(
        "INSERT INTO tickets(title,description,priority,requester_id,last_actor_id) VALUES(?,?,?,?,?)",
        [title, description, b.priority, user.id, user.id],
      );
      return json(
        ticketOut(await db.first(ticketSelect + " WHERE t.id=?", [r.lastId])),
        201,
      );
    }
    if (path === "/api/tickets" && request.method === "GET") {
      const s = scope(user);
      let where = s.sql,
        args = [...s.args];
      const status = url.searchParams.get("status"),
        q = url.searchParams.get("q")?.trim();
      if (status) {
        if (!Object.keys(statuses).includes(status))
          fail(400, "الحالة غير صالحة");
        where += " AND t.status=?";
        args.push(status);
      }
      if (q) {
        if (q.length > 200) fail(400, "عبارة البحث طويلة");
        where +=
          " AND " +
          (db.ticketSearch ??
            "(instr(lower(t.title),lower(?))>0 OR instr(printf('SUP-%06d',t.id),upper(?))>0)");
        args.push(q, q);
      }
      const page = Math.max(
          1,
          Math.min(
            100000,
            Number.parseInt(url.searchParams.get("page") || "1", 10) || 1,
          ),
        ),
        count = await db.first(
          "SELECT COUNT(*) total FROM tickets t WHERE " + where,
          args,
        );
      return json({
        items: (
          await db.all(
            ticketSelect +
              " WHERE " +
              where +
              " ORDER BY t.id DESC LIMIT 30 OFFSET ?",
            [...args, (page - 1) * 30],
          )
        ).map(ticketOut),
        total: count.total,
        page,
        pageSize: 30,
      });
    }
    const tm = path.match(
      /^\/api\/tickets\/(\d+)(\/attachments(?:\/([a-f0-9-]{36}))?)?$/,
    );
    if (tm) {
      const id = Number(tm[1]),
        s = scope(user),
        t = await db.first(ticketSelect + " WHERE t.id=? AND " + s.sql, [
          id,
          ...s.args,
        ]);
      if (!t) fail(404, "التذكرة غير موجودة أو ليست ضمن صلاحياتك");
      const ownOpen = t.requester_id === user.id && t.status === "open";
      const canEdit = user.role === "admin" || ownOpen;
      if (tm[2]) {
        const attachmentId = tm[3];
        const canAttach =
          t.status !== "closed" &&
          (user.role === "admin" ||
            t.requester_id === user.id ||
            t.assignee_id === user.id);
        if (!attachmentId && request.method === "POST") {
          if (!canAttach) fail(403, "لا يمكنك تغيير مرفقات هذه التذكرة");
          const name = text(
            url.searchParams
              .get("name")
              ?.replace(/[\\/\u0000-\u001f\u007f]/g, "_"),
            1,
            160,
            "اسم المرفق",
          );
          const bytes = await readTicketFile(request);
          if (!bytes) fail(413, "حجم المرفق أكبر من 1 ميغابايت");
          const type = attachmentType(bytes, name);
          if (!type) fail(415, "صيغة المرفق غير مدعومة");
          const fileId = crypto.randomUUID();
          const result = await db.run(
            `INSERT INTO ticket_attachments(id,ticket_id,actor_id,slot,name,media_type,bytes,contents)
             SELECT ?,t.id,CAST(? AS INTEGER),slots.slot,?,?,CAST(? AS INTEGER),?
             FROM tickets t CROSS JOIN (SELECT 1 slot UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5) slots
             WHERE t.id=? AND t.version=? AND ${visibleTicket}
               AND NOT EXISTS(SELECT 1 FROM ticket_attachments a WHERE a.ticket_id=t.id AND a.slot=slots.slot)
             ORDER BY slots.slot LIMIT 1
             ON CONFLICT(ticket_id,slot) DO NOTHING`,
            [
              fileId,
              user.id,
              name,
              type,
              bytes.length,
              encodeTicketFile(bytes),
              id,
              t.version,
            ],
          );
          if (!result.changes)
            fail(
              409,
              "تعذر إضافة المرفق. أعد تحميل التذكرة وتحقق من حد المرفقات",
            );
          return json({ id: fileId }, 201);
        }
        if (attachmentId && request.method === "GET") {
          const file = await db.first(
            "SELECT name,media_type,contents FROM ticket_attachments WHERE id=? AND ticket_id=?",
            [attachmentId, id],
          );
          if (!file) fail(404, "المرفق غير موجود");
          return serveTicketFile(file);
        }
        if (attachmentId && request.method === "DELETE") {
          if (!canAttach) fail(403, "لا يمكنك تغيير مرفقات هذه التذكرة");
          const r = await db.run(
            `DELETE FROM ticket_attachments WHERE id=? AND ticket_id=?
             AND (actor_id=? OR CAST(? AS INTEGER)=1)
             AND EXISTS(SELECT 1 FROM tickets t WHERE t.id=? AND t.version=? AND ${visibleTicket})`,
            [
              attachmentId,
              id,
              user.id,
              Number(user.role === "admin"),
              id,
              t.version,
            ],
          );
          if (!r.changes) fail(404, "المرفق غير موجود");
          return json({ ok: true });
        }
        fail(404, "الصفحة المطلوبة غير موجودة");
      }
      if (request.method === "GET")
        return json({
          ticket: ticketOut(t),
          attachments: await db.all(
            "SELECT id,actor_id,name,media_type,bytes FROM ticket_attachments WHERE ticket_id=? ORDER BY slot",
            [id],
          ),
          history: await db.all(
            "SELECT e.*,u.name actor_name FROM ticket_events e JOIN users u ON u.id=e.actor_id WHERE ticket_id=? ORDER BY e.id",
            [id],
          ),
        });
      if (request.method === "DELETE") {
        if (!canEdit) fail(403, "لا يمكنك تعديل هذه التذكرة أو حذفها");
        const b = await body(request);
        const r = await db.run(
          `INSERT INTO ticket_removals(ticket_id,actor_id,removed_at) SELECT id,CAST(? AS INTEGER),? FROM tickets WHERE id=? AND version=?${db.ticketRemovalLock ?? ""} ON CONFLICT(ticket_id) DO NOTHING`,
          [
            user.id,
            new Date().toISOString(),
            id,
            b.version === t.version ? t.version : -1,
          ],
        );
        if (!r.changes) fail(409, "تم تعديل التذكرة؛ أعد تحميلها");
        return json({ ok: true });
      }
      if (request.method === "PATCH") {
        const b = await body(request);
        if (!Number.isInteger(b.version))
          fail(400, "أعد تحميل التذكرة قبل الحفظ");
        if (b.version !== t.version)
          fail(409, "تم تعديل التذكرة بواسطة مستخدم آخر؛ أعد فتحها");
        if (b.title !== undefined || b.description !== undefined) {
          if (!canEdit) fail(403, "لا يمكنك تعديل هذه التذكرة أو حذفها");
          if (
            b.assignee_id !== undefined ||
            b.priority !== undefined ||
            b.status !== undefined
          )
            fail(400, "احفظ كل تغيير على حدة");
          const title =
            b.title === undefined
              ? t.title
              : text(b.title, 1, 200, "عنوان التذكرة (حتى 200 حرف)");
          const description =
            b.description === undefined
              ? t.description
              : text(b.description, 1, 10000, "وصف المشكلة (حتى 10000 حرف)");
          if (title === t.title && description === t.description)
            fail(400, "لم تحدد تغييرًا للحفظ");
          const r = await db.run(
            `UPDATE tickets AS t SET title=?,description=?,last_actor_id=?,change_reason='',updated_at=?,version=version+1
             WHERE id=? AND version=? AND ${visibleTicket}`,
            [
              title,
              description,
              user.id,
              new Date().toISOString(),
              id,
              t.version,
            ],
          );
          if (!r.changes) fail(409, "تم تعديل التذكرة؛ أعد تحميلها");
          return json(
            ticketOut(await db.first(ticketSelect + " WHERE t.id=?", [id])),
          );
        }
        let status = t.status,
          assignee = t.assignee_id,
          p = t.priority,
          reason = "";
        if (b.assignee_id !== undefined) {
          admin(user);
          if (t.status === "closed")
            fail(400, "أعد فتح التذكرة قبل تعيين الفني");
          if (b.assignee_id !== null && !Number.isInteger(b.assignee_id))
            fail(400, "اختر فنيًا صحيحًا");
          if (
            b.assignee_id !== null &&
            !(await db.first(
              "SELECT id FROM users WHERE id=? AND role='technician' AND active=1",
              [b.assignee_id],
            ))
          )
            fail(400, "اختر فنيًا نشطًا");
          if (b.assignee_id === null && t.status === "in_progress")
            fail(400, "عيّن فنيًا بديلًا أثناء المعالجة");
          assignee = b.assignee_id;
        }
        if (b.priority !== undefined) {
          admin(user);
          if (!Object.keys(priorities).includes(b.priority))
            fail(400, "الأولوية غير صالحة");
          p = b.priority;
        }
        if (b.status !== undefined && b.status !== t.status) {
          if (!Object.keys(statuses).includes(b.status))
            fail(400, "الحالة غير صالحة");
          const canWork =
            user.role === "admin" ||
            (user.role === "technician" && t.assignee_id === user.id);
          if (t.status === "closed" && b.status === "open") {
            if (user.role !== "admin" && t.requester_id !== user.id)
              fail(403, "إعادة الفتح متاحة لمقدم الطلب أو المدير");
            reason = text(b.reason, 3, 2000, "سبب إعادة الفتح");
          } else if (t.status === "open" && b.status === "in_progress") {
            if (!canWork) fail(403, "تغيير الحالة متاح للفني المعين أو المدير");
            if (!assignee) fail(400, "عيّن فنيًا قبل بدء المعالجة");
          } else if (t.status === "in_progress" && b.status === "closed") {
            if (!canWork) fail(403, "الإغلاق متاح للفني المعين أو المدير");
            reason = text(b.resolution, 3, 2000, "وصف الحل قبل الإغلاق");
          } else fail(400, "انتقال الحالة غير مسموح");
          status = b.status;
        }
        if (
          status === t.status &&
          assignee === t.assignee_id &&
          p === t.priority
        )
          fail(400, "لم تحدد تغييرًا للحفظ");
        if (
          [
            status !== t.status,
            assignee !== t.assignee_id,
            p !== t.priority,
          ].filter(Boolean).length > 1
        )
          fail(400, "احفظ كل تغيير على حدة");
        // D1 includes audit-trigger writes in meta.changes; zero alone means the version guard lost.
        const now = new Date().toISOString(),
          r = await db.run(
            `UPDATE tickets AS t SET status=?,assignee_id=?,priority=?,last_actor_id=?,change_reason=?,updated_at=?,closed_at=?,version=version+1 WHERE id=? AND version=? AND ${visibleTicket}`,
            [
              status,
              assignee,
              p,
              user.id,
              reason,
              now,
              status === t.status
                ? t.closed_at
                : status === "closed"
                  ? now
                  : null,
              id,
              t.version,
            ],
          );
        if (r.changes === 0) fail(409, "تم تعديل التذكرة؛ أعد تحميلها");
        return json(
          ticketOut(await db.first(ticketSelect + " WHERE t.id=?", [id])),
        );
      }
    }
    if (path === "/api/dashboard" && request.method === "GET") {
      const s = scope(user),
        stats = await db.first(
          `SELECT COUNT(*) total,COALESCE(SUM(CASE WHEN status='open' THEN 1 ELSE 0 END),0) open,COALESCE(SUM(CASE WHEN status='in_progress' THEN 1 ELSE 0 END),0) in_progress,COALESCE(SUM(CASE WHEN status='closed' THEN 1 ELSE 0 END),0) closed,COALESCE(SUM(CASE WHEN priority='urgent' AND status<>'closed' THEN 1 ELSE 0 END),0) urgent FROM tickets t WHERE ${s.sql}`,
          s.args,
        );
      return json({
        ...stats,
        byPriority: await db.all(
          `SELECT priority,COUNT(*) count FROM tickets t WHERE ${s.sql} AND status<>'closed' GROUP BY priority`,
          s.args,
        ),
      });
    }
    if (
      ["/api/reports", "/api/reports.csv"].includes(path) &&
      request.method === "GET"
    ) {
      admin(user);
      const month = url.searchParams.get("month"),
        [start, end] = monthRange(month),
        counts = await db.first(
          "SELECT COALESCE(SUM(CASE WHEN action='created' THEN 1 ELSE 0 END),0) created,COALESCE(SUM(CASE WHEN action='closed' THEN 1 ELSE 0 END),0) closed_events,COALESCE(SUM(CASE WHEN action='reopened' THEN 1 ELSE 0 END),0) reopened_events FROM ticket_events WHERE created_at>=? AND created_at<?",
          [start, end],
        );
      const count = await db.first(
        `SELECT COUNT(*) total FROM tickets t WHERE created_at>=? AND created_at<? AND ${visibleTicket}`,
        [start, end],
      );
      if (count.total > 10000)
        fail(422, "التقرير يتجاوز 10000 تذكرة؛ يلزم تصدير إداري مخصص");
      const items = (
          await db.all(
            ticketSelect +
              ` WHERE t.created_at>=? AND t.created_at<? AND ${visibleTicket} ORDER BY t.id`,
            [start, end],
          )
        ).map(ticketOut),
        backlog = await db.first(
          "SELECT COUNT(*) count FROM tickets t WHERE t.created_at<? AND (SELECT (e.after_json->>'status') FROM ticket_events e WHERE e.ticket_id=t.id AND e.created_at<? ORDER BY e.id DESC LIMIT 1)<>'closed' AND NOT EXISTS(SELECT 1 FROM ticket_removals r WHERE r.ticket_id=t.id AND r.removed_at<?)",
          [end, end, end],
        );
      if (path.endsWith(".csv")) {
        const tr = translateFor(request);
        const cell = (v) => {
          let s = String(v ?? "");
          if (/^[\s\uFEFF]*[=+@\-\t\r\n]/.test(s)) s = "'" + s;
          return '"' + s.replaceAll('"', '""') + '"';
        };
        const rows = [
          [tr("تقرير شهر"), month, tr("المنطقة الزمنية"), "Asia/Riyadh"],
          [
            tr("تذاكر منشأة"),
            counts.created,
            tr("عمليات إغلاق"),
            counts.closed_events,
            tr("عمليات إعادة فتح"),
            counts.reopened_events,
            tr("غير مغلقة في نهاية الشهر"),
            backlog.count,
          ],
          [],
          [
            tr("الرقم"),
            tr("العنوان"),
            tr("الوصف"),
            tr("الأولوية"),
            tr("الحالة الحالية"),
            tr("مقدم الطلب"),
            tr("الفني"),
            tr("تاريخ الإنشاء"),
            tr("آخر إغلاق"),
          ],
        ];
        for (const t of items)
          rows.push([
            t.number,
            t.title,
            t.description,
            tr(priorities[t.priority]),
            tr(statuses[t.status]),
            t.requester_name,
            t.assignee_name,
            t.created_at,
            t.closed_at,
          ]);
        return new Response(
          "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n"),
          {
            headers: {
              "content-type": "text/csv; charset=utf-8",
              "content-disposition": `attachment; filename="support-${month}.csv"`,
            },
          },
        );
      }
      return json({
        month,
        timezone: "Asia/Riyadh",
        ...counts,
        backlog_at_end: backlog.count,
        items,
      });
    }
    fail(404, "الصفحة المطلوبة غير موجودة");
  }
  return {
    fetch: async (request) => {
      try {
        return secureResponse(await route(request));
      } catch (e) {
        if (!(e instanceof HttpError))
          console.error("Application request failed:", e.name);
        return secureResponse(
          json(
            {
              error: translateFor(request)(
                e instanceof HttpError
                  ? e.message
                  : "تعذر إتمام العملية؛ حاول لاحقًا",
              ),
            },
            e.status || 500,
          ),
        );
      }
    },
  };
}
