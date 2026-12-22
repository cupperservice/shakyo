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

/** 1画（ペンを下ろしてから上げるまで）の点の並び */
export type Stroke = Point[];

/** 1ページの大きさ（論理 px）。画面では幅に合わせて縮める。高さは4線14段分 */
export const PAGE_WIDTH = 1200;
export const PAGE_HEIGHT = 1680;
/** ページ数の上限（backend の MAX_PAGES と同じ） */
export const MAX_PAGES = 20;

const INK_COLOR = "#1a1a1a";
const PAPER_COLOR = "#ffffff";
const GUIDE_COLOR = "#c5cae9";
const BASE_LINE_WIDTH = 3;
/** 英語のノートの4線の、1段の高さ */
const GUIDE_ROW_HEIGHT = 120;

/** 筆圧で線の太さを変える。マウスは筆圧が 0.5 になるので、BASE_LINE_WIDTH のままになる */
function lineWidth(pressure: number): number {
  return BASE_LINE_WIDTH * (0.5 + pressure);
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
  const [first] = stroke;
  if (!first) return;
  ctx.save();
  ctx.strokeStyle = INK_COLOR;
  ctx.fillStyle = INK_COLOR;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (stroke.length === 1) {
    // 点を打っただけの画も残す
    ctx.beginPath();
    ctx.arc(first.x, first.y, lineWidth(first.p) / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    for (let i = 1; i < stroke.length; i++) {
      const from = stroke[i - 1]!;
      const to = stroke[i]!;
      ctx.lineWidth = lineWidth((from.p + to.p) / 2);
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
  const margin = BASE_LINE_WIDTH * 2;
  return stroke.some((point) => point.y >= top - margin && point.y <= bottom + margin);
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
    for (const point of stroke) {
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
