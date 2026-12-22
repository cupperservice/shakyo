"use client";
import { useEffect, useRef, type PointerEvent } from "react";
import Box from "@mui/material/Box";
import PageCanvas from "./PageCanvas";
import {
  MAX_PAGES,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  drawStroke,
  usedPageCount,
  type Point,
  type Stroke,
} from "@/lib/handwriting";

interface Props {
  strokes: Stroke[];
  onChange: (strokes: Stroke[]) => void;
}

// マウスは筆圧が取れないので、真ん中の値にそろえる
const DEFAULT_PRESSURE = 0.5;
// iPad のペンは1秒に数百点を送ってくる。これより近い点は捨てて、データを小さくする
const MIN_POINT_DISTANCE = 1.5;
const MAX_Y = MAX_PAGES * PAGE_HEIGHT;

function round(value: number, digits: number): number {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 表示するページ数。書いた最後のページの下に、空のページを1枚出しておく */
export function visiblePageCount(strokes: Stroke[]): number {
  if (strokes.length === 0) return 1;
  return Math.min(MAX_PAGES, usedPageCount(strokes, PAGE_HEIGHT) + 1);
}

/** Safari の Touch にだけある touchType（"stylus" なら Apple Pencil） */
function hasStylus(event: TouchEvent): boolean {
  return Array.from(event.changedTouches).some(
    (touch) => (touch as Touch & { touchType?: string }).touchType === "stylus"
  );
}

/**
 * 英文を手書きする縦に長い紙。ページを縦に並べ、最後のページに書くと次のページが増える。
 * Apple Pencil とマウスで書き、指はスクロールに使う。
 * 書いた筆跡は1画ごとに onChange で親に渡す（親が持つ strokes が正）。
 */
export default function HandwritingCanvas({ strokes, onChange }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const currentStrokeRef = useRef<Stroke | null>(null);
  const activePointerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);

  useEffect(() => {
    if (strokes.length === 0) startTimeRef.current = null;
  }, [strokes]);

  // Safari は Apple Pencil の操作でもスクロールしようとする。
  // touch-action ではペンと指を分けられないため、ペンのときだけタッチの既定の動きを止める
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const preventStylusScroll = (event: TouchEvent) => {
      if (hasStylus(event)) event.preventDefault();
    };
    const options = { passive: false } as const;
    container.addEventListener("touchstart", preventStylusScroll, options);
    container.addEventListener("touchmove", preventStylusScroll, options);
    return () => {
      container.removeEventListener("touchstart", preventStylusScroll);
      container.removeEventListener("touchmove", preventStylusScroll);
    };
  }, []);

  function toPoint(
    canvas: HTMLCanvasElement,
    pageIndex: number,
    e: { clientX: number; clientY: number; timeStamp: number; pressure: number; pointerType: string }
  ): Point {
    const rect = canvas.getBoundingClientRect();
    const startTime = startTimeRef.current ?? e.timeStamp;
    const localY = ((e.clientY - rect.top) * PAGE_HEIGHT) / rect.height;
    return {
      x: round(clamp(((e.clientX - rect.left) * PAGE_WIDTH) / rect.width, 0, PAGE_WIDTH), 1),
      y: round(clamp(pageIndex * PAGE_HEIGHT + localY, 0, MAX_Y), 1),
      t: Math.max(0, Math.round(e.timeStamp - startTime)),
      p: e.pointerType === "pen" ? round(e.pressure, 2) : DEFAULT_PRESSURE,
    };
  }

  /** 書いている最中の線を、そのページの canvas に直接描く（1画書き終えたら全体を描き直す） */
  function drawLive(canvas: HTMLCanvasElement, pageIndex: number, segment: Stroke) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.save();
    ctx.translate(0, -pageIndex * PAGE_HEIGHT);
    drawStroke(ctx, segment);
    ctx.restore();
  }

  function handlePointerDown(pageIndex: number, e: PointerEvent<HTMLCanvasElement>) {
    if (activePointerRef.current !== null) return;
    // 指はスクロールに使う
    if (e.pointerType === "touch") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerRef.current = e.pointerId;
    if (startTimeRef.current === null) startTimeRef.current = e.timeStamp;

    const point = toPoint(e.currentTarget, pageIndex, e);
    currentStrokeRef.current = [point];
    drawLive(e.currentTarget, pageIndex, [point]);
  }

  function handlePointerMove(pageIndex: number, e: PointerEvent<HTMLCanvasElement>) {
    if (e.pointerId !== activePointerRef.current) return;
    const stroke = currentStrokeRef.current;
    if (!stroke) return;
    const canvas = e.currentTarget;
    // 速く書いたときも線が角張らないよう、間引かれた分の点も拾う
    const coalesced = e.nativeEvent.getCoalescedEvents?.() ?? [];
    const events = coalesced.length > 0 ? coalesced : [e.nativeEvent];
    for (const event of events) {
      const point = toPoint(canvas, pageIndex, event);
      const previous = stroke[stroke.length - 1]!;
      if (Math.hypot(point.x - previous.x, point.y - previous.y) < MIN_POINT_DISTANCE) continue;
      stroke.push(point);
      drawLive(canvas, pageIndex, [previous, point]);
    }
  }

  function finishStroke(e: PointerEvent<HTMLCanvasElement>) {
    if (e.pointerId !== activePointerRef.current) return;
    activePointerRef.current = null;
    const stroke = currentStrokeRef.current;
    currentStrokeRef.current = null;
    if (stroke && stroke.length > 0) onChange([...strokes, stroke]);
  }

  const pageCount = visiblePageCount(strokes);

  return (
    <Box ref={containerRef} sx={{ display: "grid", gap: 2 }}>
      {Array.from({ length: pageCount }, (_, pageIndex) => (
        <PageCanvas
          key={pageIndex}
          strokes={strokes}
          pageIndex={pageIndex}
          width={PAGE_WIDTH}
          pageHeight={PAGE_HEIGHT}
          guides
          interactive
          onPointerDown={(e) => handlePointerDown(pageIndex, e)}
          onPointerMove={(e) => handlePointerMove(pageIndex, e)}
          onPointerUp={finishStroke}
        />
      ))}
    </Box>
  );
}
