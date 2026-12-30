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

/** ツールバーで選べる太さ（筆圧をかける前。線の太さは width × (0.3 + 1.4 × 筆圧)） */
export const PEN_WIDTHS = [
  { label: "細", value: 1.5 },
  { label: "中", value: 3 },
  { label: "太", value: 6 },
] as const;

export const DEFAULT_PEN: PenStyle = { color: PEN_COLORS[0].value, width: PEN_WIDTHS[1].value };

/** 1ページの大きさ（論理 px）。画面では幅に合わせて縮める。高さは罫線14段分 */
export const PAGE_WIDTH = 1200;
export const PAGE_HEIGHT = 1680;
/** ページ数の上限（backend の MAX_PAGES と同じ） */
export const MAX_PAGES = 20;

/** 紙は生成り、罫線は朱（罫線は画面に見せるだけで、保存する PNG には入れない） */
const PAPER_COLOR = KINARI;
const GUIDE_COLOR = "rgba(184, 64, 47, 0.3)";
/** 罫線の1段の高さ */
const GUIDE_ROW_HEIGHT = 120;

/**
 * 筆圧で線の太さを変える割合。万年筆・つけペンのように、軽く払えば細く（0.3倍）、強く押せば太く（1.7倍）なる。
 * マウスは筆圧が 0.5 になるので、選んだ太さのままになる
 */
const MIN_PRESSURE_SCALE = 0.3;
const MAX_PRESSURE_SCALE = 1.7;
/** 筆圧を均す強さ（新しい値をどれだけ取り込むか）。小さいほど太さがゆっくり変わる */
const PRESSURE_SMOOTHING = 0.3;
/** 点のあいだが離れているとき、曲線で補う点の間隔（px） */
const CURVE_STEP = 2;

function pressureScale(pressure: number): number {
  const p = Math.min(1, Math.max(0, pressure));
  return MIN_PRESSURE_SCALE + (MAX_PRESSURE_SCALE - MIN_PRESSURE_SCALE) * p;
}

/**
 * 1画の各点での線の半径。筆圧のぶれで太さががたつかないよう、前の点からの値で均す。
 * 書き始めの筆圧は低いことが多いので、入りは細く、だんだん太くなる
 */
function strokeRadii(points: Point[], width: number): number[] {
  let pressure = points[0]?.p ?? 0.5;
  return points.map((point, i) => {
    if (i > 0) pressure += (point.p - pressure) * PRESSURE_SMOOTHING;
    return (width * pressureScale(pressure)) / 2;
  });
}

interface Disc {
  x: number;
  y: number;
  r: number;
}

/**
 * 点を Catmull-Rom の曲線でつなぎ、CURVE_STEP ごとに補った円の並びにする。
 * 速く書いて点がまばらになっても、角ばらずに曲がる
 */
function smoothDiscs(points: Point[], radii: number[]): Disc[] {
  const discs: Disc[] = [{ x: points[0]!.x, y: points[0]!.y, r: radii[0]! }];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[Math.min(points.length - 1, i + 2)]!;
    const steps = Math.max(1, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / CURVE_STEP));
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const curve = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      discs.push({
        x: curve(p0.x, p1.x, p2.x, p3.x),
        y: curve(p0.y, p1.y, p2.y, p3.y),
        r: radii[i]! + (radii[i + 1]! - radii[i]!) * t,
      });
    }
  }
  return discs;
}

/**
 * 半径の違う2つの円と、その両側の接線で囲んだ形（太さが変わる線の1区間）を塗る。
 * 区間ごとに円で丸めるので、つなぎ目に段や隙間ができない
 */
