import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import {
  MAX_WRITING_BODY_BYTES,
  isValidWritingId,
  validateWritingInput,
} from "../config/writing-validation.js";
import { authMiddleware, type AuthVariables } from "../middleware/auth.js";
import { createWriting, deleteWriting, getWriting, listWritings } from "../services/writing.js";

const writings = new Hono<{ Variables: AuthVariables }>();

writings.use("*", authMiddleware);

writings.get("/", async (c) => {
  return c.json({ writings: await listWritings(c.get("userId")) });
});

writings.post(
  "/",
  bodyLimit({
    maxSize: MAX_WRITING_BODY_BYTES,
    onError: (c) => c.json({ error: "データが大きすぎます" }, 413),
  }),
  async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "リクエストの形式が正しくありません" }, 400);
    }
    const result = validateWritingInput(body);
    if (!result.ok) {
      return c.json({ error: result.error }, 400);
    }
    const writing = await createWriting(c.get("userId"), result.value);
    return c.json({ writing }, 201);
  }
);

writings.get("/:id", async (c) => {
  const id = c.req.param("id");
  if (!isValidWritingId(id)) return c.json({ error: "見つかりません" }, 404);
  const writing = await getWriting(c.get("userId"), id);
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
