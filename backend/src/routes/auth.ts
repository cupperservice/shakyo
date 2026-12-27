import { Hono, type Context } from "hono";
import { ForbiddenError } from "../lib/access-token.js";
import { getClientIp } from "../lib/client-ip.js";
import { clearSessionCookie, readSessionId, setSessionCookie } from "../lib/session-cookie.js";
import { authMiddleware } from "../middleware/auth.js";
import { KappaasAuthUnavailableError } from "../services/kappaas-auth.js";
import {
  LoginRejectedError,
  TooManyAttemptsError,
  createSession,
  endSession,
} from "../services/session.js";

// ブラウザからは kappaas-auth に届かないため、shakyo の backend が代わりに呼ぶ。
// ブラウザにはトークンを返さず、セッション ID を HttpOnly の Cookie に置くだけにする
const auth = new Hono();

const MAX_EMAIL_LENGTH = 254;
const MAX_PASSWORD_LENGTH = 256;

async function readJson(c: Context): Promise<Record<string, unknown> | null> {
  try {
    const body = await c.req.json();
    return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function isShortString(value: unknown, max: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= max;
}

function unavailable(c: Context) {
  return c.json({ error: "認証サービスに接続できません。しばらくしてからやり直してください" }, 503);
}

auth.post("/login", async (c) => {
  const body = await readJson(c);
  if (
    !body ||
    !isShortString(body.email, MAX_EMAIL_LENGTH) ||
    !isShortString(body.password, MAX_PASSWORD_LENGTH)
  ) {
    return c.json({ error: "メールアドレスとパスワードを入力してください" }, 400);
  }
  let sessionId: string;
  try {
    sessionId = await createSession(body.email, body.password, getClientIp(c));
  } catch (error) {
    // shakyo の user ロールがない利用者には、ここで 403 を返す（API を使うたびに断られるより分かりやすいため）
    if (error instanceof ForbiddenError) return c.json({ error: error.message }, 403);
    if (error instanceof LoginRejectedError) return c.json({ error: error.message }, 401);
    if (error instanceof TooManyAttemptsError) return c.json({ error: error.message }, 429);
    if (error instanceof KappaasAuthUnavailableError) return unavailable(c);
    throw error;
  }
  // ログインし直したときに、前のセッションを kappaas-auth に残さない
  const previous = readSessionId(c);
  if (previous) await endSession(previous);
  setSessionCookie(c, sessionId);
  return c.body(null, 204);
});

// すでに切れたセッションでも、Cookie を消して成功にする（利用者から見れば、どちらもログアウトした状態）
auth.post("/logout", async (c) => {
  const sessionId = readSessionId(c);
  if (sessionId) await endSession(sessionId);
  clearSessionCookie(c);
  return c.body(null, 204);
});

// 画面がログインしているかを確かめる。Cookie は JavaScript から読めないので、こちらに聞く
auth.get("/session", authMiddleware, (c) => c.body(null, 204));

export default auth;
