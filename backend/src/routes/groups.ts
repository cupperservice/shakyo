import { Hono, type Context } from "hono";
import {
  MAX_GROUPS,
  isValidGroupId,
  validateGroupName,
} from "../config/group-validation.js";
import type { ValidationResult } from "../config/writing-validation.js";
import { authMiddleware, type AuthVariables } from "../middleware/auth.js";
import {
  countGroups,
  createGroup,
  deleteGroup,
  listGroups,
  renameGroup,
} from "../services/group.js";

const groups = new Hono<{ Variables: AuthVariables }>();

groups.use("*", authMiddleware);

async function readName(c: Context): Promise<ValidationResult<string>> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return { ok: false, error: "リクエストの形式が正しくありません" };
  }
  return validateGroupName(body);
}

groups.get("/", async (c) => {
  return c.json({ groups: await listGroups(c.get("userId")) });
});

groups.post("/", async (c) => {
  const result = await readName(c);
  if (!result.ok) return c.json({ error: result.error }, 400);
  const userId = c.get("userId");
  if ((await countGroups(userId)) >= MAX_GROUPS) {
    return c.json({ error: `グループは${MAX_GROUPS}個までにしてください` }, 400);
  }
  return c.json({ group: await createGroup(userId, result.value) }, 201);
});

groups.patch("/:id", async (c) => {
  const id = c.req.param("id");
  if (!isValidGroupId(id)) return c.json({ error: "見つかりません" }, 404);
  const result = await readName(c);
  if (!result.ok) return c.json({ error: result.error }, 400);
  const group = await renameGroup(c.get("userId"), id, result.value);
  if (!group) return c.json({ error: "見つかりません" }, 404);
  return c.json({ group });
});

groups.delete("/:id", async (c) => {
  const id = c.req.param("id");
  if (!isValidGroupId(id)) return c.json({ error: "見つかりません" }, 404);
  const deleted = await deleteGroup(c.get("userId"), id);
  if (!deleted) return c.json({ error: "見つかりません" }, 404);
  return c.body(null, 204);
});

export default groups;
