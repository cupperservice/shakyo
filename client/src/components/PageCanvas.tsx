"use client";
import { useEffect, useRef, useState, type PointerEventHandler } from "react";
import Box from "@mui/material/Box";
import { renderPage, type Ruling, type Stroke } from "@/lib/handwriting";
import { KINARI } from "@/lib/washi";

interface Props {
  strokes: Stroke[];
  pageIndex: number;
  width: number;
  pageHeight: number;
  ruling: Ruling;
  /** 罫線の間隔の倍率 */
  rulingScale?: number;
  /** なぞるために薄く敷くお手本（改行で行を分ける） */
  trace?: string;
  /** 書けるページなら true（Pointer Events を受け、指のスクロールは通す） */
  interactive?: boolean;
  /** 書けるページでのカーソル（消しゴムのときは変える） */
  cursor?: string;
  /** 指でも書くなら true（指でスクロールさせない） */
  fingerDrawing?: boolean;
  onPointerDown?: PointerEventHandler<HTMLCanvasElement>;
  onPointerMove?: PointerEventHandler<HTMLCanvasElement>;
  onPointerUp?: PointerEventHandler<HTMLCanvasElement>;
}

// 高解像度の画面でも、canvas のメモリが増えすぎないよう2倍までにする
const MAX_PIXEL_RATIO = 2;
// 画面に入る少し前に描き始めて、スクロールしたときに白く見えないようにする
const PRELOAD_MARGIN = "100% 0px";

/**
 * 1ページ分の canvas。
 * iPad の Safari は canvas のメモリの合計に上限があり、20ページ分を高解像度で持つと超えるため、
 * 画面の近くにあるときだけ canvas を作り、離れたら捨てる。
 */
export default function PageCanvas({
  strokes,
  pageIndex,
  width,
  pageHeight,
  ruling,
  rulingScale = 1,
  trace,
  interactive = false,
  cursor = "crosshair",
  fingerDrawing = false,
  onPointerDown,
  onPointerMove,
  onPointerUp,
}: Props) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(pageIndex === 0);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const observer = new IntersectionObserver(
      ([entry]) => setNear(entry?.isIntersecting ?? false),
      { rootMargin: PRELOAD_MARGIN }
    );
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!near || !canvas || !ctx) return;
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    if (canvas.width !== width * ratio) canvas.width = width * ratio;
    if (canvas.height !== pageHeight * ratio) canvas.height = pageHeight * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    renderPage(ctx, strokes, pageIndex, width, pageHeight, { ruling, rulingScale, trace });
  }, [near, strokes, pageIndex, width, pageHeight, ruling, rulingScale, trace]);

  // 外したときにメモリをすぐ返すよう、大きさを0にする（Safari は GC まで持ち続けることがある）
  useEffect(() => {
    if (!near) return;
    const canvas = canvasRef.current;
    return () => {
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
  }, [near]);

  return (
    <Box
      ref={wrapperRef}
      data-page-index={pageIndex}
      sx={{
        position: "relative",
        width: "100%",
        aspectRatio: `${width} / ${pageHeight}`,
        bgcolor: KINARI,
        border: 1,
        borderColor: "divider",
        borderRadius: 0.5,
        boxShadow: "0 8px 24px rgba(60, 40, 20, 0.06)",
        overflow: "hidden",
      }}
    >
      {near && (
        <Box
          component="canvas"
          ref={canvasRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          // 画面に触れる前から位置が分かるペンでは、近づいた時点でスクロールを止めておく
          // （touch-action は触れた瞬間の値が使われる。離れたら sx の値に戻す）
          onPointerEnter={(e) => {
            if (interactive && e.pointerType === "pen") e.currentTarget.style.touchAction = "none";
          }}
          onPointerLeave={(e) => {
            e.currentTarget.style.touchAction = "";
          }}
          aria-label={`${pageIndex + 1}ページ目`}
          sx={{
            display: "block",
            width: "100%",
            height: "100%",
            // 指で書かないときは、指を縦のスクロールに使う。触れるまで位置の分からないペンで
            // スクロールしないようにするのは HandwritingCanvas の役目
            touchAction: !interactive ? "auto" : fingerDrawing ? "none" : "pan-y",
            userSelect: "none",
            WebkitUserSelect: "none",
            WebkitTouchCallout: "none",
            cursor: interactive ? cursor : "default",
          }}
        />
      )}
    </Box>
  );
}
