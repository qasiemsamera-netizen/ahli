import crypto from "crypto";

export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "5147770000";

const ADMIN_SECRET = process.env.ADMIN_SECRET || "ahli-admin-secret-v1";

export function adminToken() {
  return crypto
    .createHmac("sha256", ADMIN_SECRET)
    .update("ahli-admin-session")
    .digest("hex");
}

export function verifyAdminToken(token) {
  return Boolean(token) && token === adminToken();
}

export function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq);
    const val = trimmed.slice(eq + 1);
    out[key] = decodeURIComponent(val);
  }
  return out;
}

export function getAdminTokenFromCookies(cookieHeader) {
  return parseCookies(cookieHeader).ahli_admin;
}

export function adminSetCookieHeader({ secure = false } = {}) {
  const token = adminToken();
  let cookie = `ahli_admin=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`;
  if (secure) cookie += "; Secure";
  return cookie;
}

export function passwordMatches(input) {
  return String(input).trim() === String(ADMIN_PASSWORD).trim();
}

export function getAdminTokenFromRequest(headers = {}) {
  const cookie = getAdminTokenFromCookies(headers.cookie || headers.Cookie);
  const headerToken =
    headers["x-admin-token"] ||
    headers["X-Admin-Token"] ||
    headers["X-ADMIN-TOKEN"];
  return cookie || headerToken;
}

export function isAdminRequest(headers = {}) {
  return verifyAdminToken(getAdminTokenFromRequest(headers));
}