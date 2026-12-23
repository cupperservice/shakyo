import type { Point, Ruling, Stroke } from "../types/index.js";

export const MAX_TITLE_LENGTH = 100;
/** 幅と1ページの高さの上限（px） */
export const MAX_CANVAS_SIZE = 4096;
/** ページ数の上限（client は書くと自動でページを足す） */
export const MAX_PAGES = 20;
export const MAX_STROKES = 20_000;
export const MAX_TOTAL_POINTS = 300_000;
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
export const MIN_STROKE_WIDTH = 0.5;
export const MAX_STROKE_WIDTH = 20;
/** 色と太さを選べるようにする前の筆跡（点の配列だけ）に使う、黒・中のペン */
export const DEFAULT_STROKE_COLOR = "#1a1a1a";
export const DEFAULT_STROKE_WIDTH = 3;
/** POST /writings の本文の上限（画像の base64 と、最大 20 ページ分の筆跡の JSON が入る） */
export const MAX_WRITING_BODY_BYTES = 20 * 1024 * 1024;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const DATA_URL_PREFIX = "data:image/png;base64,";
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
// ulid が作る ID（Crockford base32 の26文字）
const WRITING_ID_PATTERN = /^[0-9A-HJKMNP-TV-Z]{26}$/;

export const RULINGS: readonly Ruling[] = ["four-line", "lined", "plain"];
/** 罫線を送ってこないとき（罫線を選べるようにする前の画面）は、それまでと同じ4線にする */
export const DEFAULT_RULING: Ruling = "four-line";

export interface WritingInput {
  title: string;
  width: number;
  /** 全ページを合わせた高さ（pageHeight の倍数） */
  height: number;
  /** 1ページの高さ。画像は1ページ目だけを描いたもの */
  pageHeight: number;
  ruling: Ruling;
  /** 新しく作るときに入れるグループ（なければ未分類）。編集では使わない（グループはそのまま） */
  groupId?: string;
  strokes: Stroke[];
  image: Uint8Array;
}

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function isValidWritingId(id: string): boolean {
  return WRITING_ID_PATTERN.test(id);
}

