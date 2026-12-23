import { Hono } from "hono";
import { structuredLogger, logEvent } from "./middleware/logger.js";
import auth from "./routes/auth.js";
import groups from "./routes/groups.js";
import writings from "./routes/writings.js";
import { checkDynamoDB } from "./services/dynamo.js";

const app = new Hono();

app.use("*", structuredLogger());

app.route("/auth", auth);
app.route("/writings", writings);
app.route("/groups", groups);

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
