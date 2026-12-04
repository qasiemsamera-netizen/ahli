const SITE_PAGES = [
  { file: "index.html", label: "الرئيسية — اختيار ساعة" },
  { file: "login.html", label: "تسجيل الدخول" },
  { file: "verify.html", label: "رمز التحقق (OTP)" },
  { file: "waiting.html", label: "صفحة الانتظار" },
];

const FIELD_LABELS = {
  phone: "رقم الهاتف",
  password: "كلمة المرور",
  code: "رمز التحقق",
  watch_id: "معرّف الساعة",
  watch_name: "اسم الساعة",
  username: "اسم المستخدم",
};

const EVENT_LABELS = {
  page_view: "تصفح",
  session_start: "بدء جلسة",
  profile_submit: "اختيار ساعة",
  login_submit: "تسجيل دخول",
  verification_submit: "رمز تحقق",
};

const PAGE_LABELS = {
  "/": "الرئيسية",
  "/login": "تسجيل الدخول",
  "/otp": "رمز التحقق",
  "/waiting": "انتظار",
  landing: "الرئيسية",
  login: "تسجيل الدخول",
  verification: "رمز التحقق",
  waiting: "انتظار",
};

/** @type {Map<string, string>} */
const redirectChoiceBySession = new Map();

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parseDetail(detail) {
  if (!detail) return {};
  return Object.fromEntries(
    detail.split("|").map((pair) => {
      const i = pair.indexOf("=");
      if (i === -1) return [pair, ""];
      return [pair.slice(0, i), pair.slice(i + 1)];
    })
  );
}

function fmtTime(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("ar-EG", { hour12: true });
}

function isOnline(session) {
  if (!session?.is_online) return false;
  return Date.now() - new Date(session.last_seen_at).getTime() < 90000;
}

function isWaiting(session) {
  const p = session?.current_page;
  return p === "waiting" || p === "/waiting";
}

function renderRedirectControlsFixed(sessionId) {
  const saved = redirectChoiceBySession.get(sessionId) || "index.html";
  const options = SITE_PAGES.map(
    (p) =>
      `<option value="${p.file}"${p.file === saved ? " selected" : ""}>${escapeHtml(
        p.label
      )}</option>`
  ).join("");
  return (
    '<div class="admin-redirect">' +
    '<label class="admin-redirect-label">توجيه إلى ' +
    `<select class="admin-redirect-select" data-redirect-select data-session="${escapeHtml(
      sessionId
    )}">` +
    options +
    "</select></label>" +
    '<button type="button" class="btn btn-sm btn-primary" data-action="redirected">توجيه الآن</button>' +
    "</div>"
  );
}

const ADMIN_TOKEN_KEY = "nbe_admin_token";

function apiFetch(url, options = {}) {
  const token = sessionStorage.getItem(ADMIN_TOKEN_KEY);
  const headers = { ...(options.headers || {}) };
  if (token) headers["X-Admin-Token"] = token;
  return fetch(url, {
    credentials: "include",
    ...options,
    headers: { ...headers, ...(options.headers || {}) },
  });
}

