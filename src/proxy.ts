import { NextResponse, type NextRequest } from "next/server";

// 後台的真正網址由環境變數 ADMIN_PATH 決定（例如 "studio-xxxx"），不寫進原始碼。
// 對外：/<ADMIN_PATH> → 內部轉到 /admin；直接造訪 /admin 一律 404。
// 未設定 ADMIN_PATH 時，後台完全無法進入（fail closed）。

const INTERNAL_ADMIN = "/admin";
const NOT_FOUND = "/__not-found";

function matchesPrefix(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // 容忍在 Vercel 介面貼上時多出的空白、換行、引號或前後斜線
  const adminPath = process.env.ADMIN_PATH?.trim()
    .replace(/^["']|["']$/g, "")
    .trim()
    .replace(/^\/+|\/+$/g, "");

  if (matchesPrefix(pathname, INTERNAL_ADMIN)) {
    return NextResponse.rewrite(new URL(NOT_FOUND, request.url));
  }

  if (adminPath && matchesPrefix(pathname, `/${adminPath}`)) {
    const url = request.nextUrl.clone();
    url.pathname = INTERNAL_ADMIN + pathname.slice(adminPath.length + 1);
    const response = NextResponse.rewrite(url);
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("X-Frame-Options", "DENY");
    response.headers.set("Cache-Control", "no-store");
    return response;
  }

  return NextResponse.next();
}

export const config = {
  // 只排除 API 與靜態資源，其餘頁面請求都經過 proxy
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.[^/]+$).*)"],
};
