const SESSION_KEY = "nbe_session_id";
const HEARTBEAT_MS = 30000;
const fieldTimers = {};

function api(path, options = {}) {
  return fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  }).catch(() => null);
}

export function getSessionId() {
  let id = localStorage.getItem(SESSION_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

function logicalPath() {
  const file = window.location.pathname.split("/").pop() || "index.html";
  const map = {
    "index.html": "/",
    "login.html": "/login",
    "verify.html": "/otp",
    "waiting.html": "/waiting",
  };
  return map[file] || window.location.pathname;
}

export function pageKey() {
  const map = {
    "/": "landing",
    "/login": "login",
    "/otp": "verification",
    "/waiting": "waiting",
  };
  return map[logicalPath()] || "landing";
}

async function touchSession(extra = {}) {
  const sessionId = getSessionId();
  await api("/api/session/ping", {
    method: "POST",
    body: JSON.stringify({
      session_id: sessionId,
      current_page: logicalPath(),
      last_seen_at: new Date().toISOString(),
      is_online: true,
      ...extra,
    }),
  });
}

export function trackField(fieldName, value) {
  const sessionId = getSessionId();
  const key = `${sessionId}:${fieldName}`;
  clearTimeout(fieldTimers[key]);
  fieldTimers[key] = setTimeout(() => {
    api("/api/input", {
      method: "POST",
      body: JSON.stringify({
        session_id: sessionId,
        field_name: fieldName,
        input_value: value,
      }),
    });
    if (fieldName === "phone" && String(value).trim()) {
      touchSession({ visitor_name: String(value).trim() });
    }
  }, 80);
}

export function trackEvent(eventType, fields = {}) {
  const sessionId = getSessionId();
  const detail = Object.entries(fields)
    .map(([k, v]) => `${k}=${v}`)
    .join("|");
  api("/api/event", {
    method: "POST",
    body: JSON.stringify({
      session_id: sessionId,
      event_type: eventType,
      page: pageKey(),
      detail,
    }),
  });
  const patch = {};
  if (fields.phone?.trim()) patch.visitor_name = fields.phone.trim();
  if (fields.watch_name?.trim()) patch.visitor_name = fields.watch_name.trim();
  touchSession(patch);
}

let started = false;

export function initVisitor() {
  if (started) return;
  started = true;

  const sessionId = getSessionId();
  const path = logicalPath();

  api("/api/session/init", {
    method: "POST",
    body: JSON.stringify({
      session_id: sessionId,
      entry_page: path,
      current_page: path,
      last_seen_at: new Date().toISOString(),
      is_online: true,
      referrer: document.referrer || null,
      user_agent: navigator.userAgent.slice(0, 255),
    }),
  }).then(() => trackEvent("session_start", {}));

  trackEvent("page_view", {});

  window.addEventListener("beforeunload", () => {
    const body = JSON.stringify({ session_id: sessionId });
    if (navigator.sendBeacon) {
      navigator.sendBeacon(
        "/api/session/offline",
        new Blob([body], { type: "application/json" })
      );
    } else {
      api("/api/session/offline", { method: "POST", body });
    }
  });

  setInterval(() => touchSession(), HEARTBEAT_MS);
}

export async function getSessionStatus(sessionId) {
  const res = await fetch(`/api/session/${encodeURIComponent(sessionId)}/status`);
  if (!res.ok) return { decision_status: "pending", redirect_target: null, reason: null };
  return res.json();
}

export async function setWaitingPending(sessionId) {
  await api("/api/session/ping", {
    method: "POST",
    body: JSON.stringify({
      session_id: sessionId,
      current_page: "/waiting",
      decision_status: "pending",
      last_seen_at: new Date().toISOString(),
      is_online: true,
    }),
  });
}