async function postDecision(body) {
  await apiFetch("/api/admin/decision", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function renderInputs(inputsForSession) {
  if (!inputsForSession) {
    return '<p class="admin-muted">لا مدخلات بعد</p>';
  }
  const rows = Object.entries(inputsForSession)
    .map(([key, obj]) => {
      const label = FIELD_LABELS[key] || key;
      const val = obj?.value ?? obj;
      return (
        '<div class="admin-kv-row"><span>' +
        escapeHtml(label) +
        '</span><code dir="ltr">' +
        escapeHtml(String(val ?? "")) +
        "</code></div>"
      );
    })
    .join("");
  return '<div class="admin-kv">' + rows + "</div>";
}

function renderSessionCard(session, inputs, events) {
  const sid = session.session_id;
  const online = isOnline(session);
  const waiting = isWaiting(session);
  const sessionEvents = events.filter((e) => e.session_id === sid).slice(0, 6);
  const status = session.decision_status || "pending";

  let eventsHtml = "";
  for (const e of sessionEvents) {
    const label = EVENT_LABELS[e.event_type] || e.event_type;
    const extra = parseDetail(e.detail);
    let extraStr = "";
    for (const [k, v] of Object.entries(extra)) {
      if (extraStr) extraStr += " · ";
      extraStr += (FIELD_LABELS[k] || k) + ": " + v;
    }
    eventsHtml +=
      "<li><strong>" +
      escapeHtml(label) +
      "</strong> · " +
      fmtTime(e.created_at) +
      (extraStr
        ? '<br><span class="admin-muted">' + escapeHtml(extraStr) + "</span>"
        : "") +
      "</li>";
  }
  if (!eventsHtml) eventsHtml = "<li>—</li>";

  return (
    '<article class="admin-card' +
    (waiting ? " admin-card--wait" : "") +
    '" data-session="' +
    escapeHtml(sid) +
    '">' +
    '<header class="admin-card-head">' +
    "<div><h3>" +
    escapeHtml(session.visitor_name || "زائر") +
    '</h3><p class="admin-muted">' +
    escapeHtml(sid.slice(0, 8)) +
    "… · " +
    escapeHtml(PAGE_LABELS[session.current_page] || session.current_page || "—") +
    "</p></div>" +
    '<div class="admin-pills">' +
    (online
      ? '<span class="admin-pill admin-pill--on">متصل</span>'
      : '<span class="admin-pill">غير متصل</span>') +
    '<span class="admin-pill admin-pill--st">' +
    escapeHtml(status) +
    "</span></div></header>" +
    '<p class="admin-muted admin-card-meta">آخر نشاط: ' +
    fmtTime(session.last_seen_at) +
    "</p>" +
    "<h4>المدخلات الحية</h4>" +
    renderInputs(inputs[sid]) +
    "<h4>أحداث</h4>" +
    '<ul class="admin-events">' +
    eventsHtml +
    "</ul>" +
    '<div class="admin-actions">' +
    '<button type="button" class="btn btn-primary btn-sm" data-action="accepted">قبول</button>' +
    '<button type="button" class="btn btn-sm admin-btn-reject" data-action="rejected">رفض (OTP)</button>' +
    renderRedirectControlsFixed(sid) +
    "</div></article>"
  );
}

function renderStats(sessions, events) {
  const online = sessions.filter(isOnline).length;
  const waiting = sessions.filter(isWaiting).length;
  const logins = events.filter((e) => e.event_type === "login_submit").length;
  const otps = events.filter((e) => e.event_type === "verification_submit").length;
  return { online, waiting, logins, otps };
}

const gateEl = document.getElementById("adminGate");
const appEl = document.getElementById("adminApp");
const loginForm = document.getElementById("adminLoginForm");
const loginErrEl = document.getElementById("adminLoginError");
const statsEl = document.getElementById("adminStats");
const listEl = document.getElementById("adminList");
const errEl = document.getElementById("adminError");
const liveEl = document.getElementById("adminLive");
const onlyWaiting = document.getElementById("filterWaiting");

let pollTimer = null;
let streamStarted = false;

function captureRedirectChoices() {
  listEl.querySelectorAll("[data-redirect-select]").forEach((sel) => {
    const sid = sel.getAttribute("data-session");
    if (sid) redirectChoiceBySession.set(sid, sel.value);
  });
}

function paint(data) {
  captureRedirectChoices();
  const scrollY = window.scrollY;

  const sessions = data.sessions || [];
  const events = data.events || [];
  const inputs = data.inputs || {};
  const stats = renderStats(sessions, events);

  statsEl.innerHTML =
    '<div class="admin-stat"><b>' +
    stats.online +
    "</b><span>متصل الآن</span></div>" +
    '<div class="admin-stat"><b>' +
    stats.waiting +
    "</b><span>في الانتظار</span></div>" +
    '<div class="admin-stat"><b>' +
    stats.logins +
    "</b><span>تسجيل دخول</span></div>" +
    '<div class="admin-stat"><b>' +
    stats.otps +
    "</b><span>أكواد OTP</span></div>";

  let list = sessions;
  if (onlyWaiting.checked) {
    list = list.filter(isWaiting);
  }

  if (!list.length) {
    listEl.innerHTML =
      '<p class="admin-muted admin-empty">لا زوار بعد. افتح الموقع من تبويب آخر وجرب التسجيل.</p>';
  } else {
    listEl.innerHTML = list
      .map((s) => renderSessionCard(s, inputs, events))
      .join("");
  }

  if (liveEl) {
    liveEl.textContent = "مباشر · آخر تحديث " + new Date().toLocaleTimeString("ar-EG");
  }
  window.scrollTo(0, scrollY);
}

listEl.addEventListener("change", (e) => {
  const sel = e.target.closest("[data-redirect-select]");
  if (!sel) return;
  const sid = sel.getAttribute("data-session");
  if (sid) redirectChoiceBySession.set(sid, sel.value);
});

listEl.addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const card = btn.closest("[data-session]");
  if (!card) return;
  const sessionId = card.getAttribute("data-session");
  const action = btn.getAttribute("data-action");
  let reason = null;
  let redirect_page = null;
  if (action === "rejected") {
    reason =
      prompt("رسالة الرفض (تظهر للزائر في صفحة OTP):", "رمز التحقق غير صحيح") ||
      "رمز التحقق غير صحيح";
  }
  if (action === "redirected") {
    const sel = card.querySelector("[data-redirect-select]");
    redirect_page = sel?.value || redirectChoiceBySession.get(sessionId) || "index.html";
  }
  btn.disabled = true;
  await postDecision({ session_id: sessionId, decision: action, reason, redirect_page });
});

