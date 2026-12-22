"use client";
import { useEffect, useRef, type PointerEvent } from "react";
import Box from "@mui/material/Box";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  drawStroke,
  renderWriting,
  type Point,
  type Stroke,
} from "@/lib/handwriting";

interface Props {
  strokes: Stroke[];
  onChange: (strokes: Stroke[]) => void;
}

// マウスと指は筆圧が取れない（取れても意味がない）ので、真ん中の値にそろえる
const DEFAULT_PRESSURE = 0.5;

function round(value: number, digits: number): number {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
}

/**
 * 英文を手書きする canvas。ペン・指・マウスで書ける。
 * 書いた筆跡は1画ごとに onChange で親に渡す（親が持つ strokes が正）。
 */
export default function HandwritingCanvas({ strokes, onChange }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const currentStrokeRef = useRef<Stroke | null>(null);
  const activePointerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);
  // ペンで書いたことがあれば、手のひらが触れても線にならないよう指の入力を無視する
  const penSeenRef = useRef(false);

  // 筆跡が変わったら（1画書いた・元に戻した・全部消した）描き直す
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = CANVAS_WIDTH * dpr;
    canvas.height = CANVAS_HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderWriting(ctx, strokes, CANVAS_WIDTH, CANVAS_HEIGHT, { guides: true });
    if (strokes.length === 0) startTimeRef.current = null;
  }, [strokes]);

  function toPoint(e: PointerEvent<HTMLCanvasElement> | globalThis.PointerEvent): Point {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const startTime = startTimeRef.current ?? e.timeStamp;
    return {
      x: round(((e.clientX - rect.left) * CANVAS_WIDTH) / rect.width, 1),
      y: round(((e.clientY - rect.top) * CANVAS_HEIGHT) / rect.height, 1),
      t: Math.max(0, Math.round(e.timeStamp - startTime)),
      p: e.pointerType === "pen" ? round(e.pressure, 2) : DEFAULT_PRESSURE,
    };
  }

  function handlePointerDown(e: PointerEvent<HTMLCanvasElement>) {
    if (activePointerRef.current !== null) return;
    if (e.pointerType === "touch" && penSeenRef.current) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.pointerType === "pen") penSeenRef.current = true;

    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerRef.current = e.pointerId;
    if (startTimeRef.current === null) startTimeRef.current = e.timeStamp;

    const point = toPoint(e);
    currentStrokeRef.current = [point];
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) drawStroke(ctx, [point]);
  }

  function handlePointerMove(e: PointerEvent<HTMLCanvasElement>) {
    if (e.pointerId !== activePointerRef.current) return;
    const stroke = currentStrokeRef.current;
    const ctx = canvasRef.current?.getContext("2d");
    if (!stroke || !ctx) return;
    // 速く書いたときも線が角張らないよう、間引かれた分の点も拾う
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
    for (const event of events.length > 0 ? events : [e.nativeEvent]) {
      const point = toPoint(event);
      const previous = stroke[stroke.length - 1]!;
      if (point.x === previous.x && point.y === previous.y) continue;
      stroke.push(point);
      drawStroke(ctx, [previous, point]);
    }
  }

  function finishStroke(e: PointerEvent<HTMLCanvasElement>) {
    if (e.pointerId !== activePointerRef.current) return;
    activePointerRef.current = null;
    const stroke = currentStrokeRef.current;
    currentStrokeRef.current = null;
    if (stroke && stroke.length > 0) onChange([...strokes, stroke]);
  }

  return (
    <Box
      component="canvas"
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishStroke}
      onPointerCancel={finishStroke}
      aria-label="手書きの入力欄"
      sx={{
        display: "block",
        width: "100%",
        aspectRatio: `${CANVAS_WIDTH} / ${CANVAS_HEIGHT}`,
        // 書いている最中に画面がスクロール・拡大しないようにする
        touchAction: "none",
        userSelect: "none",
        border: 1,
        borderColor: "divider",
        borderRadius: 2,
        cursor: "crosshair",
        bgcolor: "#ffffff",
      }}
    />
  );
}
