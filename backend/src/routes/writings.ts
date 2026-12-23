import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import {
  MAX_WRITING_BODY_BYTES,
  isValidWritingId,
  validateWritingInput,
  type ValidationResult,
  type WritingInput,
} from "../config/writing-validation.js";
import { authMiddleware, type AuthVariables } from "../middleware/auth.js";
import {
  createWriting,
  deleteWriting,
  getWriting,
  listWritings,
  updateWriting,
} from "../services/writing.js";

const writings = new Hono<{ Variables: AuthVariables }>();

writings.use("*", authMiddleware);

writings.get("/", async (c) => {
  return c.json({ writings: await listWritings(c.get("userId")) });
});

const writingBodyLimit = bodyLimit({
  maxSize: MAX_WRITING_BODY_BYTES,
  onError: (c) => c.json({ error: "データが大きすぎます" }, 413),
});

/** リクエストの本文を読み、手書きの入力として確かめる */
async function readWritingInput(c: Context): Promise<ValidationResult<WritingInput>> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return { ok: false, error: "リクエストの形式が正しくありません" };
  }
  return validateWritingInput(body);
}

writings.post("/", writingBodyLimit, async (c) => {
  const result = await readWritingInput(c);
  if (!result.ok) return c.json({ error: result.error }, 400);
  const writing = await createWriting(c.get("userId"), result.value);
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
  if (!result.ok) return c.json({ error: result.error }, 400);
  const writing = await updateWriting(c.get("userId"), id, result.value);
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
