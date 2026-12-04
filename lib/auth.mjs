/** نفس كلمة السر في js/admin-config.js — بدون متغيرات بيئة */
export const ADMIN_PASSWORD = "5147770000";

export function passwordMatches(input) {
  return String(input).trim() === ADMIN_PASSWORD;
}

export function isAdminRequest(headers = {}) {
  const key =
    headers["x-admin-key"] ||
    headers["X-Admin-Key"] ||
    headers["x-admin-token"] ||
    headers["X-Admin-Token"];
  return String(key || "").trim() === ADMIN_PASSWORD;
}