import { randomBytes } from "node:crypto";
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from "jose";
import { setKeySetForTesting } from "../../lib/access-token.js";
import { sessionCookieName } from "../../lib/session-cookie.js";
import { rememberToken } from "../../lib/token-cache.js";

// kappaas-auth の代わりに、テストの中で作った鍵でアクセストークンを出す

type KeyPair = Awaited<ReturnType<typeof generateKeyPair>>;

let keyPair: KeyPair | null = null;
const KID = "test-key";

/** 手元で鍵を作り、auth middleware がその公開鍵で検証するようにする */
export async function useTestKeys(): Promise<void> {
  keyPair = await generateKeyPair("ES256");
  const jwk = { ...(await exportJWK(keyPair.publicKey)), kid: KID, alg: "ES256" };
  setKeySetForTesting(createLocalJWKSet({ keys: [jwk] }));
}

export interface TokenOptions {
  sub?: string;
  roles?: unknown;
  aud?: string;
  iss?: string;
  typ?: string;
  expiresIn?: string;
  privateKey?: KeyPair["privateKey"];
}

export async function issueToken(options: TokenOptions = {}): Promise<string> {
  if (!keyPair) throw new Error("useTestKeys() を先に呼んでください");
  const jwt = new SignJWT({ roles: "roles" in options ? options.roles : ["user"] })
    .setProtectedHeader({ alg: "ES256", kid: KID, typ: options.typ ?? "at+jwt" })
    .setIssuer(options.iss ?? "https://auth.test")
    .setAudience(options.aud ?? "shakyo")
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? "15m");
  if (options.sub !== "") jwt.setSubject(options.sub ?? "user-1");
  return jwt.sign(options.privateKey ?? keyPair.privateKey);
}

export async function otherPrivateKey(): Promise<KeyPair["privateKey"]> {
  return (await generateKeyPair("ES256")).privateKey;
}

/**
 * ログイン済みのブラウザが送る Cookie ヘッダーを作る。
 * kappaas-auth を呼ばないよう、セッションの利用者をトークンの表に先に入れておく
 */
export function sessionCookie(sub = "user-1"): string {
  const sessionId = randomBytes(32).toString("base64url");
  rememberToken(sessionId, sub, 900);
  return `${sessionCookieName()}=${sessionId}`;
}
