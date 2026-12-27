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

// 書き込みの要求。Cookie で認証するので、別のサイトから送らせないよう送り元を確かめる
const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * 別のサイトのページから送られた書き込みの要求なら true（CSRF への備え）。
 * Cookie は SameSite=Strict なので別のサイトからは付かないが、古いブラウザや設定の誤りに備えて二重に確かめる。
 * ブラウザは書き込みの要求に Origin を付ける。付いていなければ（curl などブラウザ以外）、Sec-Fetch-Site で判断する
 */
function isCrossSiteWrite(request: NextRequest): boolean {
  if (!STATE_CHANGING_METHODS.has(request.method)) return false;
  const origin = request.headers.get("origin");
  if (origin === null) return request.headers.get("sec-fetch-site") === "cross-site";
  const host = request.headers.get("host");
  if (!host || !URL.canParse(origin)) return true;
  return new URL(origin).host !== host;
}

async function handler(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const start = Date.now();
  const { path } = await params;
  const joinedPath = path.join("/");

  if (isCrossSiteWrite(request)) {
    logRequest(request.method, joinedPath, 403, Date.now() - start, request);
    return NextResponse.json({ error: "別のサイトからの要求は受け付けません" }, { status: 403 });
  }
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
    // Node.jsのHTTPパーサーと競合するヘッダーは除外。Set-Cookie は複数あると set で上書きされるので、下で足す
    if (!["transfer-encoding", "connection", "set-cookie"].includes(key.toLowerCase())) {
      responseHeaders.set(key, value);
    }
  });
  // ログイン・ログアウトでセッションの Cookie を置く・消す
  for (const cookie of upstream.headers.getSetCookie()) {
    responseHeaders.append("set-cookie", cookie);
  }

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
