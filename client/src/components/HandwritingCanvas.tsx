"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import Box from "@mui/material/Box";
import PageCanvas from "./PageCanvas";
import {
  MAX_PAGES,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  drawStrokeTail,
  strokeHitsPoint,
  usedPageCount,
  type PenStyle,
  type Ruling,
  type Point,
  type Stroke,
} from "@/lib/handwriting";

/** pen は書く、eraser は触れた画を丸ごと消す */
export type ToolMode = "pen" | "eraser";

interface Props {
  strokes: Stroke[];
  /** 1画書き終えたとき、消しゴムをペンを上げたときに、1回だけ呼ぶ */
  onChange: (strokes: Stroke[]) => void;
  mode: ToolMode;
  pen: PenStyle;
  /** 紙の罫線 */
  ruling: Ruling;
  /** 指でも書くか。書かなければ指はスクロール */
  fingerDrawing: boolean;
  /** 端末がペンと見分けるもので触れたとき */
  onPenUsed: () => void;
  /** 1画書き終えたとき、その道具（Pointer Events の種類）を知らせる。onChange より先に呼ぶ */
  onStroke?: (pointerType: string) => void;
  /** 紙の枚数の上限 */
  maxPages?: number;
  /** 罫線の間隔の倍率 */
  rulingScale?: number;
  /** なぞるために薄く敷くお手本（改行で行を分ける）。筆跡には入らない */
  trace?: string;
  /** 見せるだけで書けないようにする */
  readOnly?: boolean;
}

// マウスと指は筆圧が取れないので、真ん中の値にそろえる
const DEFAULT_PRESSURE = 0.5;
// iPad のペンは1秒に数百点を送ってくる。これより近い点は捨てて、データを小さくする
const MIN_POINT_DISTANCE = 1.5;
// 消しゴムが届く半径（論理 px）
const ERASER_RADIUS = 12;

