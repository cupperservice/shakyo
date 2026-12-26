import { AsyncLocalStorage } from "node:async_hooks";
import type { MiddlewareHandler } from "hono";
import { logEvent } from "../middleware/logger.js";

// 保存や読み込みが遅いときに、どこで時間を使っているかを調べるためのログ。
// 環境変数 TIMING_LOG=true のときだけ測り、要求の終わりに処理ごとの時間（ミリ秒）を1行で出す。
// クラスタでは開発（kappaas-apps の services/shakyo/overlays/dev）だけで有効にする。
// 出すのは処理の名前と時間だけで、利用者の ID や手書きの中身は出さない

const storage = new AsyncLocalStorage<Map<string, number>>();

// ULID の ID は :id にまとめる（ログを集計しやすくし、ID を出さない）
const WRITING_ID_SEGMENT = /\/[0-9A-HJKMNP-TV-Z]{26}(?=\/|$)/g;

export function isTimingEnabled(): boolean {
  return process.env.TIMING_LOG === "true";
}

function record(name: string, start: number): void {
  const timings = storage.getStore();
  if (!timings) return;
  // 同じ名前を何度も測ったとき（一覧の URL の発行など）は足す
  timings.set(name, (timings.get(name) ?? 0) + (performance.now() - start));
}

/** fn にかかった時間を name で記録する。測っていない要求では fn をそのまま呼ぶ */
export async function timed<T>(name: string, fn: () => Promise<T>): Promise<T> {
  if (!storage.getStore()) return fn();
  const start = performance.now();
  try {
    return await fn();
  } finally {
    record(name, start);
  }
}

/** timed の同期版（JSON の解析や入力の検証） */
export function timedSync<T>(name: string, fn: () => T): T {
  if (!storage.getStore()) return fn();
  const start = performance.now();
  try {
    return fn();
  } finally {
    record(name, start);
  }
}

/** TIMING_LOG=true のとき、要求ごとに時間を集め、終わりに1行のログにする */
export function timingLogger(): MiddlewareHandler {
  return async (c, next) => {
    if (!isTimingEnabled()) return next();
    const timings = new Map<string, number>();
    const start = performance.now();
    await storage.run(timings, next);
    logEvent("INFO", `${c.req.method} ${c.req.path.replace(WRITING_ID_SEGMENT, "/:id")} timing`, {
      status: c.res.status,
      total_ms: Math.round(performance.now() - start),
      timings_ms: Object.fromEntries([...timings].map(([name, ms]) => [name, Math.round(ms)])),
    });
  };
}
