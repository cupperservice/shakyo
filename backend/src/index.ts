import { serve } from "@hono/node-server";
import app from "./app.js";
import { getKappaasAuthUrl, getKappaasIssuer } from "./lib/env.js";
import { logEvent } from "./middleware/logger.js";

// 設定がないまま起動して、ログインのたびに失敗するのを避ける
getKappaasAuthUrl();
getKappaasIssuer();

const port = Number(process.env.PORT) || 8080;

logEvent("INFO", `Server is running on http://localhost:${port}`);

serve({ fetch: app.fetch, port });
