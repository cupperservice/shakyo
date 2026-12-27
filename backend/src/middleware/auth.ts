import { createMiddleware } from "hono/factory";
import { ForbiddenError } from "../lib/access-token.js";
import { clearSessionCookie, readSessionId } from "../lib/session-cookie.js";
import { KappaasAuthUnavailableError } from "../services/kappaas-auth.js";
import { SessionExpiredError, resolveSession } from "../services/session.js";

export type AuthVariables = {
  userId: string;
};

/**
 * セッションの Cookie から利用者を決める。トークンはブラウザに渡していないので、Authorization ヘッダーは受け付けない
 */
export const authMiddleware = createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
  const sessionId = readSessionId(c);
  if (!sessionId) {
    return c.json({ error: "認証が必要です" }, 401);
  }
  try {
    c.set("userId", await resolveSession(sessionId));
  } catch (error) {
    if (error instanceof SessionExpiredError) {
      clearSessionCookie(c);
      return c.json({ error: error.message }, 401);
    }
    if (error instanceof ForbiddenError) {
      return c.json({ error: error.message }, 403);
    }
    if (error instanceof KappaasAuthUnavailableError) {
      return c.json({ error: "認証サービスに接続できません。しばらくしてからやり直してください" }, 503);
    }
    throw error;
  }
  await next();
});
