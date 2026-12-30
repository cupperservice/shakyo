import { serve } from "@hono/node-server";
import app from "./app.js";
import { getKappaasAuthUrl, getKappaasBlobTokenPath, getKappaasBlobUrl, getKappaasIssuer } from "./lib/env.js";
import { metricsApp } from "./metrics.js";
import { logEvent } from "./middleware/logger.js";

// 設定がないまま起動して、ログインや保存のたびに失敗するのを避ける
getKappaasAuthUrl();
getKappaasIssuer();
getKappaasBlobUrl();
getKappaasBlobTokenPath();

const port = Number(process.env.PORT) || 8080;
// Prometheus だけが読む。外からの要求が届く PORT とは分ける
const metricsPort = Number(process.env.METRICS_PORT) || 9464;

logEvent("INFO", `Server is running on http://localhost:${port}`);

serve({ fetch: app.fetch, port });
serve({ fetch: metricsApp.fetch, port: metricsPort });
