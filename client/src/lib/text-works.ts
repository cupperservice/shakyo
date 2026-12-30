"use client";
import { isRuling, type Point, type Ruling, type Stroke } from "./handwriting";
import { COPY_TEXTS } from "./texts";

// お手本を写したものは、サーバーに送らずこの端末の localStorage だけに置く
const KEY_PREFIX = "textWork:";

export interface TextWork {
  strokes: Stroke[];
  ruling: Ruling;
  /** 「書き終えた」を押したか */
  finished: boolean;
  /** 最後に書いた日時（ISO 8601） */
  updatedAt: string;
}

function isPoint(value: unknown): value is Point {
  if (typeof value !== "object" || value === null) return false;
  const point = value as Record<string, unknown>;
  return ["x", "y", "t", "p"].every((key) => Number.isFinite(point[key]));
}

function isStroke(value: unknown): value is Stroke {
  if (typeof value !== "object" || value === null) return false;
  const { color, width, points } = value as Record<string, unknown>;
  return typeof color === "string" && Number.isFinite(width) && Array.isArray(points) && points.every(isPoint);
}

/** 残してあるものを読む。なければ、または壊れていれば null */
export function loadTextWork(slug: string): TextWork | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY_PREFIX + slug) ?? "null");
    if (typeof saved !== "object" || saved === null) return null;
    const { strokes, ruling, finished, updatedAt } = saved as Record<string, unknown>;
    if (!Array.isArray(strokes) || strokes.length === 0 || !strokes.every(isStroke) || !isRuling(ruling)) return null;
    return {
      strokes,
      ruling,
      finished: finished === true,
      updatedAt: typeof updatedAt === "string" ? updatedAt : "",
    };
  } catch {
    return null;
  }
}

/** 残す。何も書いていなければ消す。容量が足りないなどで残せなければ false */
export function saveTextWork(slug: string, work: Omit<TextWork, "updatedAt">): boolean {
  try {
    if (work.strokes.length === 0) localStorage.removeItem(KEY_PREFIX + slug);
    else {
      const saved: TextWork = { ...work, updatedAt: new Date().toISOString() };
      localStorage.setItem(KEY_PREFIX + slug, JSON.stringify(saved));
    }
    return true;
  } catch {
    return false;
  }
}

/** 前の日まで（端末の日付）に書いたものが、どれか1つでも残っているか */
export function hasEarlierTextWork(now: Date = new Date()): boolean {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return COPY_TEXTS.some(({ slug }) => {
    const work = loadTextWork(slug);
    return work !== null && Date.parse(work.updatedAt) < today;
  });
}
