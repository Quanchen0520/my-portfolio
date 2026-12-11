import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_MAX_AGE_SECONDS,
  ADMIN_COOKIE_NAME,
  createSessionCookieValue,
  verifyAdminCredentials,
} from "@/lib/admin-auth";
import { clearFailures, getClientIp, getLockSeconds, recordFailure } from "@/lib/login-rate-limit";

function lockedResponse(seconds: number) {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return NextResponse.json(
    { error: `嘗試次數過多，請 ${minutes} 分鐘後再試` },
    { status: 429, headers: { "Retry-After": String(seconds) } }
  );
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);

  const lockSeconds = await getLockSeconds(ip);
  if (lockSeconds > 0) return lockedResponse(lockSeconds);

  const body = await request.json().catch(() => null);
  const password = body?.password;
  const code = typeof body?.code === "string" ? body.code.replace(/\s+/g, "") : null;

  let ok = false;
  if (typeof password === "string" && code !== null) {
    try {
      ok = verifyAdminCredentials(password, code);
    } catch (err) {
      console.error("[admin-login]", err);
      return NextResponse.json({ error: "伺服器設定不完整" }, { status: 500 });
    }
  }

  if (!ok) {
    const nowLocked = await recordFailure(ip);
    if (nowLocked) return lockedResponse(15 * 60);
    return NextResponse.json({ error: "密碼或驗證碼錯誤" }, { status: 401 });
  }

  await clearFailures(ip);

  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_COOKIE_NAME, createSessionCookieValue(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: ADMIN_COOKIE_MAX_AGE_SECONDS,
  });

  return response;
}
