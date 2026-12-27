import { SERVICE_NAME } from "../lib/env.js";
import { forgetToken, getCachedUserId, rememberToken } from "../lib/token-cache.js";
import { logEvent } from "../middleware/logger.js";
import { ForbiddenError, InvalidTokenError, verifyAccessToken } from "../lib/access-token.js";
import {
  KappaasAuthUnavailableError,
  callKappaasAuth,
  isAccessTokenResponse,
  isSessionResponse,
} from "./kappaas-auth.js";

// shakyo は BFF として働く。ブラウザにはセッション ID（HttpOnly Cookie）だけを渡し、
// アクセストークンは kappaas-auth からここで受け取って、ブラウザには出さない

/** セッションが切れた・消された（ログインし直してもらう） */
export class SessionExpiredError extends Error {
  constructor() {
    super("ログインし直してください");
    this.name = "SessionExpiredError";
  }
}

/** パスワードが違う・入力が足りない */
export class LoginRejectedError extends Error {
  constructor() {
    super("メールアドレスまたはパスワードが正しくありません");
    this.name = "LoginRejectedError";
  }
}

/** 試行回数が多すぎる（kappaas-auth のレート制限） */
export class TooManyAttemptsError extends Error {
  constructor() {
    super("試行回数が多すぎます。しばらくしてからやり直してください");
    this.name = "TooManyAttemptsError";
  }
}

function unexpectedResponse(status: number): KappaasAuthUnavailableError {
  logEvent("ERROR", "kappaas-auth が予期しない応答を返しました", { status });
  return new KappaasAuthUnavailableError();
}

/**
 * kappaas-auth が出したばかりのトークンを確かめ、利用者 ID を返す。
 * shakyo の user ロールがなければ ForbiddenError。検証できないのは設定（issuer や鍵）の誤りなので、503 の扱いにする
 */
async function verifyIssuedToken(accessToken: string): Promise<string> {
  try {
    return await verifyAccessToken(accessToken);
  } catch (error) {
    if (error instanceof ForbiddenError) throw error;
    logEvent("ERROR", "kappaas-auth のトークンを検証できません", {
      reason: error instanceof InvalidTokenError ? "invalid_token" : "unknown",
    });
    throw new KappaasAuthUnavailableError();
  }
}

/** ログインしてセッションを作り、セッション ID を返す */
export async function createSession(email: string, password: string, clientIp: string): Promise<string> {
  const result = await callKappaasAuth(
    "POST",
    "/sessions",
    { email, password, service: SERVICE_NAME },
    { clientIp }
  );
  if (result.status === 429) throw new TooManyAttemptsError();
  if (result.status === 400 || result.status === 401 || result.status === 422) throw new LoginRejectedError();
  if (result.status !== 201 || !isSessionResponse(result.body)) throw unexpectedResponse(result.status);

  const { sessionId, accessToken, expiresIn } = result.body;
  let userId: string;
  try {
    userId = await verifyIssuedToken(accessToken);
  } catch (error) {
    // 使えないセッションを kappaas-auth に残さない
    await endSession(sessionId);
    throw error;
  }
  rememberToken(sessionId, userId, expiresIn);
  return sessionId;
}

// 画面を開くと API を同時にいくつも呼ぶので、取り直しはセッションごとに 1 回にまとめる
const inFlight = new Map<string, Promise<string>>();

async function fetchUserId(sessionId: string): Promise<string> {
  const result = await callKappaasAuth("POST", "/sessions/token", { sessionId });
  // 422 は ID の形が違うとき。どちらも、このセッションはもう使えない
  if (result.status === 401 || result.status === 422) throw new SessionExpiredError();
  if (result.status !== 200 || !isAccessTokenResponse(result.body)) throw unexpectedResponse(result.status);

  const userId = await verifyIssuedToken(result.body.accessToken);
  rememberToken(sessionId, userId, result.body.expiresIn);
  return userId;
}

/** セッションの利用者 ID を返す。アクセストークンが切れていれば、kappaas-auth から取り直す */
export async function resolveSession(sessionId: string): Promise<string> {
  const cached = getCachedUserId(sessionId);
  if (cached) return cached;

  const pending = inFlight.get(sessionId);
  if (pending) return pending;
  const request = fetchUserId(sessionId).finally(() => inFlight.delete(sessionId));
  inFlight.set(sessionId, request);
  return request;
}

/**
 * ログアウト。kappaas-auth のセッションを消す。
 * 失敗しても、呼び出し側はブラウザの Cookie を消すので、利用者から見ればログアウトした状態になる
 */
export async function endSession(sessionId: string): Promise<void> {
  forgetToken(sessionId);
  try {
    const result = await callKappaasAuth("DELETE", "/sessions", { sessionId });
    if (result.status !== 204) {
      logEvent("ERROR", "kappaas-auth のセッションを消せませんでした", { status: result.status });
    }
  } catch (error) {
    if (!(error instanceof KappaasAuthUnavailableError)) throw error;
    logEvent("ERROR", "kappaas-auth のセッションを消せませんでした", { reason: "unavailable" });
  }
}
