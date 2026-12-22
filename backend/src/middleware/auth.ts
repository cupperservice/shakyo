import { createMiddleware } from "hono/factory";
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { REQUIRED_ROLE, SERVICE_NAME, getKappaasAuthUrl, getKappaasIssuer } from "../lib/env.js";

// kappaas-auth のアクセストークンの形（kappaas-auth の src/lib/jwt.ts に合わせる）
const SIGNING_ALG = "ES256";
const ACCESS_TOKEN_TYPE = "at+jwt";

export type AuthVariables = {
  userId: string;
};

export class InvalidTokenError extends Error {
  constructor() {
    super("無効なトークンです");
    this.name = "InvalidTokenError";
  }
}

export class ForbiddenError extends Error {
  constructor() {
    super("shakyo を使う権限がありません");
    this.name = "ForbiddenError";
  }
}

let keySet: JWTVerifyGetKey | null = null;

// 公開鍵は kappaas-auth から取り、jose がキャッシュする（鍵の入れ替えにも追従する）
function getKeySet(): JWTVerifyGetKey {
  if (!keySet) {
    keySet = createRemoteJWKSet(new URL(`${getKappaasAuthUrl()}/.well-known/jwks.json`));
  }
  return keySet;
}

/** テストで、手元で作った鍵を使うために差し替える */
export function setKeySetForTesting(value: JWTVerifyGetKey | null): void {
  keySet = value;
}

/**
 * kappaas-auth のアクセストークンを検証し、利用者 ID（sub）を返す。
 * 署名・iss・aud・期限のどれかがおかしければ InvalidTokenError、
 * shakyo の user ロールがなければ ForbiddenError にする。
 */
export async function verifyAccessToken(token: string): Promise<string> {
  let payload: Awaited<ReturnType<typeof jwtVerify>>["payload"];
  try {
    ({ payload } = await jwtVerify(token, getKeySet(), {
      issuer: getKappaasIssuer(),
      audience: SERVICE_NAME,
      algorithms: [SIGNING_ALG],
      typ: ACCESS_TOKEN_TYPE,
    }));
  } catch {
    throw new InvalidTokenError();
  }
  const { sub, roles } = payload;
  if (typeof sub !== "string" || !sub) throw new InvalidTokenError();
  if (!Array.isArray(roles) || !roles.includes(REQUIRED_ROLE)) throw new ForbiddenError();
  return sub;
}

export function getBearerToken(header: string | undefined): string | null {
  if (!header || !header.startsWith("Bearer ")) return null;
  return header.slice("Bearer ".length) || null;
}

export const authMiddleware = createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
  const token = getBearerToken(c.req.header("Authorization"));
  if (!token) {
    return c.json({ error: "認証が必要です" }, 401);
  }
  try {
    c.set("userId", await verifyAccessToken(token));
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return c.json({ error: error.message }, 403);
    }
    return c.json({ error: "無効なトークンです" }, 401);
  }
  await next();
});
