"use client";
import { useState } from "react";
import type { Stroke } from "./handwriting";

// 元に戻せる回数。画のオブジェクトは使い回すので、1回分は配列1つの大きさですむ
const MAX_HISTORY = 500;

/** 筆跡と、元に戻すための履歴（1画書く・消しゴム・全部消す、のどれも1回ずつ戻せる） */
export function useStrokeHistory(initial: Stroke[]) {
  const [strokes, setStrokes] = useState<Stroke[]>(initial);
  // 変える前の筆跡を積んでおく
  const [history, setHistory] = useState<Stroke[][]>([]);

  function change(next: Stroke[]): void {
    setHistory((prev) => [...prev, strokes].slice(-MAX_HISTORY));
    setStrokes(next);
  }

  /** 1つ戻し、戻したあとの筆跡を返す */
  function undo(): Stroke[] {
    const previous = history[history.length - 1];
    if (!previous) return strokes;
    setHistory(history.slice(0, -1));
    setStrokes(previous);
    return previous;
  }

  /** 履歴ごと入れ替える（読み込んだとき・はじめからやり直すとき） */
  function reset(next: Stroke[]): void {
    setHistory([]);
    setStrokes(next);
  }

  return { strokes, change, undo, reset, canUndo: history.length > 0 };
}
