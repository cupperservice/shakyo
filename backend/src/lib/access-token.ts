import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { REQUIRED_ROLE, SERVICE_NAME, getKappaasAuthUrl, getKappaasIssuer } from "./env.js";

// kappaas-auth のアクセストークンの形（kappaas-auth の src/lib/jwt.ts に合わせる）
const SIGNING_ALG = "ES256";
const ACCESS_TOKEN_TYPE = "at+jwt";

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
