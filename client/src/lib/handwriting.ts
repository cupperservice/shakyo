import { KINARI } from "./washi";

/**
 * 筆跡の1点。x・y は全ページを縦につなげた座標（px。2ページ目の y は PAGE_HEIGHT から始まる）、
 * t は書き始めからの経過ミリ秒、p は筆圧（0〜1）
 */
export interface Point {
  x: number;
  y: number;
  t: number;
  p: number;
}

/** 1画（ペンを下ろしてから上げるまで）。color は "#rrggbb"、width は筆圧をかける前の線の太さ */
export interface Stroke {
  color: string;
  width: number;
  points: Point[];
}

/** ペンの色と太さ */
export interface PenStyle {
  color: string;
  width: number;
}

/** ツールバーで選べる色 */
export const PEN_COLORS = [
  { label: "黒", value: "#1a1a1a" },
  { label: "青", value: "#1565c0" },
  { label: "赤", value: "#d32f2f" },
  { label: "緑", value: "#2e7d32" },
  { label: "オレンジ", value: "#ef6c00" },
  { label: "紫", value: "#6a1b9a" },
] as const;

/** ツールバーで選べる太さ（筆圧をかける前。線の太さは width × (0.5 + 筆圧)） */
export const PEN_WIDTHS = [
  { label: "細", value: 1.5 },
  { label: "中", value: 3 },
  { label: "太", value: 6 },
] as const;

export const DEFAULT_PEN: PenStyle = { color: PEN_COLORS[0].value, width: PEN_WIDTHS[1].value };

/** 1ページの大きさ（論理 px）。画面では幅に合わせて縮める。高さは4線14段分 */
export const PAGE_WIDTH = 1200;
export const PAGE_HEIGHT = 1680;
/** ページ数の上限（backend の MAX_PAGES と同じ） */
export const MAX_PAGES = 20;

/** 紙は生成り、4線は朱（4線は画面に見せるだけで、保存する PNG には入れない） */
const PAPER_COLOR = KINARI;
const GUIDE_COLOR = "rgba(184, 64, 47, 0.3)";
/** 英語のノートの4線の、1段の高さ */
const GUIDE_ROW_HEIGHT = 120;

/** 筆圧で線の太さを変える。マウスは筆圧が 0.5 になるので、選んだ太さのままになる */
function lineWidth(width: number, pressure: number): number {
  return width * (0.5 + pressure);
}

/** 英語のノートのような4線（上から2本目と3本目の間が小文字の高さ）を引く */
function drawGuides(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = GUIDE_COLOR;
  for (let top = 0; top + GUIDE_ROW_HEIGHT <= height; top += GUIDE_ROW_HEIGHT) {
    const lines = [0.2, 0.4, 0.6, 0.8].map((r) => top + GUIDE_ROW_HEIGHT * r);
    lines.forEach((y, i) => {
      ctx.setLineDash(i === 1 ? [6, 6] : []);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    });
  }
  ctx.restore();
}

/** 1画を描く。座標は全ページ共通なので、ページに描くときは呼ぶ側で原点をずらしておく */
export function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke): void {
  const { points, color, width } = stroke;
  const [first] = points;
  if (!first) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (points.length === 1) {
    // 点を打っただけの画も残す
    ctx.beginPath();
    ctx.arc(first.x, first.y, lineWidth(width, first.p) / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    for (let i = 1; i < points.length; i++) {
      const from = points[i - 1]!;
      const to = points[i]!;
      ctx.lineWidth = lineWidth(width, (from.p + to.p) / 2);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** その画が、y が top〜bottom の範囲（線の太さの分を含む）にかかるか */
function strokeIntersects(stroke: Stroke, top: number, bottom: number): boolean {
  // 筆圧が最大のときの太さ（width × 1.5）の分だけ広く見る
  const margin = stroke.width * 1.5;
  return stroke.points.some((point) => point.y >= top - margin && point.y <= bottom + margin);
}

/** 点 (x, y) から線分 a–b までの距離 */
function distanceToSegment(x: number, y: number, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / lengthSquared));
  return Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy));
}

/** 消しゴム用。(x, y) から radius 以内（線の太さの分を含む）に線が通っているか */
export function strokeHitsPoint(stroke: Stroke, x: number, y: number, radius: number): boolean {
  const reach = radius + stroke.width * 0.75;
  const { points } = stroke;
  if (points.length === 1) {
    return Math.hypot(x - points[0]!.x, y - points[0]!.y) <= reach;
  }
  for (let i = 1; i < points.length; i++) {
    if (distanceToSegment(x, y, points[i - 1]!, points[i]!) <= reach) return true;
  }
  return false;
}

/**
 * 1ページ分（紙・4線・そのページにかかる筆跡）を描く。
 * ctx の原点はそのページの左上にしておく。ページをまたぐ画は両方のページに描かれる。
 */
export function renderPage(
  ctx: CanvasRenderingContext2D,
  strokes: Stroke[],
  pageIndex: number,
  width: number,
  pageHeight: number,
  options: { guides: boolean }
): void {
  ctx.save();
  ctx.fillStyle = PAPER_COLOR;
  ctx.fillRect(0, 0, width, pageHeight);
  ctx.restore();
  if (options.guides) drawGuides(ctx, width, pageHeight);

  const top = pageIndex * pageHeight;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, pageHeight);
  ctx.clip();
  ctx.translate(0, -top);
  for (const stroke of strokes) {
    if (strokeIntersects(stroke, top, top + pageHeight)) drawStroke(ctx, stroke);
  }
  ctx.restore();
}

/** 筆跡が使っているページ数（何も書いていなければ1） */
export function usedPageCount(strokes: Stroke[], pageHeight: number): number {
  let maxY = 0;
  for (const stroke of strokes) {
    for (const point of stroke.points) {
      if (point.y > maxY) maxY = point.y;
    }
  }
  return Math.min(MAX_PAGES, Math.max(1, Math.floor(maxY / pageHeight) + 1));
}

/**
 * 保存用の PNG（data URL）を作る。1ページ目だけを、4線を入れずに描く。
 * iPad の Safari は大きすぎる canvas を作れないため、全ページを1枚にはしない（詳細画面は筆跡から描き直す）
 */
export function firstPageToPngDataUrl(strokes: Stroke[], width: number, pageHeight: number): string {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = pageHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas を使えません");
  renderPage(ctx, strokes, 0, width, pageHeight, { guides: false });
  return canvas.toDataURL("image/png");
}
