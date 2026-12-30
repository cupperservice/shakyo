/** お試しの計測で受け取る出来事 */
export const EVENT_NAMES = ["text_open", "first_stroke", "finish"] as const;
export type EventName = (typeof EVENT_NAMES)[number];

/** 書いた道具。指と同じに見えるタッチペンは finger になる */
export const EVENT_TOOLS = ["finger", "pen", "mouse"] as const;
export type EventTool = (typeof EVENT_TOOLS)[number];

/** お手本の slug。client の src/lib/texts.ts と同じにする（E2E テストが、一覧のすべてを受け取れることを確かめる） */
export const TEXT_SLUGS: ReadonlySet<string> = new Set([
  "sail-my-ship",
  "octobers",
  "looking-at-the-stars",
  "trust-thyself",
  "frittered-away",
  "thing-with-feathers",
  "best-of-times",
  "to-be",
  "you-do-not-observe",
  "begin-at-the-beginning",
]);

export interface TrialEvent {
  event: EventName;
  text: string;
  /** text_open ではない。finish でも、開き直して書き足さずに押したときはない */
  tool?: EventTool;
  /** 前の日までに書いたものが端末にあるか */
  returning: boolean;
}

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return (values as readonly unknown[]).includes(value);
}

const KEYS = new Set(["event", "text", "tool", "returning"]);

/** 決めた形のものだけを受け取る。Prometheus の系列を増やされないよう、それ以外は null */
export function parseTrialEvent(body: unknown): TrialEvent | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  if (Object.keys(body).some((key) => !KEYS.has(key))) return null;
  const { event, text, tool, returning } = body as Record<string, unknown>;
  if (!isOneOf(EVENT_NAMES, event) || typeof text !== "string" || !TEXT_SLUGS.has(text)) return null;
  if (typeof returning !== "boolean") return null;
  if (tool === undefined) return event === "first_stroke" ? null : { event, text, returning };
  if (event === "text_open" || !isOneOf(EVENT_TOOLS, tool)) return null;
  return { event, text, tool, returning };
}