function fillSegment(ctx: CanvasRenderingContext2D, a: Disc, b: Disc): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
  ctx.fill();
  // 片方の円がもう片方を含むときは、接線がない
  if (d <= Math.abs(a.r - b.r) || d === 0) return;
  const ux = dx / d;
  const uy = dy / d;
  const s = (a.r - b.r) / d;
  const c = Math.sqrt(1 - s * s);
  // 円の中心から接点への向き（線の両側）
  const v1x = ux * s - uy * c;
  const v1y = uy * s + ux * c;
  const v2x = ux * s + uy * c;
  const v2y = uy * s - ux * c;
  ctx.beginPath();
  ctx.moveTo(a.x + a.r * v1x, a.y + a.r * v1y);
  ctx.lineTo(b.x + b.r * v1x, b.y + b.r * v1y);
  ctx.lineTo(b.x + b.r * v2x, b.y + b.r * v2y);
  ctx.lineTo(a.x + a.r * v2x, a.y + a.r * v2y);
  ctx.closePath();
  ctx.fill();
}

/** 紙の罫線。four-line は英語のノートの4線、lined は横罫、plain は無地（backend の Ruling と同じ） */
export type Ruling = "four-line" | "lined" | "plain";

export const RULINGS: readonly { value: Ruling; label: string }[] = [
  { value: "four-line", label: "4線" },
  { value: "lined", label: "横罫" },
  { value: "plain", label: "無地" },
];

export const DEFAULT_RULING: Ruling = "four-line";

export function isRuling(value: unknown): value is Ruling {
  return RULINGS.some((r) => r.value === value);
}

/** 1段の中で線を引く位置（段の高さに対する割合）と、点線にする線 */
const RULING_LINES: Record<Ruling, { at: number[]; dashed: number[] }> = {
  // 英語のノートの4線。上から2本目は点線で、2本目と3本目の間が小文字の高さ
  "four-line": { at: [0.2, 0.4, 0.6, 0.8], dashed: [1] },
  // 普通のノートの横罫。1段に1本
  lined: { at: [0.75], dashed: [] },
  plain: { at: [], dashed: [] },
};

/** 罫線を引く。scale は段の高さの倍率 */
function drawRuling(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  ruling: Ruling,
  scale: number
): void {
  const rowHeight = GUIDE_ROW_HEIGHT * scale;
  const { at, dashed } = RULING_LINES[ruling];
  if (at.length === 0) return;
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = GUIDE_COLOR;
  for (let top = 0; top + rowHeight <= height; top += rowHeight) {
    at.forEach((ratio, i) => {
      const y = top + rowHeight * ratio;
      ctx.setLineDash(dashed.includes(i) ? [6, 6] : []);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    });
  }
  ctx.restore();
}

/** なぞるために敷くお手本の字体（trace-font.ts で shakyo から配る） */
export const TRACE_FONT = "Andika";
const TRACE_COLOR = "rgba(43, 38, 33, 0.2)";
/** お手本を敷くときの左右の余白 */
const TRACE_MARGIN = 60;
/** 小文字の高さ（段の高さに対する割合）。4線の2本目と3本目の間 */
const TRACE_X_HEIGHT = 0.2;

/** 幅に収まるよう、単語の切れ目で折り返す */
function wrapWords(ctx: CanvasRenderingContext2D, line: string, maxWidth: number): string[] {
  const rows: string[] = [];
  let row = "";
  for (const word of line.split(" ")) {
    const next = row ? `${row} ${word}` : word;
    if (row && ctx.measureText(next).width > maxWidth) {
      rows.push(row);
      row = word;
    } else {
      row = next;
    }
  }
  rows.push(row);
  return rows;
}

/** なぞれるように、お手本を罫線に合わせて薄く敷く。lines は改行で区切る */
function drawTrace(ctx: CanvasRenderingContext2D, width: number, ruling: Ruling, scale: number, lines: string): void {
  const rowHeight = GUIDE_ROW_HEIGHT * scale;
  const baseline = ruling === "lined" ? RULING_LINES.lined.at[0]! : 0.6;
  ctx.save();
  ctx.fillStyle = TRACE_COLOR;
  // 小文字の高さが罫線に合うよう、字の大きさを決める
  ctx.font = `100px "${TRACE_FONT}"`;
  const xHeight = ctx.measureText("x").actualBoundingBoxAscent;
  ctx.font = `${(100 * rowHeight * TRACE_X_HEIGHT) / xHeight}px "${TRACE_FONT}"`;
  lines
    .split("\n")
    .flatMap((line) => wrapWords(ctx, line, width - TRACE_MARGIN * 2))
    .forEach((row, i) => ctx.fillText(row, TRACE_MARGIN, rowHeight * (i + baseline)));
  ctx.restore();
}

