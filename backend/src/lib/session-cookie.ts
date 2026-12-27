import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";

// ブラウザに置くのはセッション ID だけ。HttpOnly なので、XSS があっても JavaScript からは読めない。
// __Host- を付けると、ブラウザは Secure・Path=/・Domain なしのときだけ受け取るので、
// 同じ親ドメインの別のサイトから Cookie を上書きされない
const SECURE_COOKIE_NAME = "__Host-shakyo-session";
// ローカルや CI は http なので Secure を付けられない。__Host- も使えないため名前を変える
const INSECURE_COOKIE_NAME = "shakyo-session";

// kappaas-auth のセッションの絶対期限（30 日）に合わせる。先に切れたときは、401 のときに消す
const SESSION_COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

// kappaas-auth のセッション ID は base64url の 43 文字。形の違う値は kappaas-auth に送らない
const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{16,256}$/;

function isSecure(): boolean {
  return process.env.SESSION_COOKIE_SECURE !== "false";
}

export function sessionCookieName(): string {
  return isSecure() ? SECURE_COOKIE_NAME : INSECURE_COOKIE_NAME;
}

export function readSessionId(c: Context): string | null {
  const value = getCookie(c, sessionCookieName());
  return value && SESSION_ID_PATTERN.test(value) ? value : null;
}

export function setSessionCookie(c: Context, sessionId: string): void {
  setCookie(c, sessionCookieName(), sessionId, {
    httpOnly: true,
    secure: isSecure(),
    // 別のサイトからの要求には Cookie を付けさせない（CSRF への備え。client の中継でも Origin を確かめる）
    sameSite: "Strict",
    path: "/",
    maxAge: SESSION_COOKIE_MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie(c: Context): void {
  deleteCookie(c, sessionCookieName(), { path: "/", secure: isSecure(), httpOnly: true, sameSite: "Strict" });
}
