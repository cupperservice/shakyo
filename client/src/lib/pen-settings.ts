"use client";
import { useEffect, useState } from "react";
import { DEFAULT_PEN, type PenStyle } from "./handwriting";

const STORAGE_KEY = "penStyle";
const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
// backend の MIN_STROKE_WIDTH・MAX_STROKE_WIDTH と同じ
const MIN_WIDTH = 0.5;
const MAX_WIDTH = 20;

function isPenStyle(value: unknown): value is PenStyle {
  if (typeof value !== "object" || value === null) return false;
  const { color, width } = value as Record<string, unknown>;
  return (
    typeof color === "string" &&
    COLOR_PATTERN.test(color) &&
    typeof width === "number" &&
    width >= MIN_WIDTH &&
    width <= MAX_WIDTH
  );
}

/** ペンの色と太さを、次に書くときも同じになるよう localStorage に残す */
export function usePenStyle(): [PenStyle, (style: PenStyle) => void] {
  const [style, setStyle] = useState<PenStyle>(DEFAULT_PEN);

  // サーバーで描いた HTML と食い違わないよう、読み込むのは画面に出てからにする
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
      if (isPenStyle(saved)) setStyle(saved);
    } catch {
      // 壊れた値なら、決まったペンのまま使う
    }
  }, []);

  function changeStyle(next: PenStyle) {
    setStyle(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  return [style, changeStyle];
}
