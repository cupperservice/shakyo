import { Hono } from "hono";
import { Counter, Registry } from "prom-client";
import { EVENT_NAMES, EVENT_TOOLS, TEXT_SLUGS, type TrialEvent } from "./config/event-validation.js";

/** 道具が分からないとき（text_open と、開き直して書き足さずに書き終えたとき）のラベル */
const NO_TOOL = "none";

const registry = new Registry();

const trialEvents = new Counter({
  name: "shakyo_trial_events_total",
  help: "お試しの画面で起きたこと（開いた・書き始めた・書き終えた）の数",
  labelNames: ["event", "text", "tool", "returning"] as const,
  registers: [registry],
});

/**
 * 起こりうる組み合わせを、はじめに 0 で出しておく。
 * Prometheus の increase() は、系列が現れたときの値を増えた分に数えないので、ないと最初の1件が抜ける
 */
function startAtZero(): void {
  for (const event of EVENT_NAMES) {
    const tools = event === "text_open" ? [NO_TOOL] : event === "finish" ? [...EVENT_TOOLS, NO_TOOL] : EVENT_TOOLS;
    for (const text of TEXT_SLUGS) {
      for (const tool of tools) {
        for (const returning of ["true", "false"]) trialEvents.inc({ event, text, tool, returning }, 0);
      }
    }
  }
}
startAtZero();

/** お試しの出来事を1つ数える。ラベルは決めた値だけなので、系列は増えない */
export function countTrialEvent({ event, text, tool, returning }: TrialEvent): void {
  trialEvents.inc({ event, text, tool: tool ?? NO_TOOL, returning: String(returning) });
}

/**
 * Prometheus が読む /metrics。client が /api/* を backend のポートへそのまま中継するので、
 * 外から見えないよう、app.ts には足さずに別のポートで待ち受ける（index.ts）
 */
export const metricsApp = new Hono();

metricsApp.get("/metrics", async (c) =>
  c.body(await registry.metrics(), 200, { "Content-Type": registry.contentType })
);

export function resetMetricsForTesting(): void {
  trialEvents.reset();
  startAtZero();
}
