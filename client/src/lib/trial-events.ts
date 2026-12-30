"use client";
import { hasEarlierTextWork } from "./text-works";

type EventName = "text_open" | "first_stroke" | "finish";
export type EventTool = "finger" | "pen" | "mouse";

/** Pointer Events の種類から。電池も通信もないタッチペンは touch（指）に見える */
export function toEventTool(pointerType: string): EventTool {
  if (pointerType === "pen") return "pen";
  return pointerType === "touch" ? "finger" : "mouse";
}

/**
 * お試しの計測を送る関数を作る。画面を開くたびに1つ作り、同じ出来事は1回だけ送る。
 * 利用者や端末を見分ける ID は作らず、Cookie も付けない。送れなくても、書くのを妨げない
 */
export function createTrialReporter(text: string) {
  // 書き始めると今日のものが増えるので、開いたときに確かめておく
  const returning = hasEarlierTextWork();
  const sent = new Set<EventName>();

  return function report(event: EventName, tool?: EventTool): void {
    if (sent.has(event)) return;
    sent.add(event);
    void fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, text, tool, returning }),
      credentials: "omit",
      // すぐに次の画面へ移っても送り終える
      keepalive: true,
    }).catch(() => undefined);
  };
}

export type TrialReporter = ReturnType<typeof createTrialReporter>;
