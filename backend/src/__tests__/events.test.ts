import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import app from "../app.js";
import { RateLimiter } from "../lib/rate-limit.js";
import { metricsApp, resetMetricsForTesting } from "../metrics.js";
import { EVENTS_PER_MINUTE, clearEventLimitForTesting } from "../routes/events.js";

beforeEach(() => {
  clearEventLimitForTesting();
  resetMetricsForTesting();
  vi.stubEnv("TRUSTED_PROXY_COUNT", "1");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function post(body: unknown, headers: Record<string, string> = {}) {
  return app.request("/events", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.5", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

async function samples(): Promise<string[]> {
  const res = await metricsApp.request("/metrics");
  expect(res.status).toBe(200);
  return (await res.text()).split("\n").filter((line) => line.startsWith("shakyo_trial_events_total{"));
}

/** 0 でない系列だけ */
const counted = async () => (await samples()).filter((line) => !line.endsWith(" 0"));

const series = (event: string, text: string, tool: string, returning: boolean) =>
  `shakyo_trial_events_total{event="${event}",text="${text}",tool="${tool}",returning="${returning}"}`;

const OPEN = { event: "text_open", text: "octobers", returning: false };

describe("POST /events", () => {
  test.each([
    [OPEN, series("text_open", "octobers", "none", false)],
    [
      { event: "first_stroke", text: "octobers", tool: "finger", returning: true },
      series("first_stroke", "octobers", "finger", true),
    ],
    [{ event: "finish", text: "to-be", tool: "pen", returning: false }, series("finish", "to-be", "pen", false)],
    [{ event: "finish", text: "to-be", returning: false }, series("finish", "to-be", "none", false)],
  ])("ログインしていなくても受け取り、数える: %j", async (body, expected) => {
    expect((await post(body)).status).toBe(204);
    expect((await post(body)).status).toBe(204);
    expect(await counted()).toEqual([`${expected} 2`]);
  });

  test("起こりうる組み合わせは、はじめから 0 で出し、受け取っても系列は増えない", async () => {
    const before = await samples();
    // お手本10本 × また来たか2通り ×（開いた1 + 書き始めた3 + 書き終えた4）
    expect(before).toHaveLength(160);
    expect(await counted()).toEqual([]);
    await post(OPEN);
    expect(await samples()).toHaveLength(160);
  });

  test("外からの要求が届くほうのアプリには /metrics がない", async () => {
    expect((await app.request("/metrics")).status).toBe(404);
  });

  test.each([
    ["知らない名前", { ...OPEN, event: "page_view" }],
    ["知らないお手本", { ...OPEN, text: "no-such-text" }],
    ["returning がない", { event: "text_open", text: "octobers" }],
    ["text_open に道具", { ...OPEN, tool: "pen" }],
    ["first_stroke に道具がない", { ...OPEN, event: "first_stroke" }],
    ["知らない道具", { ...OPEN, event: "finish", tool: "brush" }],
    ["決めていない項目", { ...OPEN, userId: "someone" }],
    ["配列", [OPEN]],
    ["JSON でない", "{"],
  ])("%s なら 400 で、数えない", async (_, body) => {
    expect((await post(body)).status).toBe(400);
    expect(await counted()).toEqual([]);
  });

  test("1KB を超える本文は 413", async () => {
    expect((await post({ ...OPEN, text: "a".repeat(1100) })).status).toBe(413);
  });

  test("同じ IP から多すぎれば 429。ほかの IP は受け取る", async () => {
    for (let i = 0; i < EVENTS_PER_MINUTE; i++) expect((await post(OPEN)).status).toBe(204);
    expect((await post(OPEN)).status).toBe(429);
    // 左側は利用者が書けるので、変えても別の IP とは数えない
    expect((await post(OPEN, { "X-Forwarded-For": "198.51.100.9, 203.0.113.5" })).status).toBe(429);
    expect((await post(OPEN, { "X-Forwarded-For": "198.51.100.9" })).status).toBe(204);
  });
});

describe("RateLimiter", () => {
  test("時間が過ぎれば、また受け付ける", () => {
    const limiter = new RateLimiter(1, 1000);
    expect(limiter.allow("a", 0)).toBe(true);
    expect(limiter.allow("a", 999)).toBe(false);
    expect(limiter.allow("a", 1000)).toBe(true);
  });

  test("覚える鍵が上限に達したら、古いものから捨てる", () => {
    const limiter = new RateLimiter(1, 1000, 2);
    limiter.allow("a", 0);
    limiter.allow("b", 1);
    limiter.allow("c", 2);
    expect(limiter.allow("b", 3)).toBe(false);
    expect(limiter.allow("a", 3)).toBe(true);
  });
});
