import {
  adminSetCookieHeader,
  adminToken,
  getAdminTokenFromRequest,
  isAdminRequest,
  passwordMatches,
} from "../../lib/auth.mjs";
import { handleApi } from "../../lib/store-core.mjs";
import { loadStore, saveStore } from "../../lib/persistence-blobs.mjs";

function parseBody(event) {
  if (!event.body) return {};
  try {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body, "base64").toString("utf8")
      : event.body;
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function normalizePath(event) {
  const candidates = [
    event.rawPath,
    event.path,
    event.rawUrl,
  ].filter(Boolean);

  for (const c of candidates) {
    try {
      let pathname = c.startsWith("http") ? new URL(c).pathname : c.split("?")[0];
      if (pathname.includes("/.netlify/functions/api/")) {
        pathname = "/api/" + pathname.split("/.netlify/functions/api/")[1];
      }
      if (pathname.startsWith("/api/")) return pathname;
      if (pathname === "/api") return "/api";
    } catch {
      /* ignore */
    }
  }

  const p = (event.path || "").replace(/^\/\.netlify\/functions\/api\/?/, "");
  if (p) return p.startsWith("/api/") ? p.split("?")[0] : `/api/${p.split("?")[0]}`;
  return "/api";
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
  const headers = event.headers || {};
  const secure = (headers["x-forwarded-proto"] || "").includes("https");
  const body = parseBody(event);

  if (method === "OPTIONS") {
    return { statusCode: 204, headers: { "Access-Control-Allow-Methods": "GET,POST,OPTIONS" } };
  }

  if (method === "POST" && pathname === "/api/admin/auth") {
    if (!passwordMatches(body.password)) {
      return jsonResponse(401, { error: "كلمة المرور غير صحيحة" });
    }
    const token = adminToken();
    return jsonResponse(
      200,
      { ok: true, token },
      { "Set-Cookie": adminSetCookieHeader({ secure }) }
    );
  }

  if (method === "POST" && pathname === "/api/admin/logout") {
    return jsonResponse(200, { ok: true }, {
      "Set-Cookie": `ahli_admin=; Path=/; HttpOnly; Max-Age=0; SameSite=Lax${secure ? "; Secure" : ""}`,
    });
  }

  if (method === "GET" && pathname === "/api/admin/me") {
    return jsonResponse(200, { ok: isAdminRequest(headers) });
  }

  if (pathname === "/api/admin/stream") {
    return jsonResponse(501, { error: "use_poll" });
  }

  if (pathname.match(/^\/api\/session\/[^/]+\/stream$/)) {
    return jsonResponse(501, { error: "use_poll" });
  }

  const isAdminRoute =
    pathname === "/api/admin/dashboard" ||
    pathname === "/api/admin/decision" ||
    pathname === "/api/admin/clear";

  if (isAdminRoute && !isAdminRequest(headers)) {
    return jsonResponse(401, { error: "unauthorized" });
  }

  const store = await loadStore();
  const result = handleApi(store, method, pathname, body);
  await saveStore(result.store);
  return jsonResponse(result.status, result.json);
}