/** 1画を描く。座標は全ページ共通なので、ページに描くときは呼ぶ側で原点をずらしておく */
export function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke): void {
  const { points, color, width } = stroke;
  if (points.length === 0) return;
  ctx.save();
  ctx.fillStyle = color;
  const discs = smoothDiscs(points, strokeRadii(points, width));
  const [first] = discs;
  // 点を打っただけの画も残す
  ctx.beginPath();
  ctx.arc(first!.x, first!.y, first!.r, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 1; i < discs.length; i++) fillSegment(ctx, discs[i - 1]!, discs[i]!);
  ctx.restore();
}

/**
 * 書いている最中の1画の、最後の点（fromIndex から先）だけを描き足す。
 * 筆圧の均し方は画の頭から数えるので、半径は画全体から求める。曲線で補うのは書き終えて描き直すときだけ
 */
export function drawStrokeTail(ctx: CanvasRenderingContext2D, stroke: Stroke, fromIndex: number): void {
  const { points, color, width } = stroke;
  if (points.length === 0) return;
  const radii = strokeRadii(points, width);
  const disc = (i: number): Disc => ({ x: points[i]!.x, y: points[i]!.y, r: radii[i]! });
  ctx.save();
  ctx.fillStyle = color;
  if (fromIndex === 0) {
    const first = disc(0);
    ctx.beginPath();
    ctx.arc(first.x, first.y, first.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = Math.max(1, fromIndex); i < points.length; i++) fillSegment(ctx, disc(i - 1), disc(i));
  ctx.restore();
}

/** その画が、y が top〜bottom の範囲（線の太さの分を含む）にかかるか */
function strokeIntersects(stroke: Stroke, top: number, bottom: number): boolean {
  // 筆圧が最大のときの太さ（width × 1.7）の分だけ広く見る
  const margin = stroke.width * MAX_PRESSURE_SCALE;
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
  const reach = radius + (stroke.width * MAX_PRESSURE_SCALE) / 2;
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
 * 1ページ分（紙・罫線・そのページにかかる筆跡）を描く。
 * ctx の原点はそのページの左上にしておく。ページをまたぐ画は両方のページに描かれる。
 */
export function renderPage(
  ctx: CanvasRenderingContext2D,
  strokes: Stroke[],
  pageIndex: number,
  width: number,
  pageHeight: number,
  options: { ruling: Ruling; rulingScale?: number; trace?: string }
): void {
  ctx.save();
  ctx.fillStyle = PAPER_COLOR;
  ctx.fillRect(0, 0, width, pageHeight);
  ctx.restore();
  const { ruling, rulingScale = 1, trace } = options;
  drawRuling(ctx, width, pageHeight, ruling, rulingScale);
  if (trace && pageIndex === 0) drawTrace(ctx, width, ruling, rulingScale, trace);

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
 * 保存する画像の縮尺。画像は一覧のサムネイル（カードでも幅 300px ほど）にしか使わないので半分にし、送る量を減らす
 * （詳細画面は筆跡から描き直すので、画像の大きさは関係ない）
 */
export const THUMBNAIL_SCALE = 0.5;

/**
 * 保存用の PNG（data URL）を作る。1ページ目だけを、罫線を入れずに、THUMBNAIL_SCALE の大きさで描く。
 * iPad の Safari は大きすぎる canvas を作れないため、全ページを1枚にはしない（詳細画面は筆跡から描き直す）
 */
export function firstPageToPngDataUrl(strokes: Stroke[], width: number, pageHeight: number): string {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * THUMBNAIL_SCALE);
  canvas.height = Math.round(pageHeight * THUMBNAIL_SCALE);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas を使えません");
  // 筆跡の座標（width × pageHeight）のまま描き、全体を縮める
  ctx.scale(canvas.width / width, canvas.height / pageHeight);
  // 罫線は画面に出すだけで、画像には入れない
  renderPage(ctx, strokes, 0, width, pageHeight, { ruling: "plain" });
  return canvas.toDataURL("image/png");
}
