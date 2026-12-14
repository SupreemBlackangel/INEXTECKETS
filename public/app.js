"use strict";
const $ = (s) => document.querySelector(s),
  root = $("#root"),
  dialog = $("#dialog");
let language = "ar";
try {
  if (localStorage.getItem("inex-language") === "en") language = "en";
} catch {}
const tr = (ar, en) => (language === "en" ? en : ar);
function updateLanguage() {
  document.documentElement.lang = language;
  document.documentElement.dir = tr("rtl", "ltr");
  document.title = tr("INEX | الدعم الفني", "INEX | IT Support Desk");
  $(".skip").textContent = tr("انتقل إلى المحتوى", "Skip to content");
  const loading = $("#initial-loading");
  if (loading)
    loading.textContent = tr(
      "جارٍ تحميل نظام الدعم الفني…",
      "Loading the support desk…",
    );
}
updateLanguage();
const labels = () => ({
  roles: {
    requester: tr("مقدم الطلب", "Requester"),
    technician: tr("فني", "Technician"),
    admin: tr("مدير", "Administrator"),
  },
  statuses: {
    open: tr("مفتوحة", "Open"),
    in_progress: tr("قيد المعالجة", "In progress"),
    closed: tr("مغلقة", "Closed"),
  },
  priorities: {
    low: tr("منخفضة", "Low"),
    normal: tr("عادية", "Normal"),
    high: tr("عالية", "High"),
    urgent: tr("عاجلة", "Urgent"),
  },
  actions: {
    created: tr("إنشاء التذكرة", "Create ticket"),
    assigned: tr("تحديث الفني المسؤول", "Updated technician assignment"),
    status_changed: tr("بدء المعالجة", "Start work"),
    closed: tr("إغلاق التذكرة", "Close ticket"),
    reopened: tr("إعادة فتح التذكرة", "Reopen ticket"),
    priority_changed: tr("تغيير الأولوية", "Changed priority"),
  },
});
let { roles, statuses, priorities, actions } = labels();
let user,
  config,
  view = "dashboard",
  filters = { q: "", status: "", page: 1 },
  generation = 0;
const date = (v) =>
  v
    ? new Intl.DateTimeFormat(tr("ar-SA", "en-GB"), {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Riyadh",
        calendar: "gregory",
      }).format(new Date(v))
    : "—";
function node(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v !== false && v !== undefined && v !== null)
      el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c !== null && c !== undefined && c !== false)
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
const button = (label, fn, cls = "") =>
  node("button", { type: "button", class: cls, onclick: fn }, label);
const field = (label, input, hint) =>
  node(
    "div",
    { class: "field" },
    node("label", { for: input.id }, label),
    input,
    hint && node("div", { class: "hint" }, hint),
  );
const input = (id, type = "text", extra = {}) =>
  node("input", {
    id,
    name: id,
    type,
    dir: ["text", "search"].includes(type) ? "auto" : "ltr",
    ...extra,
  });
function select(id, items, value) {
  const e = node(
    "select",
    { id, name: id },
    Object.entries(items).map(([v, label]) =>
      node("option", { value: v }, label),
    ),
  );
  if (value !== undefined) e.value = value;
  return e;
}
const badge = (type, labels) =>
  node("span", { class: "badge " + type }, labels[type] || type);
function notify(message) {
  const n = $("#notice");
  n.textContent = message;
  n.hidden = false;
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => {
    n.hidden = true;
  }, 6000);
}
async function api(path, method = "GET", data) {
  const isFile = data instanceof File;
  const response = await fetch("/api" + path, {
    method,
    headers: {
      "accept-language": language,
      ...(data
        ? {
            "content-type": isFile
              ? "application/octet-stream"
              : "application/json",
            "x-requested-with": "support-desk",
          }
        : {}),
    },
    body: isFile ? data : data ? JSON.stringify(data) : undefined,
  });
  const b = await response.json();
  if (!response.ok) {
    if (response.status === 401 && user) {
      user = null;
      dialog.close();
      await authScreen();
    }
    throw new Error(
      b.error ||
        tr("تعذر إتمام العملية", "The operation could not be completed."),
    );
  }
  return b;
}
function safe(fn) {
  return async (event) => {
    const target = event?.currentTarget;
    if (target?.tagName === "BUTTON") target.disabled = true;
    try {
      await fn(event);
    } catch (e) {
      const error = dialog.open ? $("#dialog-error") : $("#form-error");
      if (error) {
        error.textContent = e.message;
        error.focus();
      } else notify(e.message);
    } finally {
      if (target?.isConnected && target.tagName === "BUTTON")
        target.disabled = false;
    }
  };
}
function formSubmit(form, fn) {
  form.addEventListener(
    "submit",
    safe(async (event) => {
      event.preventDefault();
      const submit = form.querySelector("[type=submit]");
      if (submit.disabled) return;
      submit.disabled = true;
      try {
        await fn(Object.fromEntries(new FormData(form)));
      } finally {
        submit.disabled = false;
      }
    }),
  );
  return form;
}
const errorBox = (id = "form-error") =>
  node("div", { id, class: "error", role: "alert", tabindex: "-1" });
const companyName = () =>
  tr(
    "شركة الخبرة الدولية للصناعات الخشبية",
    "International Expertise Company for Wood Industries",
  );
