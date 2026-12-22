import type { MiddlewareHandler } from "hono";

type Severity = "INFO" | "WARN" | "ERROR";

interface HttpRequest {
  http_method: string;
  http_path: string;
  http_status: number;
  latency_ms: number;
  user_agent?: string;
  remote_ip?: string;
}

interface LogEntry {
  timestamp: string;
  severity: Severity;
  message: string;
  http_request: HttpRequest;
  trace_id?: string;
  user_id?: string;
}

function getSeverity(status: number): Severity {
  if (status >= 500) return "ERROR";
  if (status >= 400) return "WARN";
  return "INFO";
}

export function structuredLogger(): MiddlewareHandler {
  return async (c, next) => {
    const start = Date.now();

    await next();

    const status = c.res.status;
    const latency = Date.now() - start;

    const log: LogEntry = {
      timestamp: new Date().toISOString(),
      severity: getSeverity(status),
      message: `${c.req.method} ${c.req.path} ${status}`,
      http_request: {
        http_method: c.req.method,
        http_path: c.req.path,
        http_status: status,
        latency_ms: latency,
        user_agent: c.req.header("user-agent"),
        remote_ip:
          c.req.header("x-forwarded-for") || c.req.header("x-real-ip"),
      },
    };

    // 認証済みのリクエストなら、auth middleware が入れた利用者 ID を出す
    const userId = c.get("userId" as never) as string | undefined;
    if (userId) {
      log.user_id = userId;
    }

    // トレース ID（ALB/CloudFront などから伝搬）
    const traceId =
      c.req.header("x-amzn-trace-id") || c.req.header("x-request-id");
    if (traceId) {
      log.trace_id = traceId;
    }

    process.stdout.write(JSON.stringify(log) + "\n");
  };
}

/** アプリケーションイベント用のログ関数 */
export function logEvent(
  severity: Severity,
  message: string,
  extra?: Record<string, unknown>
): void {
  const entry = {
    timestamp: new Date().toISOString(),
    severity,
    message,
    ...extra,
  };
  process.stdout.write(JSON.stringify(entry) + "\n");
}
