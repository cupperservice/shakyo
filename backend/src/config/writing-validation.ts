import type { Point, Stroke } from "../types/index.js";

export const MAX_TEXT_LENGTH = 2000;
export const MAX_CANVAS_SIZE = 4096;
export const MAX_STROKES = 2000;
export const MAX_TOTAL_POINTS = 100_000;
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
/** POST /writings の本文の上限（画像の base64 と筆跡の JSON が入る） */
export const MAX_WRITING_BODY_BYTES = 8 * 1024 * 1024;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const DATA_URL_PREFIX = "data:image/png;base64,";
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
// ulid が作る ID（Crockford base32 の26文字）
const WRITING_ID_PATTERN = /^[0-9A-HJKMNP-TV-Z]{26}$/;

export interface WritingInput {
  text: string | null;
  width: number;
  height: number;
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

function parseStrokes(value: unknown): ValidationResult<Stroke[]> {
  if (!Array.isArray(value)) return { ok: false, error: "筆跡の形式が正しくありません" };
  if (value.length === 0) return { ok: false, error: "何も書かれていません" };
  if (value.length > MAX_STROKES) return { ok: false, error: "画数が多すぎます" };

  const strokes: Stroke[] = [];
  let totalPoints = 0;
  for (const rawStroke of value) {
    if (!Array.isArray(rawStroke) || rawStroke.length === 0) {
      return { ok: false, error: "筆跡の形式が正しくありません" };
    }
    totalPoints += rawStroke.length;
    if (totalPoints > MAX_TOTAL_POINTS) return { ok: false, error: "筆跡が長すぎます" };
    const stroke: Stroke = [];
    for (const rawPoint of rawStroke) {
      const point = parsePoint(rawPoint);
      if (!point) return { ok: false, error: "筆跡の形式が正しくありません" };
      stroke.push(point);
    }
    strokes.push(stroke);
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
  const { text, width, height, strokes, image } = body as Record<string, unknown>;

  let normalizedText: string | null = null;
  if (text !== undefined && text !== null) {
    if (typeof text !== "string") return { ok: false, error: "英文の形式が正しくありません" };
    if (text.length > MAX_TEXT_LENGTH) {
      return { ok: false, error: `英文は${MAX_TEXT_LENGTH}文字以内にしてください` };
    }
    normalizedText = text.trim() || null;
  }

  if (!isCanvasSize(width) || !isCanvasSize(height)) {
    return { ok: false, error: "大きさが正しくありません" };
  }

  const parsedStrokes = parseStrokes(strokes);
  if (!parsedStrokes.ok) return parsedStrokes;

  const parsedImage = parsePngBase64(image);
  if (!parsedImage.ok) return parsedImage;

  return {
    ok: true,
    value: {
      text: normalizedText,
      width,
      height,
      strokes: parsedStrokes.value,
      image: parsedImage.value,
    },
  };
}
