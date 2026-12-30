import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { parseTrialEvent } from "../config/event-validation.js";
import { getClientIp } from "../lib/client-ip.js";
import { RateLimiter } from "../lib/rate-limit.js";
import { logEvent } from "../middleware/logger.js";

// お試しの計測。ログインしていない人から受け取り、1件を1行のログに出すだけにする。
// 利用者や端末を見分けるもの（IP アドレス・Cookie・ID）は、計測の行に入れない
const events = new Hono();

const MAX_EVENT_BODY_BYTES = 1024;
/** 1つの IP から1分に受け取る数。学校など、同じ IP から何人も使うことがあるので余裕を持たせる */
export const EVENTS_PER_MINUTE = 120;

const limiter = new RateLimiter(EVENTS_PER_MINUTE, 60_000);

/** ログの中から計測の行を探すときの目印 */
export const TRIAL_EVENT_MESSAGE = "trial event";

events.post(
  "/",
  async (c, next) => {
    if (!limiter.allow(getClientIp(c))) return c.json({ error: "回数が多すぎます" }, 429);
    return next();
  },
  bodyLimit({
    maxSize: MAX_EVENT_BODY_BYTES,
    onError: (c) => c.json({ error: "データが大きすぎます" }, 413),
  }),
  async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const event = parseTrialEvent(body);
    if (!event) return c.json({ error: "入力が正しくありません" }, 400);
    logEvent("INFO", TRIAL_EVENT_MESSAGE, { trial: event });
    return c.body(null, 204);
  }
);

export function clearEventLimitForTesting(): void {
  limiter.clear();
}

export default events;
