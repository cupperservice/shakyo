import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { structuredLogger, logEvent } from "./middleware/logger.js";
import auth from "./routes/auth.js";
import events from "./routes/events.js";
import groups from "./routes/groups.js";
import writings from "./routes/writings.js";
import { checkDynamoDB } from "./services/dynamo.js";

const app = new Hono();

app.use("*", structuredLogger());

// 本文はメモリに読み込むため、上限がないと大きな本文で落とせる（/auth/login はログインしなくても呼べる）。
// JSON で受け取るのはメールアドレス・トークン・グループ名程度なので、既定は小さくする
const DEFAULT_MAX_BODY_BYTES = 16 * 1024;
const WRITING_ID_PATH = /^\/writings\/[^/]+$/;

const defaultBodyLimit = bodyLimit({
  maxSize: DEFAULT_MAX_BODY_BYTES,
  onError: (c) => c.json({ error: "データが大きすぎます" }, 413),
});

/** 手書きの保存・編集は画像と筆跡を送るので、routes/writings.ts の上限（MAX_WRITING_BODY_BYTES）に任せる */
function isWritingUpload(c: Context): boolean {
  const { method, path } = c.req;
  return (method === "POST" && path === "/writings") || (method === "PUT" && WRITING_ID_PATH.test(path));
}

app.use("*", async (c, next) => (isWritingUpload(c) ? next() : defaultBodyLimit(c, next)));

app.route("/auth", auth);
app.route("/writings", writings);
app.route("/groups", groups);
app.route("/events", events);

// ヘルスチェック
app.get("/health", (c) => c.json({ status: "ok" }));

// レディネスチェック（DynamoDB 疎通確認）
app.get("/readyz", async (c) => {
  try {
    await checkDynamoDB();
    return c.json({ status: "ok" });
  } catch {
    return c.json({ status: "error", reason: "dynamodb unreachable" }, 503);
  }
});

// 例外をそのまま返さない（AWS SDK の例外には入力値が含まれることがある）
app.onError((error, c) => {
  logEvent("ERROR", "処理中にエラーが起きました", { error_name: error.name });
  return c.json({ error: "サーバーでエラーが起きました" }, 500);
});

export default app;
