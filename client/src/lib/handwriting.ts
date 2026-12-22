/** 筆跡の1点。x・y は canvas 上の座標（px）、t は書き始めからの経過ミリ秒、p は筆圧（0〜1） */
export interface Point {
  x: number;
  y: number;
  t: number;
  p: number;
}

/** 1画（ペンを下ろしてから上げるまで）の点の並び */
export type Stroke = Point[];

/** 手書きの canvas の大きさ（論理 px）。画面では幅に合わせて縮める */
export const CANVAS_WIDTH = 1200;
export const CANVAS_HEIGHT = 600;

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
  for (let top = 0; top + GUIDE_ROW_HEIGHT <= height; top += GUIDE_ROW_HEIGHT) {
    const lines = [0.2, 0.4, 0.6, 0.8].map((r) => top + GUIDE_ROW_HEIGHT * r);
    lines.forEach((y, i) => {
      ctx.strokeStyle = GUIDE_COLOR;
      ctx.setLineDash(i === 1 ? [6, 6] : []);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    });
  }
  ctx.restore();
}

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

/** 紙・4線・筆跡をまとめて描く */
export function renderWriting(
  ctx: CanvasRenderingContext2D,
  strokes: Stroke[],
  width: number,
  height: number,
  options: { guides: boolean }
): void {
  ctx.save();
  ctx.fillStyle = PAPER_COLOR;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
  if (options.guides) drawGuides(ctx, width, height);
  for (const stroke of strokes) drawStroke(ctx, stroke);
}

/** 保存用の PNG（data URL）を作る。4線は入れず、紙と筆跡だけにする */
export function strokesToPngDataUrl(strokes: Stroke[], width: number, height: number): string {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas を使えません");
  renderWriting(ctx, strokes, width, height, { guides: false });
  return canvas.toDataURL("image/png");
}
