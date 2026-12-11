import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { verifyTotp } from "./totp";

const COOKIE_NAME = "admin_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24; // 1 天

function requireEnv(name: "ADMIN_PASSWORD" | "ADMIN_SESSION_SECRET" | "ADMIN_TOTP_SECRET") {
  const value = process.env[name];
  if (!value) throw new Error(`缺少環境變數 ${name}`);
  return value;
}

/**
 * 憑證指紋：密碼或 TOTP 金鑰一改，指紋就變，所有舊 session 立即失效。
 */
function credentialFingerprint() {
  return createHash("sha256")
    .update(requireEnv("ADMIN_PASSWORD"))
    .update("\0")
    .update(requireEnv("ADMIN_TOTP_SECRET"))
    .digest("hex");
}

function sign(expiresAt: number) {
  return createHmac("sha256", requireEnv("ADMIN_SESSION_SECRET"))
    .update(`${expiresAt}.${credentialFingerprint()}`)
    .digest("hex");
}

export function createSessionCookieValue() {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  return `${expiresAt}.${sign(expiresAt)}`;
}

function isValidToken(token: string) {
  const [expiresAtStr, signature] = token.split(".");
  if (!expiresAtStr || !signature) return false;

  const expiresAt = Number(expiresAtStr);
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) return false;

  const a = Buffer.from(signature);
  const b = Buffer.from(sign(expiresAt));
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function isAdminAuthed() {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) return false;
  try {
    return isValidToken(token);
  } catch {
    return false;
  }
}

function passwordMatches(input: string) {
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(requireEnv("ADMIN_PASSWORD")).digest();
  return timingSafeEqual(a, b);
}

/** 密碼與驗證碼都正確才回傳 true（兩者都會檢查，不透露是哪個錯）。 */
export function verifyAdminCredentials(password: string, code: string) {
  const passwordOk = passwordMatches(password);
  const codeOk = verifyTotp(requireEnv("ADMIN_TOTP_SECRET"), code);
  return passwordOk && codeOk;
}

export const ADMIN_COOKIE_NAME = COOKIE_NAME;
export const ADMIN_COOKIE_MAX_AGE_SECONDS = SESSION_TTL_MS / 1000;
