import { Hono, type Context } from "hono";
import { getClientIp } from "../lib/client-ip.js";
import { SERVICE_NAME } from "../lib/env.js";
import { logEvent } from "../middleware/logger.js";
import {
  ForbiddenError,
  InvalidTokenError,
  getBearerToken,
  verifyAccessToken,
} from "../middleware/auth.js";
import {
  KappaasAuthUnavailableError,
  isTokenResponse,
  postToKappaasAuth,
  type KappaasAuthResponse,
} from "../services/kappaas-auth.js";

// ブラウザからは kappaas-auth に届かないため、shakyo の backend が代わりに呼ぶ
const auth = new Hono();

const MAX_EMAIL_LENGTH = 254;
const MAX_PASSWORD_LENGTH = 256;
// kappaas-auth のリフレッシュトークンは暗号化した文字列。極端に長いものは受け付けない
const MAX_REFRESH_TOKEN_LENGTH = 16_384;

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

/**
 * kappaas-auth のトークンの応答を利用者に返す。
 * shakyo の user ロールがない利用者には、ここで 403 を返す（API を使うたびに断られるより分かりやすいため）。
 */
async function respondWithTokens(c: Context, result: KappaasAuthResponse, failedMessage: string) {
  if (result.status === 200 && isTokenResponse(result.body)) {
    try {
      await verifyAccessToken(result.body.accessToken);
    } catch (error) {
      if (error instanceof ForbiddenError) {
        return c.json({ error: error.message }, 403);
      }
      // kappaas-auth が出したばかりのトークンを検証できないのは、設定（issuer や鍵）の誤り
      logEvent("ERROR", "kappaas-auth のトークンを検証できません", {
        reason: error instanceof InvalidTokenError ? "invalid_token" : "unknown",
      });
      return unavailable(c);
    }
    const { accessToken, refreshToken, expiresIn } = result.body;
    return c.json({ accessToken, refreshToken, expiresIn });
  }
  if (result.status === 429) {
    return c.json({ error: "試行回数が多すぎます。しばらくしてからやり直してください" }, 429);
  }
  if (result.status === 400 || result.status === 401 || result.status === 422) {
    return c.json({ error: failedMessage }, 401);
  }
  logEvent("ERROR", "kappaas-auth が予期しない応答を返しました", { status: result.status });
  return unavailable(c);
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
  try {
    const result = await postToKappaasAuth(
      "/auth/login",
      { email: body.email, password: body.password, service: SERVICE_NAME },
      { clientIp: getClientIp(c) }
    );
    return await respondWithTokens(c, result, "メールアドレスまたはパスワードが正しくありません");
  } catch (error) {
    if (error instanceof KappaasAuthUnavailableError) return unavailable(c);
    throw error;
  }
});

auth.post("/refresh", async (c) => {
  const body = await readJson(c);
  if (!body || !isShortString(body.refreshToken, MAX_REFRESH_TOKEN_LENGTH)) {
    return c.json({ error: "リフレッシュトークンがありません" }, 400);
  }
  try {
    const result = await postToKappaasAuth(
      "/auth/refresh",
      { refreshToken: body.refreshToken },
      { clientIp: getClientIp(c) }
    );
    return await respondWithTokens(c, result, "ログインし直してください");
  } catch (error) {
    if (error instanceof KappaasAuthUnavailableError) return unavailable(c);
    throw error;
  }
});

// kappaas-auth のログアウトは、本人のアクセストークンとリフレッシュトークンの両方が要る
auth.post("/logout", async (c) => {
  const accessToken = getBearerToken(c.req.header("Authorization"));
  const body = await readJson(c);
  if (!accessToken) {
    return c.json({ error: "認証が必要です" }, 401);
  }
  if (!body || !isShortString(body.refreshToken, MAX_REFRESH_TOKEN_LENGTH)) {
    return c.json({ error: "リフレッシュトークンがありません" }, 400);
  }
  try {
    const result = await postToKappaasAuth(
      "/auth/logout",
      { refreshToken: body.refreshToken },
      { clientIp: getClientIp(c), accessToken }
    );
    if (result.status === 204) return c.body(null, 204);
    if (result.status === 400 || result.status === 401) {
      return c.json({ error: "ログアウトできませんでした" }, 401);
    }
    logEvent("ERROR", "kappaas-auth が予期しない応答を返しました", { status: result.status });
    return unavailable(c);
  } catch (error) {
    if (error instanceof KappaasAuthUnavailableError) return unavailable(c);
    throw error;
  }
});

export default auth;
