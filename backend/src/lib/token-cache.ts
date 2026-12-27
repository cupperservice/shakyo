import { createHash } from "node:crypto";

// アクセストークンの残りがこれより短ければ、使わずに kappaas-auth から取り直す。
// 検証から下流の処理（kappaas-blob など）までの間に切れないようにする
const EXPIRY_MARGIN_MS = 60_000;
// メモリを使い切らないよう、上限を超えたら使われていない順に捨てる（捨てても取り直すだけ）
const MAX_ENTRIES = 1_000;
const MS_PER_SECOND = 1000;

type CachedToken = { userId: string; expiresAtMs: number };

// 要求のたびに kappaas-auth を呼ばないよう、検証済みのアクセストークン（の利用者 ID）を期限まで覚える。
// キーはセッション ID のハッシュにし、メモリを覗かれても ID そのものは出ないようにする
const cache = new Map<string, CachedToken>();

function keyOf(sessionId: string): string {
  return createHash("sha256").update(sessionId).digest("hex");
}

/** 期限まで余裕があれば、覚えている利用者 ID を返す */
export function getCachedUserId(sessionId: string): string | null {
  const key = keyOf(sessionId);
  const entry = cache.get(key);
  if (!entry) return null;
  cache.delete(key);
  if (entry.expiresAtMs - EXPIRY_MARGIN_MS <= Date.now()) return null;
  // Map は入れた順に並ぶので、入れ直して「最近使った」ほうに移す
  cache.set(key, entry);
  return entry.userId;
}

export function rememberToken(sessionId: string, userId: string, expiresInSeconds: number): void {
  const key = keyOf(sessionId);
  cache.delete(key);
  cache.set(key, { userId, expiresAtMs: Date.now() + expiresInSeconds * MS_PER_SECOND });
  while (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

export function forgetToken(sessionId: string): void {
  cache.delete(keyOf(sessionId));
}

/** テストの間で覚えたものを残さない */
export function clearTokenCacheForTesting(): void {
  cache.clear();
}
