import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context } from "hono";

// kappaas-auth の src/lib/client-ip.ts と同じ考え方で利用者の IP を決める

const UNKNOWN_CLIENT = "unknown";

function getTrustedProxyCount(): number {
  const count = Number(process.env.TRUSTED_PROXY_COUNT ?? "0");
  if (!Number.isInteger(count) || count < 0) {
    throw new Error("TRUSTED_PROXY_COUNT は0以上の整数にしてください。");
  }
  return count;
}

// X-Forwarded-For の左側は利用者が自由に書けるため、信頼するプロキシが右端に追記した値だけを使う
export function getClientIp(c: Context): string {
  const trustedProxies = getTrustedProxyCount();
  if (trustedProxies > 0) {
    const forwarded = (c.req.header("X-Forwarded-For") ?? "")
      .split(",")
      .map((ip) => ip.trim())
      .filter(Boolean);
    return forwarded[forwarded.length - trustedProxies] ?? UNKNOWN_CLIENT;
  }
  try {
    return getConnInfo(c).remote.address ?? UNKNOWN_CLIENT;
  } catch {
    // app.request() など、Node.js のソケットを経由しない呼び出しでは接続元を取得できない
    return UNKNOWN_CLIENT;
  }
}