function round(value: number, digits: number): number {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 表示するページ数。書いた最後のページの下に、空のページを1枚出しておく */
export function visiblePageCount(strokes: Stroke[], maxPages: number = MAX_PAGES): number {
  if (strokes.length === 0) return 1;
  return Math.min(maxPages, usedPageCount(strokes, PAGE_HEIGHT) + 1);
}

/** Safari の Touch にだけある touchType（"stylus" なら Apple Pencil） */
function hasStylus(event: TouchEvent): boolean {
  return Array.from(event.changedTouches).some(
    (touch) => (touch as Touch & { touchType?: string }).touchType === "stylus"
  );
}

type PointerLike = {
  clientX: number;
  clientY: number;
  timeStamp: number;
  pressure: number;
  pointerType: string;
};

/**
 * 英文を手書きする縦に長い紙。ページを縦に並べ、最後のページに書くと次のページが増える。
 * ペンとマウスで書き（消しゴムも同じ）、指は fingerDrawing なら書き、そうでなければスクロールに使う。
 * 電池も通信もないタッチペンは、ブラウザからは指と見分けられないので指と同じに扱う。
 * 筆跡は親が持つ strokes が正で、変えたら onChange で親に渡す。
 */
export default function HandwritingCanvas({
  strokes,
  onChange,
  mode,
  pen,
  ruling,
  fingerDrawing,
  onPenUsed,
  onStroke,
  maxPages = MAX_PAGES,
  rulingScale,
  trace,
  readOnly = false,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const currentStrokeRef = useRef<Stroke | null>(null);
  const activePointerRef = useRef<number | null>(null);
  // 書いている最中の道具（"pen"・"touch"・"mouse"）
  const activeTypeRef = useRef<string | null>(null);
  const startTimeRef = useRef<number | null>(null);
  // 消しゴムでなぞっている最中の、消した残りの画（ペンを上げたら親に渡す）
  const [erasing, setErasing] = useState<Stroke[] | null>(null);
  const erasingRef = useRef<Stroke[] | null>(null);

  useEffect(() => {
    if (strokes.length === 0) startTimeRef.current = null;
  }, [strokes]);

  // ブラウザはペンの操作でもスクロールしようとする。
  // touch-action ではペンと指を分けられないため、ペンのときだけタッチの既定の動きを止める。
  // Safari は touchType で、ほかのブラウザは先に届く pointerdown の種類で見分ける
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const preventStylusScroll = (event: TouchEvent) => {
      if (!event.cancelable) return;
      if (hasStylus(event) || activeTypeRef.current === "pen") event.preventDefault();
    };
    const options = { passive: false } as const;
    container.addEventListener("touchstart", preventStylusScroll, options);
    container.addEventListener("touchmove", preventStylusScroll, options);
    return () => {
      container.removeEventListener("touchstart", preventStylusScroll);
      container.removeEventListener("touchmove", preventStylusScroll);
    };
  }, []);

  function toPoint(canvas: HTMLCanvasElement, pageIndex: number, e: PointerLike): Point {
    const rect = canvas.getBoundingClientRect();
    const startTime = startTimeRef.current ?? e.timeStamp;
    const localY = ((e.clientY - rect.top) * PAGE_HEIGHT) / rect.height;
    return {
      x: round(clamp(((e.clientX - rect.left) * PAGE_WIDTH) / rect.width, 0, PAGE_WIDTH), 1),
      y: round(clamp(pageIndex * PAGE_HEIGHT + localY, 0, maxPages * PAGE_HEIGHT), 1),
      t: Math.max(0, Math.round(e.timeStamp - startTime)),
      p: e.pointerType === "pen" ? round(e.pressure, 2) : DEFAULT_PRESSURE,
    };
  }

  /**
   * 書いている最中の線の、fromIndex から先を、そのページの canvas に直接描き足す
   * （1画書き終えたら全体を描き直し、そのとき点のあいだを曲線で補う）
   */
  function drawLive(canvas: HTMLCanvasElement, pageIndex: number, stroke: Stroke, fromIndex: number) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.save();
    ctx.translate(0, -pageIndex * PAGE_HEIGHT);
    drawStrokeTail(ctx, stroke, fromIndex);
    ctx.restore();
  }

  /** 消しゴムが触れた画を、なぞっている最中の残りから外す */
  function eraseAt(point: Point) {
    const remaining = erasingRef.current;
    if (!remaining) return;
    const next = remaining.filter((stroke) => !strokeHitsPoint(stroke, point.x, point.y, ERASER_RADIUS));
    if (next.length !== remaining.length) {
      erasingRef.current = next;
      setErasing(next);
    }
  }

  function coalescedEvents(e: PointerEvent<HTMLCanvasElement>): PointerLike[] {
    // 速く動かしたときも取りこぼさないよう、間引かれた分の位置も拾う
    const coalesced = e.nativeEvent.getCoalescedEvents?.() ?? [];
    return coalesced.length > 0 ? coalesced : [e.nativeEvent];
  }

  function handlePointerDown(pageIndex: number, e: PointerEvent<HTMLCanvasElement>) {
    if (readOnly) return;
    if (activePointerRef.current !== null) {
      // 手のひらが先に触れて線になりかけているときは、それを捨ててペンで書く。ほかの2本目は無視する
      if (e.pointerType !== "pen" || activeTypeRef.current !== "touch") return;
      currentStrokeRef.current = null;
      erasingRef.current = null;
      setErasing(null);
    }
    if (e.pointerType === "touch" && !fingerDrawing) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerRef.current = e.pointerId;
    activeTypeRef.current = e.pointerType;
    if (e.pointerType === "pen") onPenUsed();

    if (mode === "eraser") {
      erasingRef.current = strokes;
      setErasing(strokes);
      eraseAt(toPoint(e.currentTarget, pageIndex, e));
      return;
    }

    // t は最初の1画を書き始めたときからの経過時間
    if (startTimeRef.current === null) startTimeRef.current = e.timeStamp;
    const point = toPoint(e.currentTarget, pageIndex, e);
    const stroke = { ...pen, points: [point] };
    currentStrokeRef.current = stroke;
    drawLive(e.currentTarget, pageIndex, stroke, 0);
  }

  function handlePointerMove(pageIndex: number, e: PointerEvent<HTMLCanvasElement>) {
    if (e.pointerId !== activePointerRef.current) return;
    const canvas = e.currentTarget;

    if (mode === "eraser") {
      for (const event of coalescedEvents(e)) eraseAt(toPoint(canvas, pageIndex, event));
      return;
    }

    const stroke = currentStrokeRef.current;
    if (!stroke) return;
    const from = stroke.points.length;
    for (const event of coalescedEvents(e)) {
      const point = toPoint(canvas, pageIndex, event);
      const previous = stroke.points[stroke.points.length - 1]!;
      if (Math.hypot(point.x - previous.x, point.y - previous.y) < MIN_POINT_DISTANCE) continue;
      stroke.points.push(point);
    }
    if (stroke.points.length > from) drawLive(canvas, pageIndex, stroke, from);
  }

  function handlePointerUp(e: PointerEvent<HTMLCanvasElement>) {
    if (e.pointerId !== activePointerRef.current) return;
    activePointerRef.current = null;
    const pointerType = activeTypeRef.current ?? "mouse";
    activeTypeRef.current = null;

    const erased = erasingRef.current;
    if (erased) {
      erasingRef.current = null;
      setErasing(null);
      // 何も消さなかったときは、元に戻すの履歴を増やさない
      if (erased.length !== strokes.length) onChange(erased);
      return;
    }

    const stroke = currentStrokeRef.current;
    currentStrokeRef.current = null;
    if (!stroke || stroke.points.length === 0) return;
    // 筆圧が取れず、ずっと 0 を返すペンは、マウスと同じ太さにする
    if (pointerType === "pen" && stroke.points.every((point) => point.p === 0)) {
      for (const point of stroke.points) point.p = DEFAULT_PRESSURE;
    }
    onStroke?.(pointerType);
    onChange([...strokes, stroke]);
  }

  const shown = erasing ?? strokes;
  const pageCount = visiblePageCount(shown, maxPages);

  return (
    <Box ref={containerRef} sx={{ display: "grid", gap: 2 }}>
      {Array.from({ length: pageCount }, (_, pageIndex) => (
        <PageCanvas
          key={pageIndex}
          strokes={shown}
          pageIndex={pageIndex}
          width={PAGE_WIDTH}
          pageHeight={PAGE_HEIGHT}
          ruling={ruling}
          rulingScale={rulingScale}
          trace={trace}
          interactive={!readOnly}
          fingerDrawing={fingerDrawing}
          cursor={mode === "eraser" ? "cell" : "crosshair"}
          onPointerDown={(e) => handlePointerDown(pageIndex, e)}
          onPointerMove={(e) => handlePointerMove(pageIndex, e)}
          onPointerUp={handlePointerUp}
        />
      ))}
    </Box>
  );
}
