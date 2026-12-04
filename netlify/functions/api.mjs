import {
  adminSetCookieHeader,
  getAdminTokenFromCookies,
  passwordMatches,
  verifyAdminToken,
} from "../../lib/auth.mjs";
import { buildDashboardPayload, handleApi } from "../../lib/store-core.mjs";
import { loadStore, saveStore } from "../../lib/persistence-blobs.mjs";

function normalizePath(event) {
  const candidates = [event.rawUrl, event.path, event.rawPath].filter(Boolean);
  for (const c of candidates) {
    try {
      const pathname = c.startsWith("http")
        ? new URL(c).pathname
        : c.split("?")[0];
      if (pathname.startsWith("/api/")) return pathname;
    } catch {
      /* ignore */
    }
  }
  let p = (event.path || "").replace(/^\/\.netlify\/functions\/api\/?/, "");
  if (!p.startsWith("/")) p = "/" + p;
  if (!p.startsWith("/api/")) p = "/api" + (p === "/" ? "" : p);
  return p.split("?")[0];
}

function jsonResponse(status, body, extraHeaders = {}) {
  return {
    statusCode: status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  };
}

export default async function handler(event) {
  const method = event.httpMethod;
  const pathname = normalizePath(event);
  const secure = (event.headers["x-forwarded-proto"] || "").includes("https");
  let body = {};
  if (event.body) {
    try {
      body = JSON.parse(event.body);
    } catch {
      body = {};
    }
  }

  if (method === "OPTIONS") {
    return { statusCode: 204, headers: { "Access-Control-Allow-Methods": "GET,POST,OPTIONS" } };
  }

  if (method === "POST" && pathname === "/api/admin/auth") {
    if (!passwordMatches(body.password)) {
      return jsonResponse(401, { error: "كلمة المرور غير صحيحة" });
    }
    return jsonResponse(200, { ok: true }, {
      "Set-Cookie": adminSetCookieHeader({ secure }),
    });
  }

  if (method === "POST" && pathname === "/api/admin/logout") {
    return jsonResponse(200, { ok: true }, {
      "Set-Cookie": "ahli_admin=; Path=/; HttpOnly; Max-Age=0; SameSite=Lax; Secure",
    });
  }

  if (method === "GET" && pathname === "/api/admin/me") {
    const token = getAdminTokenFromCookies(event.headers.cookie);
    return jsonResponse(200, { ok: verifyAdminToken(token) });
  }

  if (pathname === "/api/admin/stream") {
    return jsonResponse(501, { error: "use_poll", hint: "SSE غير مدعوم على Netlify — استخدم التحديث السريع" });
  }

  if (pathname.match(/^\/api\/session\/[^/]+\/stream$/)) {
    return jsonResponse(501, { error: "use_poll" });
  }

  const isAdminRoute =
    pathname === "/api/admin/dashboard" ||
    pathname === "/api/admin/decision" ||
    pathname === "/api/admin/clear";

  if (isAdminRoute) {
    const token = getAdminTokenFromCookies(event.headers.cookie);
    if (!verifyAdminToken(token)) {
      return jsonResponse(401, { error: "unauthorized" });
    }
  }

  const store = await loadStore();
  const result = handleApi(store, method, pathname, body);
  await saveStore(result.store);

  if (isAdminRoute && pathname === "/api/admin/dashboard") {
    return jsonResponse(result.status, result.json);
  }

  return jsonResponse(result.status, result.json);
}