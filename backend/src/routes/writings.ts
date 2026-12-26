import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import {
  MAX_WRITING_BODY_BYTES,
  isValidWritingId,
  validateWritingInput,
  type ValidationResult,
  type WritingInput,
} from "../config/writing-validation.js";
import { validateMoveInput } from "../config/group-validation.js";
import { getGroup } from "../services/group.js";
import { GzipTooLargeError, gunzip } from "../lib/gzip.js";
import { timed, timedSync, timingLogger } from "../lib/timing.js";
import { authMiddleware, type AuthVariables } from "../middleware/auth.js";
import {
  createWriting,
  deleteWriting,
  getWriting,
  listWritings,
  moveWriting,
  updateWriting,
} from "../services/writing.js";

const writings = new Hono<{ Variables: AuthVariables }>();

// TIMING_LOG=true のときだけ、処理ごとの時間をログに出す（認証の時間も含めるため、先に置く）
writings.use("*", timingLogger());
writings.use("*", authMiddleware);

writings.get("/", async (c) => {
  return c.json({ writings: await listWritings(c.get("userId")) });
});

const writingBodyLimit = bodyLimit({
  maxSize: MAX_WRITING_BODY_BYTES,
  onError: (c) => c.json({ error: "データが大きすぎます" }, 413),
});

type ReadResult = { ok: true; value: WritingInput } | { ok: false; error: string; status: 400 | 413 | 415 };

/**
 * 本文を文字列で読む。client は筆跡（数 MB になる）を gzip で縮めて送る（Content-Encoding: gzip）。
 * 本文の上限（writingBodyLimit）は縮めた大きさに掛かるので、ほどいた大きさにも同じ上限を掛ける
 */
async function readBodyText(c: Context): Promise<{ ok: true; text: string } | Extract<ReadResult, { ok: false }>> {
  const encoding = (c.req.header("Content-Encoding") ?? "identity").trim().toLowerCase();
  if (encoding === "identity") return { ok: true, text: await timed("readBody", () => c.req.text()) };
  if (encoding !== "gzip") return { ok: false, error: "この Content-Encoding には対応していません", status: 415 };
  try {
    const compressed = await timed("readBody", () => c.req.arrayBuffer());
    const data = await timed("gunzipBody", () => gunzip(new Uint8Array(compressed), MAX_WRITING_BODY_BYTES));
    return { ok: true, text: new TextDecoder().decode(data) };
  } catch (error) {
    if (error instanceof GzipTooLargeError) return { ok: false, error: "データが大きすぎます", status: 413 };
    return { ok: false, error: "リクエストの形式が正しくありません", status: 400 };
  }
}

/** リクエストの本文を読み、手書きの入力として確かめる */
async function readWritingInput(c: Context): Promise<ReadResult> {
  const read = await readBodyText(c);
  if (!read.ok) return read;
  let body: unknown;
  try {
    body = timedSync("parseJson", () => JSON.parse(read.text));
  } catch {
    return { ok: false, error: "リクエストの形式が正しくありません", status: 400 };
  }
  const result: ValidationResult<WritingInput> = timedSync("validate", () => validateWritingInput(body));
  return result.ok ? result : { ...result, status: 400 };
}

writings.post("/", writingBodyLimit, async (c) => {
  const result = await readWritingInput(c);
  if (!result.ok) return c.json({ error: result.error }, result.status);
  const userId = c.get("userId");
  const input = result.value;
  // 書いている間にグループが消されていても、書いたものは失わないよう未分類で保存する
  if (input.groupId && !(await getGroup(userId, input.groupId))) delete input.groupId;
  const writing = await createWriting(userId, input);
  return c.json({ writing }, 201);
});

writings.get("/:id", async (c) => {
  const id = c.req.param("id");
  if (!isValidWritingId(id)) return c.json({ error: "見つかりません" }, 404);
  const writing = await getWriting(c.get("userId"), id);
  if (!writing) return c.json({ error: "見つかりません" }, 404);
  return c.json({ writing });
});

writings.put("/:id", writingBodyLimit, async (c) => {
  const id = c.req.param("id");
  if (!isValidWritingId(id)) return c.json({ error: "見つかりません" }, 404);
  const result = await readWritingInput(c);
  if (!result.ok) return c.json({ error: result.error }, result.status);
  const writing = await updateWriting(c.get("userId"), id, result.value);
  if (!writing) return c.json({ error: "見つかりません" }, 404);
  return c.json({ writing });
});

// グループに入れる・未分類に戻す（中身は変えない）
writings.patch("/:id", async (c) => {
  const id = c.req.param("id");
  if (!isValidWritingId(id)) return c.json({ error: "見つかりません" }, 404);
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "リクエストの形式が正しくありません" }, 400);
  }
  const result = validateMoveInput(body);
  if (!result.ok) return c.json({ error: result.error }, 400);
  const userId = c.get("userId");
  if (result.value && !(await getGroup(userId, result.value))) {
    return c.json({ error: "グループが見つかりません" }, 400);
  }
  const writing = await moveWriting(userId, id, result.value);
  if (!writing) return c.json({ error: "見つかりません" }, 404);
  return c.json({ writing });
});

writings.delete("/:id", async (c) => {
  const id = c.req.param("id");
  if (!isValidWritingId(id)) return c.json({ error: "見つかりません" }, 404);
  const deleted = await deleteWriting(c.get("userId"), id);
  if (!deleted) return c.json({ error: "見つかりません" }, 404);
  return c.body(null, 204);
});

export default writings;
