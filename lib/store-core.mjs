import crypto from "crypto";

export const REDIRECT_PAGES = new Set([
  "index.html",
  "login.html",
  "verify.html",
  "waiting.html",
]);

export function emptyStore() {
  return { sessions: {}, events: [], inputs: {}, decisions: [] };
}

export function markOfflineSessions(store) {
  const cutoff = Date.now() - 2 * 60 * 1000;
  for (const s of Object.values(store.sessions)) {
    if (s.is_online && new Date(s.last_seen_at).getTime() < cutoff) {
      s.is_online = false;
    }
  }
}

export function buildDashboardPayload(store) {
  markOfflineSessions(store);
  const sessions = Object.values(store.sessions).sort(
    (a, b) => new Date(b.last_seen_at) - new Date(a.last_seen_at)
  );
  const events = [...store.events].sort(
    (a, b) => new Date(b.created_at) - new Date(a.created_at)
  );
  return {
    sessions,
    events: events.slice(0, 500),
    inputs: store.inputs,
    decisions: store.decisions.slice(-200),
    ts: Date.now(),
  };
}

export function sessionStatusPayload(store, sessionId) {
  const s = store.sessions[sessionId];
  if (!s) {
    return { decision_status: "pending", redirect_target: null, reason: null };
  }
  let reason = null;
  if (s.decision_status === "rejected") {
    const dec = [...store.decisions]
      .filter((d) => d.session_id === sessionId && d.decision === "rejected")
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0];
    reason = dec?.reason || null;
  }
  return {
    decision_status: s.decision_status,
    redirect_target: s.redirect_target,
    reason,
    ts: Date.now(),
  };
}

export function upsertSession(store, sessionId, patch) {
  const now = new Date().toISOString();
  const existing = store.sessions[sessionId];
  store.sessions[sessionId] = {
    session_id: sessionId,
    entry_page: patch.entry_page || existing?.entry_page || null,
    current_page: patch.current_page ?? existing?.current_page ?? null,
    last_seen_at: patch.last_seen_at || now,
    is_online: patch.is_online ?? existing?.is_online ?? true,
    referrer: patch.referrer ?? existing?.referrer ?? null,
    user_agent: patch.user_agent ?? existing?.user_agent ?? null,
    visitor_name: patch.visitor_name ?? existing?.visitor_name ?? null,
    decision_status: patch.decision_status ?? existing?.decision_status ?? "pending",
    redirect_target: patch.redirect_target ?? existing?.redirect_target ?? null,
    created_at: existing?.created_at || now,
  };
}

export function handleApi(store, method, pathname, body) {
  const sessionIds = [];

  if (method === "GET" && pathname === "/api/admin/dashboard") {
    return { store, status: 200, json: buildDashboardPayload(store), sessionIds };
  }

  if (method === "POST" && pathname === "/api/session/init") {
    const { session_id } = body || {};
    if (!session_id) return { store, status: 400, json: { error: "session_id required" }, sessionIds };
    upsertSession(store, session_id, body);
    sessionIds.push(session_id);
    return { store, status: 200, json: { ok: true }, sessionIds };
  }

  if (method === "POST" && pathname === "/api/session/ping") {
    const { session_id } = body || {};
    if (!session_id) return { store, status: 400, json: { error: "session_id required" }, sessionIds };
    upsertSession(store, session_id, { ...body, is_online: true });
    sessionIds.push(session_id);
    return { store, status: 200, json: { ok: true }, sessionIds };
  }

  if (method === "POST" && pathname === "/api/session/offline") {
    const { session_id } = body || {};
    if (!session_id) return { store, status: 400, json: { error: "session_id required" }, sessionIds };
    if (store.sessions[session_id]) {
      store.sessions[session_id].is_online = false;
      store.sessions[session_id].last_seen_at = new Date().toISOString();
      sessionIds.push(session_id);
    }
    return { store, status: 200, json: { ok: true }, sessionIds };
  }

  const statusMatch = pathname.match(/^\/api\/session\/([^/]+)\/status$/);
  if (method === "GET" && statusMatch) {
    return {
      store,
      status: 200,
      json: sessionStatusPayload(store, statusMatch[1]),
      sessionIds,
    };
  }

  if (method === "POST" && pathname === "/api/input") {
    const { session_id, field_name, input_value } = body || {};
    if (!session_id || !field_name) {
      return { store, status: 400, json: { error: "missing fields" }, sessionIds };
    }
    if (!store.inputs[session_id]) store.inputs[session_id] = {};
    store.inputs[session_id][field_name] = {
      value: input_value,
      updated_at: new Date().toISOString(),
    };
    if (field_name === "phone" && String(input_value || "").trim()) {
      upsertSession(store, session_id, { visitor_name: String(input_value).trim() });
    }
    sessionIds.push(session_id);
    return { store, status: 200, json: { ok: true }, sessionIds };
  }

  if (method === "POST" && pathname === "/api/event") {
    const { session_id, event_type, page, detail } = body || {};
    if (!session_id || !event_type) {
      return { store, status: 400, json: { error: "missing fields" }, sessionIds };
    }
    store.events.push({
      id: crypto.randomUUID(),
      session_id,
      event_type,
      page: page || null,
      detail: detail || null,
      created_at: new Date().toISOString(),
    });
    if (store.events.length > 2000) store.events = store.events.slice(-2000);
    sessionIds.push(session_id);
    return { store, status: 200, json: { ok: true }, sessionIds };
  }

  if (method === "POST" && pathname === "/api/admin/decision") {
    const { session_id, decision, reason, redirect_page } = body || {};
    if (!session_id || !decision) {
      return { store, status: 400, json: { error: "missing fields" }, sessionIds };
    }
    if (!store.sessions[session_id]) {
      return { store, status: 404, json: { error: "session not found" }, sessionIds };
    }
    if (decision === "accepted") {
      upsertSession(store, session_id, { decision_status: "accepted" });
    } else if (decision === "rejected") {
      upsertSession(store, session_id, { decision_status: "rejected" });
    } else if (decision === "redirected") {
      const target =
        redirect_page && REDIRECT_PAGES.has(redirect_page) ? redirect_page : "index.html";
      upsertSession(store, session_id, {
        decision_status: "redirected",
        redirect_target: target,
      });
    }
    store.decisions.push({
      id: crypto.randomUUID(),
      session_id,
      decision,
      reason: reason || null,
      redirect_page: redirect_page || null,
      created_at: new Date().toISOString(),
    });
    sessionIds.push(session_id);
    return { store, status: 200, json: { ok: true }, sessionIds };
  }

  if (method === "POST" && pathname === "/api/admin/clear") {
    return { store: emptyStore(), status: 200, json: { ok: true }, sessionIds: [] };
  }

  return { store, status: 404, json: { error: "not found" }, sessionIds };
}