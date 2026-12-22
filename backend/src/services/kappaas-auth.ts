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

export type TokenResponse = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
};

export function isTokenResponse(body: unknown): body is TokenResponse {
  if (typeof body !== "object" || body === null) return false;
  const b = body as Record<string, unknown>;
  return (
    typeof b.accessToken === "string" &&
    typeof b.refreshToken === "string" &&
    typeof b.expiresIn === "number"
  );
}

/**
 * kappaas-auth の /v1 以下に POST する。
 * レート制限に使われるため、利用者の IP を X-Forwarded-For の右端に入れる。
 */
export async function postToKappaasAuth(
  path: string,
  body: unknown,
  options: { clientIp: string; accessToken?: string }
): Promise<KappaasAuthResponse> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Forwarded-For": options.clientIp,
  };
  if (options.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }

  let response: Response;
  try {
    response = await fetch(`${getKappaasAuthUrl()}/v1${path}`, {
      method: "POST",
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
