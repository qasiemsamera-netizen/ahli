import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import {
  adminSetCookieHeader,
  getAdminTokenFromCookies,
  passwordMatches,
  verifyAdminToken,
} from "./lib/auth.mjs";
import { buildDashboardPayload, handleApi, sessionStatusPayload } from "./lib/store-core.mjs";
import { loadStore, saveStore } from "./lib/persistence-local.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;
const PORT = process.env.PORT || 3780;

const app = express();
app.use(express.json({ limit: "512kb" }));

const adminSseClients = new Set();
const sessionSseClients = new Map();

function pushSse(res, data) {
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

function broadcastAdmin(store) {
  const payload = buildDashboardPayload(store);
  for (const res of adminSseClients) {
    try {
      pushSse(res, payload);
    } catch {
      adminSseClients.delete(res);
    }
  }
}

function notifySession(store, sessionId) {
  const payload = sessionStatusPayload(store, sessionId);
  const set = sessionSseClients.get(sessionId);
  if (!set) return;
  for (const res of set) {
    try {
      pushSse(res, payload);
    } catch {
      set.delete(res);
    }
  }
}

function commit(store, sessionIds = []) {
  saveStore(store);
  broadcastAdmin(store);
  for (const id of [...new Set(sessionIds.filter(Boolean))]) {
    notifySession(store, id);
  }
}

function requireAdmin(req, res) {
  const token = getAdminTokenFromCookies(req.headers.cookie);
  if (!verifyAdminToken(token)) {
    res.status(401).json({ error: "unauthorized" });
    return false;
  }
  return true;
}

app.post("/api/admin/auth", (req, res) => {
  if (!passwordMatches(req.body?.password)) {
    return res.status(401).json({ error: "كلمة المرور غير صحيحة" });
  }
  res.setHeader("Set-Cookie", adminSetCookieHeader({ secure: false }));
  res.json({ ok: true });
});

app.post("/api/admin/logout", (_req, res) => {
  res.setHeader("Set-Cookie", "ahli_admin=; Path=/; HttpOnly; Max-Age=0; SameSite=Lax");
  res.json({ ok: true });
});

app.get("/api/admin/me", (req, res) => {
  const token = getAdminTokenFromCookies(req.headers.cookie);
  res.json({ ok: verifyAdminToken(token) });
});

app.get("/api/admin/stream", (req, res) => {
  if (!requireAdmin(req, res)) return;
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");

  adminSseClients.add(res);
  const store = loadStore();
  pushSse(res, buildDashboardPayload(store));
  req.on("close", () => adminSseClients.delete(res));
});

app.get("/api/session/:id/stream", (req, res) => {
  const sessionId = req.params.id;
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");

  if (!sessionSseClients.has(sessionId)) sessionSseClients.set(sessionId, new Set());
  sessionSseClients.get(sessionId).add(res);

  const store = loadStore();
  pushSse(res, sessionStatusPayload(store, sessionId));
  req.on("close", () => sessionSseClients.get(sessionId)?.delete(res));
});

app.use((req, res, next) => {
  const pathname = req.path;
  if (!pathname.startsWith("/api/")) return next();

  const handledElsewhere =
    pathname === "/api/admin/auth" ||
    pathname === "/api/admin/logout" ||
    pathname === "/api/admin/me" ||
    pathname === "/api/admin/stream" ||
    /^\/api\/session\/[^/]+\/stream$/.test(pathname);
  if (handledElsewhere) return next();

  const isAdminRoute =
    pathname === "/api/admin/dashboard" ||
    pathname === "/api/admin/decision" ||
    pathname === "/api/admin/clear";

  if (isAdminRoute && !requireAdmin(req, res)) return;

  const store = loadStore();
  const result = handleApi(store, req.method, pathname, req.body);
  commit(result.store, result.sessionIds);
  res.status(result.status).json(result.json);
});

app.use(express.static(ROOT));

app.listen(PORT, () => {
  console.log(`Ahli: http://localhost:${PORT}/`);
  console.log(`Admin: http://localhost:${PORT}/admin.html`);
});