function developerCredit() {
  return node(
    "footer",
    { class: "developer-credit" },
    node(
      "span",
      {},
      tr(
        "تطوير المهندس ابراهيم علي أحمد",
        "Developed by Eng. Ibrahim Ali Ahmad",
      ),
    ),
    node("a", { href: "tel:+966549100018", dir: "ltr" }, "0549100018"),
  );
}
function languageButton() {
  return button(
    node(
      "span",
      { lang: tr("en", "ar"), dir: tr("ltr", "rtl") },
      tr("English", "العربية"),
    ),
    safe(async () => {
      const fields = [
        ...root.querySelectorAll(
          "form input[id], form select[id], form textarea[id]",
        ),
      ].map(({ id, value }) => [id, value]);
      language = tr("en", "ar");
      try {
        localStorage.setItem("inex-language", language);
      } catch {}
      updateLanguage();
      ({ roles, statuses, priorities, actions } = labels());
      $("#notice").hidden = true;
      if (user) await shell();
      else await authScreen(false);
      for (const [id, value] of fields) {
        const field = document.getElementById(id);
        if (field) field.value = value;
      }
      $(".language-switch")?.focus();
    }),
    "language-switch",
  );
}
function brand() {
  return node(
    "div",
    { class: "brand" },
    node(
      "span",
      { class: "brand-logo" },
      node("img", {
        src: "/inex-logo.png",
        alt: "INEX",
        width: 1254,
        height: 1254,
      }),
    ),
    node("div", { class: "brand-caption" }, companyName()),
  );
}
let registeringEmployee = false;
async function authScreen(refreshConfig = true) {
  if (refreshConfig || !config) config = await api("/config");
  const setup = config.setup;
  const canRegister = config.mode === "local" && !setup;
  const registering = canRegister && registeringEmployee;
  const form = node("form", {}, errorBox());
  if (setup || registering)
    form.append(
      field(
        tr("الاسم الكامل", "Full name"),
        input("name", "text", {
          required: true,
          maxlength: 100,
          autocomplete: "name",
        }),
      ),
    );
  form.append(
    field(
      registering
        ? tr("البريد الإلكتروني للعمل", "Work email")
        : tr("البريد الإلكتروني", "Email address"),
      input("email", "email", {
        required: true,
        maxlength: 254,
        autocomplete: "username",
      }),
    ),
    field(
      tr("كلمة المرور", "Password"),
      input("password", "password", {
        required: true,
        minlength: setup || registering ? 12 : 1,
        maxlength: 128,
        autocomplete:
          setup || registering ? "new-password" : "current-password",
      }),
      setup || registering
        ? tr(
            "استخدم كلمة مرور من 12 حرفًا على الأقل.",
            "Use a password of at least 12 characters.",
          )
        : null,
    ),
  );
  if (registering)
    form.append(
      field(
        tr("رمز تسجيل الموظفين", "Employee registration code"),
        input("code", "text", {
          required: true,
          maxlength: 32,
          autocomplete: "off",
          autocapitalize: "none",
          spellcheck: "false",
          dir: "ltr",
        }),
        tr(
          "اطلب الرمز من مدير النظام.",
          "Ask your administrator for the code.",
        ),
      ),
    );
  form.append(
    node(
      "button",
      { type: "submit", class: "primary" },
      setup
        ? tr("إنشاء حساب المدير", "Create administrator account")
        : registering
          ? tr("إنشاء حساب", "Create account")
          : tr("تسجيل الدخول", "Sign in"),
    ),
  );
  formSubmit(form, async (b) => {
    if (registering) {
      await api("/register", "POST", b);
      registeringEmployee = false;
      await authScreen(false);
      $("#email").value = b.email;
      $("#password").focus();
      notify(
        tr(
          "تم إنشاء حساب مقدم الطلب. يمكنك تسجيل الدخول الآن.",
          "Your requester account is ready. You can now sign in.",
        ),
      );
      return;
    }
    if (setup) {
      await api("/setup", "POST", b);
      config.setup = false;
    }
    await api("/login", "POST", b);
    user = await api("/me");
    await shell();
  });
  const access = node(
    "div",
    {},
    node(
      "p",
      {},
      tr(
        "يتم الدخول من خلال حساب المؤسسة المحمي. إذا تعذر الدخول، تواصل مع مدير النظام لإضافة بريدك.",
        "Sign in with your organization account. If you cannot sign in, ask your administrator to grant access to your email address.",
      ),
    ),
    node(
      "a",
      { href: "/cdn-cgi/access/login" },
      tr("تسجيل الدخول المؤسسي", "Sign in with your organization account"),
    ),
  );
  root.replaceChildren(
    node(
      "div",
      { class: "auth" },
      node(
        "aside",
        { class: "auth-aside" },
        brand(),
        node(
          "div",
          { class: "auth-copy" },
          node("h1", {}, tr("نظام الدعم الفني", "IT Support Desk")),
          node(
            "p",
            {},
            tr(
              "سجّل المشكلة، تابع معالجتها، واحتفظ بسجل واضح من فتح التذكرة إلى حلها.",
              "Report a problem and track your ticket from submission to resolution.",
            ),
          ),
        ),
        developerCredit(),
      ),
      node(
        "main",
        { id: "main", class: "auth-main" },
        node(
          "div",
          { class: "auth-card" },
          languageButton(),
          node(
            "h2",
            {},
            setup
              ? tr("إعداد النظام لأول مرة", "Set up the support desk")
              : registering
                ? tr("تسجيل موظف جديد", "Employee registration")
                : tr("تسجيل الدخول", "Sign in"),
          ),
          node(
            "p",
            { class: "muted" },
            setup
              ? tr(
                  "أنشئ حساب المدير لبدء استقبال طلبات الدعم.",
                  "Create an administrator account to start receiving support requests.",
                )
              : registering
                ? tr(
                    "أنشئ حساب مقدم طلب لإرسال تذاكر الدعم ومتابعتها.",
                    "Create a requester account to submit and track support tickets.",
                  )
                : tr(
                    "سجّل الدخول لمتابعة طلبات الدعم الفني.",
                    "Sign in to manage and track support requests.",
                  ),
          ),
          config.mode === "local" ? form : access,
          canRegister &&
            button(
              registering
                ? tr("العودة إلى تسجيل الدخول", "Back to sign in")
                : tr("إنشاء حساب موظف", "Create an employee account"),
              safe(async () => {
                registeringEmployee = !registering;
                await authScreen(false);
                $(registeringEmployee ? "#name" : "#email").focus();
              }),
              "auth-switch",
            ),
        ),
      ),
    ),
  );
}
async function shell() {
  if (user.role !== "admin" && ["reports", "users"].includes(view))
    view = "dashboard";
  const nav = node("nav", {
    "aria-label": tr("التنقل الرئيسي", "Main navigation"),
  });
  for (const [id, label] of [
    ["dashboard", tr("نظرة عامة", "Overview")],
    ["tickets", tr("التذاكر", "Tickets")],
    ...(user.role === "admin"
      ? [
          ["reports", tr("التقرير الشهري", "Monthly report")],
          ["users", tr("المستخدمون", "Users")],
        ]
      : []),
  ]) {
    const b = button(
      label,
      safe(() => navigate(id)),
    );
    b.dataset.view = id;
    nav.append(b);
  }
  root.replaceChildren(
    node(
      "div",
      { class: "shell" },
      node(
        "aside",
        { class: "sidebar" },
        brand(),
        nav,
        node(
          "div",
          { class: "profile" },
          node(
            "div",
            {},
            node("strong", { dir: "auto" }, user.name),
            node("div", { class: "small" }, roles[user.role]),
            node("div", { class: "email small", dir: "ltr" }, user.email),
          ),
          button(
            tr("تسجيل الخروج", "Sign out"),
            safe(async () => {
              if (config.mode === "local") {
                await api("/logout", "POST", {});
                user = null;
                await authScreen();
              } else location.assign("/cdn-cgi/access/logout");
            }),
          ),
        ),
      ),
      node(
        "div",
        { class: "workspace" },
        node(
          "header",
          { class: "topbar" },
          node("p", {}, tr("مساحة الدعم الفني الداخلية", "IT Support Desk")),
          languageButton(),
        ),
        node("main", { id: "main", class: "content", tabindex: "-1" }),
        developerCredit(),
      ),
    ),
  );
  await navigate(view);
}
function heading(title, subtitle, extra) {
  return node(
    "div",
    { class: "heading" },
    node(
      "div",
      {},
      node("h1", {}, title),
      subtitle && node("p", { class: "muted" }, subtitle),
    ),
    extra,
  );
}
async function navigate(id) {
  view = id;
  const current = ++generation;
  for (const b of document.querySelectorAll("[data-view]")) {
    if (b.dataset.view === id) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
  const main = $("#main");
  main.replaceChildren(
    node("p", { role: "status" }, tr("جارٍ تحميل البيانات…", "Loading data…")),
  );
  try {
    const content = await {
      dashboard: dashboard,
      tickets: ticketList,
      reports: reports,
      users: users,
    }[id]();
    if (current === generation) main.replaceChildren(...content);
  } catch (e) {
    if (current === generation && user)
      main.replaceChildren(
        heading(tr("تعذر تحميل البيانات", "Could not load data")),
        node("div", { class: "error", role: "alert" }, e.message),
        button(
          tr("إعادة المحاولة", "Try again"),
          safe(() => navigate(id)),
        ),
      );
  }
}
function stats(data, labels) {
  return node(
    "div",
    { class: "stats" },
    Object.entries(labels).map(([id, label]) =>
      node(
        "div",
        { class: "stat " + id },
        node("span", { class: "muted" }, label),
        node("b", {}, data[id] ?? 0),
      ),
    ),
  );
}
function table(headers, rows) {
  return node(
    "div",
    { class: "table-wrap" },
    node(
      "table",
      {},
      node(
        "thead",
        {},
        node(
          "tr",
          {},
          headers.map((h) => node("th", { scope: "col" }, h)),
        ),
      ),
      node("tbody", {}, rows),
    ),
  );
}
function ticketTable(data) {
  if (!data.items.length)
    return node(
      "div",
      { class: "empty" },
      node("strong", {}, tr("لا توجد تذاكر لعرضها", "No tickets to display")),
      node(
        "p",
        {},
        tr(
          "ستظهر طلبات الدعم هنا بعد إنشاء أول تذكرة.",
          "Support requests will appear here once a ticket is created.",
        ),
      ),
      button(tr("تذكرة جديدة", "New ticket"), () => newTicket(), "primary"),
    );
  return table(
    [
      tr("التذكرة", "Ticket"),
      tr("مقدم الطلب", "Requester"),
      tr("الأولوية", "Priority"),
      tr("الحالة", "Status"),
      tr("الفني", "Technician"),
      tr("تاريخ الإنشاء", "Created"),
    ],
    data.items.map((t) =>
      node(
        "tr",
        {},
        node(
          "td",
          { class: "title-cell" },
          node("div", { class: "number" }, t.number),
          node("br"),
          button(
            node("bdi", {}, t.title),
            safe(() => ticketDetail(t.id)),
            "text-button",
          ),
        ),
        node("td", {}, node("bdi", {}, t.requester_name)),
        node("td", {}, badge(t.priority, priorities)),
        node("td", {}, badge(t.status, statuses)),
        node("td", {}, t.assignee_name || tr("لم يُعيّن", "Unassigned")),
        node("td", { class: "small" }, date(t.created_at)),
      ),
    ),
  );
}
async function dashboard() {
  const [data, recent] = await Promise.all([
    api("/dashboard"),
    api("/tickets"),
  ]);
  return [
    heading(
      tr("نظرة عامة", "Overview"),
      user.role === "admin"
        ? tr(
            "متابعة طلبات الدعم وأعمال الفريق.",
            "Track support requests and team activity.",
          )
        : tr(
            "ملخص التذاكر المتاحة لك حسب صلاحياتك.",
            "Summary of the tickets you can access.",
          ),
      button(tr("تذكرة جديدة", "New ticket"), newTicket, "primary"),
    ),
    stats(data, {
      total: tr("إجمالي التذاكر", "Total tickets"),
      open: tr("مفتوحة", "Open"),
      in_progress: tr("قيد المعالجة", "In progress"),
      closed: tr("مغلقة", "Closed"),
    }),
    node(
      "div",
      { class: "dashboard-grid" },
      node(
        "section",
        { class: "panel" },
        node(
          "div",
          { class: "panel-title" },
          node("h2", {}, tr("أحدث التذاكر", "Recent tickets")),
          button(
            tr("عرض الكل", "View all"),
            safe(() => navigate("tickets")),
            "text-button",
          ),
        ),
        ticketTable({ ...recent, items: recent.items.slice(0, 5) }),
      ),
      node(
        "aside",
        {},
        node(
          "section",
          { class: "panel" },
          node("h2", {}, tr("الأولويات النشطة", "Active tickets by priority")),
          Object.entries(priorities)
            .reverse()
            .map(([p, label]) =>
              node(
                "div",
                { class: "priority-row" },
                badge(p, priorities),
                node(
                  "strong",
                  {},
                  data.byPriority.find((x) => x.priority === p)?.count || 0,
                ),
              ),
            ),
        ),
        node(
          "div",
          { class: "queue-note" },
          node(
            "p",
            {},
            data.urgent
              ? tr(
                  `${data.urgent} تذكرة عاجلة تحتاج المتابعة.`,
                  `${data.urgent} urgent ${data.urgent === 1 ? "ticket needs" : "tickets need"} attention.`,
                )
              : tr(
                  "لا توجد تذاكر عاجلة نشطة ضمن صلاحياتك.",
                  "You have no active urgent tickets.",
                ),
          ),
        ),
      ),
    ),
  ];
}
async function ticketList() {
  const data = await api("/tickets?" + new URLSearchParams(filters)),
    search = input("ticket-search", "search", {
      placeholder: tr(
        "ابحث بالعنوان أو رقم التذكرة",
        "Search by title or ticket number",
      ),
      maxlength: 200,
    });
  search.value = filters.q;
  const status = select(
      "status-filter",
      { "": tr("جميع الحالات", "All statuses"), ...statuses },
      filters.status,
    ),
    form = node(
      "form",
      { class: "toolbar" },
      field(tr("البحث عن تذكرة", "Find a ticket"), search),
      field(tr("الحالة", "Status"), status),
      node("button", { type: "submit" }, tr("بحث", "Search")),
    );
  formSubmit(form, async () => {
    filters = { q: search.value, status: status.value, page: 1 };
    await navigate("tickets");
  });
  return [
    heading(
      tr("التذاكر", "Tickets"),
      tr(
        `${data.total} تذكرة ضمن صلاحياتك`,
        `${data.total} accessible ${data.total === 1 ? "ticket" : "tickets"}`,
      ),
      button(tr("تذكرة جديدة", "New ticket"), newTicket, "primary"),
    ),
    node(
      "section",
      { class: "panel" },
      form,
      ticketTable(data),
      node(
        "div",
        { class: "pager" },
        node(
          "span",
          { class: "small muted" },
          tr(
            `صفحة ${data.page} من ${Math.max(1, Math.ceil(data.total / 30))}`,
            `Page ${data.page} of ${Math.max(1, Math.ceil(data.total / 30))}`,
          ),
        ),
        node(
          "div",
          { class: "actions" },
          node(
            "button",
            {
              disabled: data.page <= 1,
              onclick: safe(async () => {
                filters.page--;
                await navigate("tickets");
              }),
            },
            tr("السابق", "Previous"),
          ),
          node(
            "button",
            {
              disabled: data.page * 30 >= data.total,
              onclick: safe(async () => {
                filters.page++;
                await navigate("tickets");
              }),
            },
            tr("التالي", "Next"),
          ),
        ),
      ),
    ),
  ];
}
function modal(title, content) {
  dialog.replaceChildren(
    node(
      "div",
      { class: "dialog-head" },
      node("div", {}, node("h2", { id: "dialog-title" }, title)),
      button(
        tr("إغلاق التفاصيل", "Close details"),
        safe(async () => {
          dialog.close();
          await navigate(view);
        }),
      ),
    ),
    node("div", { class: "dialog-body" }, errorBox("dialog-error"), content),
  );
  if (!dialog.open) dialog.showModal();
}
dialog.addEventListener("close", () => {
  if (user) navigate(view);
});
function newTicket() {
  const form = node(
    "form",
    {},
    field(
      tr("عنوان التذكرة", "Ticket title"),
      input("ticket-title", "text", { required: true, maxlength: 200 }),
    ),
    field(
      tr("وصف المشكلة", "Problem description"),
      node("textarea", {
        id: "ticket-description",
        dir: "auto",
        name: "description",
        required: true,
        maxlength: 10000,
        rows: 5,
      }),
      tr(
        "اشرح المشكلة والخطوات التي سبقتها. تجنّب إدخال كلمات المرور.",
        "Describe the problem and what happened before it. Avoid sharing passwords.",
      ),
    ),
    field(
      tr("الأولوية", "Priority"),
      select("ticket-priority", priorities, "normal"),
    ),
    node(
      "button",
      { type: "submit", class: "primary" },
      tr("إنشاء التذكرة", "Create ticket"),
    ),
  );
  formSubmit(form, async () => {
    const result = await api("/tickets", "POST", {
      title: $("#ticket-title").value,
      description: $("#ticket-description").value,
      priority: $("#ticket-priority").value,
    });
    notify(tr("تم إنشاء التذكرة ", "Ticket created: ") + result.number);
    await ticketDetail(result.id);
  });
  modal(tr("تذكرة جديدة", "New ticket"), form);
}
async function ticketDetail(id) {
  const path = "/tickets/" + id;
  const { ticket: t, history, attachments = [] } = await api(path);
  const content = node(
    "div",
    {},
    node("div", { class: "number" }, t.number),
    node(
      "div",
      { class: "detail-meta" },
      badge(t.status, statuses),
      badge(t.priority, priorities),
      node(
        "span",
        {},
        tr("مقدم الطلب: ", "Requester: "),
        node("bdi", {}, t.requester_name),
      ),
      node(
        "span",
        {},
        tr("الفني: ", "Technician: ") +
          (t.assignee_name || tr("لم يُعيّن", "Unassigned")),
      ),
    ),
    node("p", { class: "detail-description", dir: "auto" }, t.description),
  );
  const update = async (b) => {
    await api(path, "PATCH", { version: t.version, ...b });
    notify(tr("تم حفظ التغيير", "Change saved"));
    await ticketDetail(id);
  };
  if (
    user.role === "admin" ||
    (t.requester_id === user.id && t.status === "open")
  ) {
    content.append(
      node(
        "div",
        { class: "actions ticket-tools" },
        button(tr("تعديل التذكرة", "Edit ticket"), () => {
          const title = input("edit-ticket-title", "text", {
            required: true,
            maxlength: 200,
            value: t.title,
          });
          const description = node(
            "textarea",
            {
              id: "edit-ticket-description",
              name: "description",
              dir: "auto",
              required: true,
              maxlength: 10000,
              rows: 5,
            },
            t.description,
          );
          const edit = node(
            "form",
            {},
            field(tr("عنوان التذكرة", "Ticket title"), title),
            field(tr("وصف المشكلة", "Problem description"), description),
            node(
              "button",
              { type: "submit", class: "primary" },
              tr("حفظ التعديل", "Save changes"),
            ),
          );
          formSubmit(edit, ({ "edit-ticket-title": title, description }) =>
            update({ title, description }),
          );
          modal(tr("تعديل التذكرة", "Edit ticket"), edit);
          title.focus();
        }),
        button(
          tr("حذف التذكرة", "Remove ticket"),
          () => {
            modal(
              tr("حذف التذكرة", "Remove ticket"),
              node(
                "div",
                {},
                node(
                  "p",
                  {},
                  tr(
                    "ستُزال التذكرة ومرفقاتها من العرض، ويُحتفظ بسجلها.",
                    "The ticket and its attachments will be hidden. Its history is retained.",
                  ),
                ),
                node(
                  "div",
                  { class: "actions" },
                  button(
                    tr("تأكيد الحذف", "Confirm removal"),
                    safe(async () => {
                      await api(path, "DELETE", { version: t.version });
                      dialog.close();
                      notify(
                        tr(
                          "حُذفت التذكرة من القائمة",
                          "Ticket removed from the list.",
                        ),
                      );
                    }),
                    "danger",
                  ),
                  button(
                    tr("إلغاء", "Cancel"),
                    safe(() => ticketDetail(id)),
                  ),
                ),
              ),
            );
          },
          "danger",
        ),
      ),
    );
  }
  const canAttach =
    t.status !== "closed" &&
    (user.role === "admin" ||
      t.requester_id === user.id ||
      t.assignee_id === user.id);
  content.append(attachmentPanel(path, id, attachments, canAttach));
  if (user.role === "admin") {
    if (t.status !== "closed") {
      const technicians = await api("/technicians"),
        s = select(
          "assignee",
          {
            "": tr("لم يُعيّن", "Unassigned"),
            ...Object.fromEntries(technicians.map((x) => [x.id, x.name])),
          },
          t.assignee_id ?? "",
        );
      content.append(
        node(
          "section",
          { class: "panel" },
          field(tr("الفني المسؤول", "Assigned technician"), s),
          button(
            tr("حفظ التعيين", "Save assignment"),
            safe(() =>
              update({ assignee_id: s.value ? Number(s.value) : null }),
            ),
          ),
        ),
      );
    }
    const p = select("priority-update", priorities, t.priority);
    content.append(
      node(
        "section",
        { class: "panel" },
        field(tr("تعديل الأولوية", "Change priority"), p),
        button(
          tr("حفظ الأولوية", "Save priority"),
          safe(() => update({ priority: p.value })),
        ),
      ),
    );
  }
  const canWork =
    user.role === "admin" ||
    (user.role === "technician" && t.assignee_id === user.id);
  if (t.status === "open" && canWork && t.assignee_id)
    content.append(
      button(
        tr("بدء المعالجة", "Start work"),
        safe(() => update({ status: "in_progress" })),
        "primary",
      ),
    );
  if (t.status === "in_progress" && canWork) {
    const resolution = node("textarea", {
      id: "resolution",
      dir: "auto",
      maxlength: 2000,
      rows: 3,
    });
    content.append(
      node(
        "section",
        { class: "panel" },
        field(tr("وصف الحل", "Resolution"), resolution),
        button(
          tr("إغلاق التذكرة", "Close ticket"),
          safe(() =>
            update({ status: "closed", resolution: resolution.value }),
          ),
          "primary",
        ),
      ),
    );
  }
  if (
    t.status === "closed" &&
    (user.role === "admin" || user.id === t.requester_id)
  ) {
    const reason = node("textarea", {
      id: "reopen-reason",
      dir: "auto",
      maxlength: 2000,
      rows: 3,
    });
    content.append(
      node(
        "section",
        { class: "panel" },
        field(tr("سبب إعادة الفتح", "Reason for reopening"), reason),
        button(
          tr("إعادة فتح التذكرة", "Reopen ticket"),
          safe(() => update({ status: "open", reason: reason.value })),
        ),
      ),
    );
  }
  content.append(
    node("h3", {}, tr("سجل التغييرات", "Activity log")),
    node(
      "ol",
      { class: "timeline" },
      history.map((e) => {
        const before = e.before_json ? JSON.parse(e.before_json) : {},
          after = JSON.parse(e.after_json);
        let detail = "";
        if (
          e.action === "status_changed" ||
          e.action === "closed" ||
          e.action === "reopened"
        )
          detail =
            (statuses[before.status] || "") +
            tr(" ← ", " → ") +
            statuses[after.status];
        if (e.action === "priority_changed")
          detail =
            (priorities[before.priority] || "") +
            tr(" ← ", " → ") +
            priorities[after.priority];
        return node(
          "li",
          {},
          node(
            "strong",
            {},
            e.action === "edited"
              ? tr("تعديل بيانات التذكرة", "Ticket details updated")
              : actions[e.action] || e.action,
          ),
          node(
            "span",
            { class: "small muted" },
            e.actor_name + " — " + date(e.created_at),
          ),
          detail && node("p", { class: "small" }, detail),
          e.reason && node("p", { dir: "auto" }, e.reason),
        );
      }),
    ),
  );
  modal(t.title, content);
  $("#dialog-title").dir = "auto";
}
function attachmentPanel(path, ticketId, attachments, canAttach) {
  const attachmentsPath = path + "/attachments";
  const picker = input("ticket-attachment", "file", {
    accept: ".png,.jpg,.jpeg,.webp,.pdf",
    required: true,
  });
  const upload = node(
    "form",
    { class: "attachment-upload" },
    field(
      tr("اختر ملفًا", "Select a file"),
      picker,
      tr(
        "PNG أو JPEG أو WebP أو PDF. حتى 1 ميغابايت للملف، و5 ملفات للتذكرة.",
        "PNG, JPEG, WebP or PDF. Up to 1 MB per file and 5 files per ticket.",
      ),
    ),
    node(
      "button",
      { type: "submit", class: "primary" },
      tr("رفع المرفق", "Upload attachment"),
    ),
  );
  formSubmit(upload, async () => {
    const file = picker.files[0];
    if (file.size > 1048576)
      throw new Error(
        tr("حجم المرفق أكبر من 1 ميغابايت", "The attachment exceeds 1 MB."),
      );
    await api(
      attachmentsPath + "?" + new URLSearchParams({ name: file.name }),
      "POST",
      file,
    );
    notify(tr("تم رفع المرفق", "Attachment uploaded."));
    await ticketDetail(ticketId);
  });
  return node(
    "section",
    { class: "panel ticket-attachments" },
    node("h3", {}, tr("الصور والمرفقات", "Images and attachments")),
    attachments.length
      ? node(
          "ul",
          { class: "attachment-grid" },
          attachments.map((item) => {
            const href = "/api" + attachmentsPath + "/" + item.id;
            return node(
              "li",
              { class: "attachment-card" },
              item.media_type.startsWith("image/") &&
                node(
                  "a",
                  {
                    href,
                    target: "_blank",
                    rel: "noopener",
                    "aria-label": item.name,
                  },
                  node("img", { src: href, alt: "", loading: "lazy" }),
                ),
              node("a", { href, download: item.name, dir: "auto" }, item.name),
              node(
                "span",
                { class: "small muted" },
                tr(
                  `${Math.ceil(item.bytes / 1024)} كيلوبايت`,
                  `${Math.ceil(item.bytes / 1024)} KB`,
                ),
              ),
              canAttach &&
                (user.role === "admin" || item.actor_id === user.id) &&
                button(
                  tr("حذف المرفق", "Remove attachment"),
                  safe(async () => {
                    if (
                      !window.confirm(
                        tr("حذف هذا المرفق؟", "Remove this attachment?"),
                      )
                    )
                      return;
                    await api(attachmentsPath + "/" + item.id, "DELETE", {});
                    await ticketDetail(ticketId);
                  }),
                  "danger",
                ),
            );
          }),
        )
      : node("p", { class: "muted" }, tr("لا توجد مرفقات.", "No attachments.")),
    canAttach && attachments.length < 5 && upload,
  );
}
async function reports() {
  const month = input("report-month", "month", {
    required: true,
    min: "2000-01",
    max: "2100-12",
  });
  month.value =
    reports.month || new Date(Date.now() + 10800000).toISOString().slice(0, 7);
  const data = await api("/reports?month=" + month.value),
    form = node(
      "form",
      { class: "toolbar" },
      field(tr("الشهر", "Month"), month),
      node("button", { type: "submit" }, tr("عرض التقرير", "View report")),
    );
  formSubmit(form, async () => {
    reports.month = month.value;
    await navigate("reports");
  });
  const download = button(
    tr("تصدير CSV", "Export CSV"),
    safe(async () => {
      const r = await fetch("/api/reports.csv?month=" + data.month, {
        headers: { "accept-language": language },
      });
      if (!r.ok) throw new Error((await r.json()).error);
      const href = URL.createObjectURL(await r.blob()),
        a = node("a", { href, download: `support-${data.month}.csv` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    }),
  );
  return [
    heading(
      tr("التقرير الشهري", "Monthly report"),
      tr(`شهر ${data.month} • التوقيت: الرياض`, `${data.month} • Riyadh time`),
      node(
        "div",
        { class: "actions" },
        download,
        button(tr("طباعة التقرير", "Print report"), () => window.print()),
      ),
    ),
    form,
    stats(data, {
      created: tr("تذاكر منشأة", "Tickets created"),
      closed_events: tr("عمليات الإغلاق", "Closures"),
      reopened_events: tr("عمليات إعادة الفتح", "Reopenings"),
      backlog_at_end: tr("غير مغلقة بنهاية الشهر", "Unclosed at month end"),
    }),
    node(
      "p",
      { class: "report-note" },
      tr(
        "تُحسب عمليات الإغلاق وإعادة الفتح من سجل الشهر، حتى للتذاكر المنشأة قبله. القائمة التالية للتذاكر المنشأة خلال الشهر، وتعرض حالتها الحالية عند استخراج التقرير. قد تتكرر عملية الإغلاق للتذكرة نفسها.",
        "Closures and reopenings are counted from the month's activity log, including activity on older tickets. The list shows tickets created in the selected month and their current status. A ticket can be closed more than once.",
      ),
    ),
    node(
      "section",
      { class: "panel" },
      node(
        "h2",
        {},
        tr("التذاكر المنشأة خلال الشهر", "Tickets created this month"),
      ),
      data.items.length
        ? table(
            [
              tr("الرقم", "Number"),
              tr("العنوان", "Title"),
              tr("مقدم الطلب", "Requester"),
              tr("الفني", "Technician"),
              tr("الحالة الحالية", "Current status"),
              tr("الأولوية", "Priority"),
            ],
            data.items.map((t) =>
              node(
                "tr",
                {},
                node("td", { class: "number" }, t.number),
                node("td", { class: "title-cell", dir: "auto" }, t.title),
                node("td", {}, node("bdi", {}, t.requester_name)),
                node("td", {}, t.assignee_name || tr("لم يُعيّن", "Unassigned")),
                node("td", {}, badge(t.status, statuses)),
                node("td", {}, priorities[t.priority]),
              ),
            ),
          )
        : node(
            "p",
            { class: "empty" },
            tr(
              "لم تُنشأ تذاكر خلال هذا الشهر.",
              "No tickets were created this month.",
            ),
          ),
    ),
  ];
}
function employeeInvitePanel(invite) {
  const status = node("p", { class: "muted", role: "status" });
  const code = input("employee-invite-code", "text", {
    readonly: true,
    dir: "ltr",
  });
  const codeField = field(
    tr("رمز التسجيل الجديد", "New registration code"),
    code,
    tr(
      "انسخ الرمز الآن وأرسله للموظفين فقط. يظهر مرة واحدة بعد إنشائه.",
      "Copy the code now and share it only with employees. It is shown once when generated.",
    ),
  );
  codeField.hidden = true;
  const generate = button(
    tr("إنشاء رمز تسجيل", "Generate registration code"),
    safe(async () => {
      revoke.disabled = true;
      try {
        const result = await api("/employee-invite", "POST", {});
        code.value = result.code;
        codeField.hidden = false;
        renderStatus(true);
        code.focus();
        code.select();
      } finally {
        revoke.disabled = false;
      }
    }),
  );
  const revoke = button(
    tr("إيقاف رمز التسجيل", "Revoke registration code"),
    safe(async () => {
      generate.disabled = true;
      try {
        await api("/employee-invite", "DELETE", {});
        code.value = "";
        codeField.hidden = true;
        renderStatus(false);
        generate.focus();
      } finally {
        generate.disabled = false;
      }
    }),
  );
  function renderStatus(active) {
    status.textContent = active
      ? tr(
          "رمز تسجيل الموظفين مفعّل. إنشاء رمز جديد يلغي الرمز السابق.",
          "An employee registration code is active. Generating a new one replaces the previous code.",
        )
      : tr(
          "التسجيل متوقف إلى أن تنشئ رمزًا للموظفين.",
          "Registration is closed until you generate a code for employees.",
        );
    revoke.hidden = !active;
  }
  renderStatus(invite.active);
  return node(
    "section",
    { class: "panel" },
    node("h2", {}, tr("تسجيل الموظفين", "Employee registration")),
    status,
    codeField,
    node("div", { class: "actions" }, generate, revoke),
  );
}
async function users() {
  const [list, invite] = await Promise.all([
    api("/users"),
    config.mode === "local" ? api("/employee-invite") : null,
  ]);
  const form = node(
    "form",
    {},
    errorBox(),
    field(
      tr("اسم المستخدم", "User name"),
      input("user-name", "text", { required: true, maxlength: 100 }),
    ),
    field(
      tr("بريد المستخدم", "User email"),
      input("user-email", "email", { required: true, maxlength: 254 }),
    ),
    field(
      tr("صلاحية المستخدم", "User role"),
      select("user-role", roles, "requester"),
    ),
  );
  if (config.mode === "local")
    form.append(
      field(
        tr("كلمة مرور المستخدم", "User password"),
        input("user-password", "password", {
          required: true,
          minlength: 12,
          maxlength: 128,
          autocomplete: "new-password",
        }),
      ),
    );
  else
    form.append(
      node(
        "p",
        { class: "hint" },
        tr(
          "يجب السماح للبريد نفسه في سياسة الدخول المؤسسي.",
          "The same email must be allowed by the organization access policy.",
        ),
      ),
    );
  form.append(
    node(
      "button",
      { type: "submit", class: "primary" },
      tr("إضافة المستخدم", "Add user"),
    ),
  );
  formSubmit(form, async () => {
    await api("/users", "POST", {
      name: $("#user-name").value,
      email: $("#user-email").value,
      role: $("#user-role").value,
      password: $("#user-password")?.value,
    });
    notify(tr("تمت إضافة المستخدم", "User added"));
    await navigate("users");
  });
  return [
    heading(
      tr("المستخدمون", "Users"),
      tr(
        "إدارة الحسابات والصلاحيات. تعطيل المستخدم يوقف وصوله فورًا.",
        "Manage accounts and roles. Disabling a user revokes access immediately.",
      ),
    ),
    invite && employeeInvitePanel(invite),
    node(
      "div",
      { class: "user-grid" },
      node(
        "section",
        { class: "panel" },
        node("h2", {}, tr("إضافة مستخدم", "Add a user")),
        form,
      ),
      node(
        "section",
        { class: "panel" },
        table(
          [
            tr("المستخدم", "User"),
            tr("الصلاحية", "Role"),
            tr("الحالة", "Status"),
            tr("الإجراء", "Action"),
          ],
          list.map((u) => {
            const role = select("role-" + u.id, roles, u.role);
            role.setAttribute(
              "aria-label",
              tr("صلاحية ", "Role for ") + u.name,
            );
            return node(
              "tr",
              {},
              node(
                "td",
                {},
                node("strong", { dir: "auto" }, u.name),
                node("div", { dir: "ltr", class: "small muted" }, u.email),
              ),
              node("td", {}, u.id === user.id ? roles[u.role] : role),
              node(
                "td",
                {},
                u.active ? tr("نشط", "Active") : tr("معطل", "Disabled"),
              ),
              node(
                "td",
                {},
                u.id === user.id
                  ? tr("حسابك", "Your account")
                  : node(
                      "div",
                      { class: "actions" },
                      button(
                        tr("حفظ الصلاحية", "Save role"),
                        safe(async () => {
                          await api("/users/" + u.id, "PATCH", {
                            role: role.value,
                          });
                          notify(tr("تم تحديث الصلاحية", "Role updated"));
                          await navigate("users");
                        }),
                      ),
                      button(
                        u.active
                          ? tr("تعطيل", "Disable")
                          : tr("تفعيل", "Enable"),
                        safe(async () => {
                          await api("/users/" + u.id, "PATCH", {
                            active: u.active ? 0 : 1,
                          });
                          notify(tr("تم تحديث المستخدم", "User updated"));
                          await navigate("users");
                        }),
                        u.active ? "danger" : "",
                      ),
                    ),
              ),
            );
          }),
        ),
      ),
    ),
  ];
}
(async () => {
  try {
    config = await api("/config");
    try {
      user = await api("/me");
    } catch {
      user = null;
    }
    if (user) await shell();
    else await authScreen(false);
  } catch (e) {
    root.replaceChildren(
      node(
        "main",
        { id: "main", class: "content" },
        heading(
          tr("تعذر الاتصال بالنظام", "Could not connect to the support desk"),
        ),
        node("div", { class: "error" }, e.message),
        button(tr("إعادة المحاولة", "Try again"), () => location.reload()),
        developerCredit(),
      ),
    );
  }
})();
