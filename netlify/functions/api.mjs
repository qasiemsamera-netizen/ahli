import { isAdminRequest, passwordMatches } from "../../lib/auth.mjs";
import { handleApi } from "../../lib/store-core.mjs";
import { loadStore, saveStore } from "../../lib/persistence-blobs.mjs";

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function normalizePath(url) {
  let pathname = url.pathname.split("?")[0];
  if (pathname.includes("/.netlify/functions/api/")) {
    pathname = "/api/" + pathname.split("/.netlify/functions/api/")[1];
  }
  return pathname;
}

export default async function handler(request, context) {
  const url = new URL(request.url);
  const pathname = normalizePath(url);
  const method = request.method;
  const headers = Object.fromEntries(request.headers.entries());

  if (method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  let body = {};
  if (method !== "GET" && method !== "HEAD") {
    try {
      body = await request.json();
    } catch {
      body = {};
    }
  }

  if (method === "POST" && pathname === "/api/admin/auth") {
    if (!passwordMatches(body.password)) {
      return json(401, { error: "كلمة المرور غير صحيحة" });
    }
    return json(200, { ok: true });
  }

  if (method === "GET" && pathname === "/api/admin/me") {
    return json(200, { ok: isAdminRequest(headers) });
  }

  if (method === "POST" && pathname === "/api/admin/logout") {
    if (!isAdminRequest(headers)) return json(401, { error: "unauthorized" });
    return json(200, { ok: true });
  }

  if (pathname === "/api/admin/stream") {
    return json(501, { error: "use_poll" });
  }

  if (pathname.match(/^\/api\/session\/[^/]+\/stream$/)) {
    return json(501, { error: "use_poll" });
  }

  const isAdminRoute =
    pathname === "/api/admin/dashboard" ||
    pathname === "/api/admin/decision" ||
    pathname === "/api/admin/clear";

  if (isAdminRoute && !isAdminRequest(headers)) {
    return json(401, { error: "unauthorized" });
  }

  const store = await loadStore(context);
  const result = handleApi(store, method, pathname, body);
  await saveStore(result.store, context);
  return json(result.status, result.json);
}