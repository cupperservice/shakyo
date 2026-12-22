import { type NextRequest, NextResponse } from "next/server";

// ランタイム起動時に評価される（ビルド時には埋め込まれない）
const BACKEND_BASE_URL =
  process.env.BACKEND_BASE_URL ?? "http://localhost:8080";

type Severity = "INFO" | "WARN" | "ERROR";

function getSeverity(status: number): Severity {
  if (status >= 500) return "ERROR";
  if (status >= 400) return "WARN";
  return "INFO";
}

function logRequest(
  method: string,
  path: string,
  status: number,
  latencyMs: number,
  request: NextRequest
): void {
  const entry = {
    timestamp: new Date().toISOString(),
    severity: getSeverity(status),
    message: `${method} /api/${path} ${status}`,
    service: "client",
    http_request: {
      http_method: method,
      http_path: `/api/${path}`,
      http_status: status,
      latency_ms: latencyMs,
      user_agent: request.headers.get("user-agent") ?? undefined,
      remote_ip:
        request.headers.get("x-forwarded-for") ??
        request.headers.get("x-real-ip") ??
        undefined,
    },
  };
  process.stdout.write(JSON.stringify(entry) + "\n");
}

async function handler(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const start = Date.now();
  const { path } = await params;
  const joinedPath = path.join("/");
  const backendUrl = `${BACKEND_BASE_URL}/${joinedPath}${request.nextUrl.search}`;

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    // hostヘッダーは転送しない（バックエンドが混乱する可能性があるため）
    if (key.toLowerCase() !== "host") {
      headers.set(key, value);
    }
  });

  const init: RequestInit = { method: request.method, headers };

  if (!["GET", "HEAD"].includes(request.method)) {
    init.body = request.body;
    // ストリーミングボディのために必要
    (init as RequestInit & { duplex: string }).duplex = "half";
  }

  let upstream: Response;
  try {
    upstream = await fetch(backendUrl, init);
  } catch (error) {
    const latency = Date.now() - start;
    const errMsg = error instanceof Error ? error.message : String(error);
    const entry = {
      timestamp: new Date().toISOString(),
      severity: "ERROR" as const,
      message: `${request.method} /api/${joinedPath} proxy error: ${errMsg}`,
      service: "client",
      http_request: {
        http_method: request.method,
        http_path: `/api/${joinedPath}`,
        http_status: 502,
        latency_ms: latency,
      },
    };
    process.stdout.write(JSON.stringify(entry) + "\n");
    return NextResponse.json(
      { error: "Backend unavailable" },
      { status: 502 }
    );
  }

  const latency = Date.now() - start;
  logRequest(request.method, joinedPath, upstream.status, latency, request);

  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    // Node.jsのHTTPパーサーと競合するヘッダーは除外
    if (!["transfer-encoding", "connection"].includes(key.toLowerCase())) {
      responseHeaders.set(key, value);
    }
  });

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const DELETE = handler;
export const PATCH = handler;