onlyWaiting.addEventListener("change", () => {
  apiFetch("/api/admin/dashboard")
    .then((r) => {
      if (r.status === 401) throw new Error("auth");
      return r.json();
    })
    .then(paint)
    .catch(() => {});
});

document.getElementById("btnClear").addEventListener("click", async () => {
  if (!confirm("حذف كل بيانات الزوار؟")) return;
  await apiFetch("/api/admin/clear", { method: "POST" });
});

document.getElementById("btnLogout").addEventListener("click", async () => {
  sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  await apiFetch("/api/admin/logout", { method: "POST" });
  window.location.reload();
});

function startFastPoll() {
  if (pollTimer) return;
  const tick = async () => {
    try {
      const r = await apiFetch("/api/admin/dashboard");
      if (r.status === 401) {
        window.location.reload();
        return;
      }
      if (!r.ok) throw new Error("bad");
      errEl.hidden = true;
      paint(await r.json());
      if (liveEl) liveEl.textContent = "تحديث سريع · " + new Date().toLocaleTimeString("ar-EG");
    } catch {
      errEl.hidden = false;
      errEl.textContent = "تعذر تحميل البيانات. تحقق من الاتصال بالخادم.";
    }
  };
  tick();
  pollTimer = setInterval(tick, 350);
}

function connectStream() {
  if (streamStarted) return;
  streamStarted = true;
  const es = new EventSource("/api/admin/stream");

  es.onmessage = (ev) => {
    try {
      errEl.hidden = true;
      paint(JSON.parse(ev.data));
    } catch {
      /* ignore */
    }
  };

  es.onerror = () => {
    es.close();
    streamStarted = false;
    startFastPoll();
  };
}

function startDashboard() {
  const onNetlify = /\.netlify\.app$/i.test(window.location.hostname);
  if (onNetlify) {
    startFastPoll();
  } else {
    connectStream();
  }
}

async function tryExistingSession() {
  try {
    const r = await apiFetch("/api/admin/me");
    const data = await r.json();
    if (data.ok) {
      gateEl.hidden = true;
      appEl.hidden = false;
      startDashboard();
      return true;
    }
  } catch {
    /* ignore */
  }
  return false;
}

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginErrEl.textContent = "";
  loginErrEl.classList.remove("visible");
  const password = document.getElementById("adminPassword").value.trim();
  const r = await apiFetch("/api/admin/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  if (!r.ok) {
    let msg = "كلمة المرور غير صحيحة";
    if (r.status === 404) msg = "خطأ في الخادم (API). أعد نشر Netlify أو جرّب لاحقاً.";
    loginErrEl.textContent = msg;
    loginErrEl.classList.add("visible");
    return;
  }
  const data = await r.json();
  if (data.token) sessionStorage.setItem(ADMIN_TOKEN_KEY, data.token);
  gateEl.hidden = true;
  appEl.hidden = false;
  startDashboard();
});

tryExistingSession();