function isCanvasSize(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_CANVAS_SIZE;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function parsePoint(value: unknown): Point | null {
  if (typeof value !== "object" || value === null) return null;
  const { x, y, t, p } = value as Record<string, unknown>;
  if (!isFiniteNumber(x) || !isFiniteNumber(y) || !isFiniteNumber(t) || !isFiniteNumber(p)) {
    return null;
  }
  if (t < 0 || p < 0 || p > 1) return null;
  // 余計な属性は保存しない
  return { x, y, t, p };
}

const INVALID_STROKES = "筆跡の形式が正しくありません";

/**
 * S3 に保存済みの1画を、いまの形（{ color, width, points }）にする。
 * 色と太さを選べるようにする前は、点の配列だけを保存していた
 */
export function normalizeStoredStroke(raw: unknown): Stroke {
  if (Array.isArray(raw)) {
    return { color: DEFAULT_STROKE_COLOR, width: DEFAULT_STROKE_WIDTH, points: raw as Point[] };
  }
  return raw as Stroke;
}

/** 送られてきた1画の色・太さ・点の配列を取り出す。点の配列だけの古い形は黒・中にする */
function readStrokeShape(
  raw: unknown
): { color: string; width: number; rawPoints: unknown[] } | null {
  if (Array.isArray(raw)) {
    return { color: DEFAULT_STROKE_COLOR, width: DEFAULT_STROKE_WIDTH, rawPoints: raw };
  }
  if (typeof raw !== "object" || raw === null) return null;
  const { color, width, points } = raw as Record<string, unknown>;
  if (typeof color !== "string" || !COLOR_PATTERN.test(color)) return null;
  if (!isFiniteNumber(width) || width < MIN_STROKE_WIDTH || width > MAX_STROKE_WIDTH) return null;
  if (!Array.isArray(points)) return null;
  return { color: color.toLowerCase(), width, rawPoints: points };
}

function parseStrokes(value: unknown): ValidationResult<Stroke[]> {
  if (!Array.isArray(value)) return { ok: false, error: "筆跡の形式が正しくありません" };
  if (value.length === 0) return { ok: false, error: "何も書かれていません" };
  if (value.length > MAX_STROKES) return { ok: false, error: "画数が多すぎます" };

  const strokes: Stroke[] = [];
  let totalPoints = 0;
  for (const rawStroke of value) {
    const shape = readStrokeShape(rawStroke);
    if (!shape || shape.rawPoints.length === 0) return { ok: false, error: INVALID_STROKES };
    totalPoints += shape.rawPoints.length;
    if (totalPoints > MAX_TOTAL_POINTS) return { ok: false, error: "筆跡が長すぎます" };
    const points: Point[] = [];
    for (const rawPoint of shape.rawPoints) {
      const point = parsePoint(rawPoint);
      if (!point) return { ok: false, error: INVALID_STROKES };
      points.push(point);
    }
    strokes.push({ color: shape.color, width: shape.width, points });
  }
  return { ok: true, value: strokes };
}

/** PNG の base64（data URL でもよい）を読み、中身が PNG であることを確かめる */
export function parsePngBase64(value: unknown): ValidationResult<Uint8Array> {
  if (typeof value !== "string") return { ok: false, error: "画像がありません" };
  const base64 = value.startsWith(DATA_URL_PREFIX) ? value.slice(DATA_URL_PREFIX.length) : value;
  // base64 は4文字で3バイトなので、デコードする前に大きさを確かめられる
  if (base64.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4) {
    return { ok: false, error: "画像が大きすぎます" };
  }
  if (!BASE64_PATTERN.test(base64)) return { ok: false, error: "画像の形式が正しくありません" };
  const bytes = new Uint8Array(Buffer.from(base64, "base64"));
  const isPng =
    bytes.length > PNG_SIGNATURE.length && PNG_SIGNATURE.every((b, i) => bytes[i] === b);
  if (!isPng) return { ok: false, error: "画像は PNG にしてください" };
  return { ok: true, value: bytes };
}

export function validateWritingInput(body: unknown): ValidationResult<WritingInput> {
  if (typeof body !== "object" || body === null) {
    return { ok: false, error: "リクエストの形式が正しくありません" };
  }
  const { title, width, height, pageHeight, ruling, groupId, strokes, image } = body as Record<string, unknown>;

  if (typeof title !== "string" || !title.trim()) {
    return { ok: false, error: "タイトルを入力してください" };
  }
  const normalizedTitle = title.trim();
  if (normalizedTitle.length > MAX_TITLE_LENGTH) {
    return { ok: false, error: `タイトルは${MAX_TITLE_LENGTH}文字以内にしてください` };
  }

  if (!isCanvasSize(width) || !isCanvasSize(pageHeight) || !Number.isInteger(height)) {
    return { ok: false, error: "大きさが正しくありません" };
  }
  const pages = (height as number) / pageHeight;
  if (!Number.isInteger(pages) || pages < 1) {
    return { ok: false, error: "大きさが正しくありません" };
  }
  if (pages > MAX_PAGES) {
    return { ok: false, error: `ページは${MAX_PAGES}ページまでにしてください` };
  }

  if (ruling !== undefined && !RULINGS.includes(ruling as Ruling)) {
    return { ok: false, error: "罫線が正しくありません" };
  }

  if (groupId !== undefined && groupId !== null && (typeof groupId !== "string" || !isValidWritingId(groupId))) {
    return { ok: false, error: "グループが見つかりません" };
  }

  const parsedStrokes = parseStrokes(strokes);
  if (!parsedStrokes.ok) return parsedStrokes;

  const parsedImage = parsePngBase64(image);
  if (!parsedImage.ok) return parsedImage;

  return {
    ok: true,
    value: {
      title: normalizedTitle,
      width,
      height: height as number,
      pageHeight,
      ruling: (ruling as Ruling | undefined) ?? DEFAULT_RULING,
      ...(typeof groupId === "string" && { groupId }),
      strokes: parsedStrokes.value,
      image: parsedImage.value,
    },
  };
}
