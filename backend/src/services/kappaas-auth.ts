import { getKappaasAuthUrl } from "../lib/env.js";

// kappaas-auth が応答しないときに、利用者を待たせ続けないための上限
const REQUEST_TIMEOUT_MS = 10_000;

export type KappaasAuthResponse = {
  status: number;
  body: unknown;
};

/** kappaas-auth に届かなかった（接続できない・時間切れ） */
export class KappaasAuthUnavailableError extends Error {
  constructor() {
    super("kappaas-auth に接続できません");
    this.name = "KappaasAuthUnavailableError";
  }
}

/** POST /v1/sessions の応答 */
export type SessionResponse = {
  sessionId: string;
  accessToken: string;
  expiresIn: number;
};

/** POST /v1/sessions/token の応答 */
export type AccessTokenResponse = {
  accessToken: string;
  expiresIn: number;
};

export function isAccessTokenResponse(body: unknown): body is AccessTokenResponse {
  if (typeof body !== "object" || body === null) return false;
  const b = body as Record<string, unknown>;
  return typeof b.accessToken === "string" && typeof b.expiresIn === "number";
}

export function isSessionResponse(body: unknown): body is SessionResponse {
  return isAccessTokenResponse(body) && typeof (body as Record<string, unknown>).sessionId === "string";
}

/**
 * kappaas-auth の /v1 以下を呼ぶ。
 * ログインはレート制限に使われるため、利用者の IP を X-Forwarded-For の右端に入れる。
 */
export async function callKappaasAuth(
  method: "POST" | "DELETE",
  path: string,
  body: unknown,
  options: { clientIp?: string } = {}
): Promise<KappaasAuthResponse> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.clientIp) headers["X-Forwarded-For"] = options.clientIp;

  let response: Response;
  try {
    response = await fetch(`${getKappaasAuthUrl()}/v1${path}`, {
      method,
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new KappaasAuthUnavailableError();
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }
  return { status: response.status, body: parsed };
}
