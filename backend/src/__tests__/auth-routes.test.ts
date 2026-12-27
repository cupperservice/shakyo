import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import app from "../app.js";
import { clearTokenCacheForTesting } from "../lib/token-cache.js";
import { issueToken, sessionCookie, useTestKeys } from "./helpers/tokens.js";

type FetchCall = { url: string; init: RequestInit };

const calls: FetchCall[] = [];
const SESSION_ID = "s".repeat(43);
const COOKIE_NAME = "__Host-shakyo-session";

/** kappaas-auth の応答を差し替える */
function mockKappaasAuth(handler: (call: FetchCall) => Response | Promise<Response>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      const call = { url, init };
      calls.push(call);
      return handler(call);
    })
  );
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return app.request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

function sentBody(call: FetchCall): Record<string, unknown> {
  return JSON.parse(call.init.body as string);
}

function sentHeaders(call: FetchCall): Record<string, string> {
  return call.init.headers as Record<string, string>;
}

async function sessionResponse(options: Parameters<typeof issueToken>[0] = {}) {
  return jsonResponse(201, { sessionId: SESSION_ID, accessToken: await issueToken(options), expiresIn: 900 });
}

beforeAll(async () => {
  await useTestKeys();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  clearTokenCacheForTesting();
  calls.length = 0;
});

describe("POST /auth/login", () => {
  test("kappaas-auth にセッションを作らせ、ID だけを HttpOnly の Cookie に置く（トークンは返さない）", async () => {
    const response = await sessionResponse();
    mockKappaasAuth(() => response);

    const res = await post("/auth/login", { email: "a@example.com", password: "pw" });

    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    const cookie = res.headers.get("Set-Cookie")!;
    expect(cookie).toContain(`${COOKIE_NAME}=${SESSION_ID}`);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain(`Max-Age=${30 * 24 * 60 * 60}`);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("http://kappaas-auth.test/v1/sessions");
    expect(calls[0]!.init.method).toBe("POST");
    expect(sentBody(calls[0]!)).toEqual({ email: "a@example.com", password: "pw", service: "shakyo" });
    expect(sentHeaders(calls[0]!)["X-Forwarded-For"]).toBeTruthy();
  });

  test("ログインした直後の API は、kappaas-auth を呼ばずに受け取ったトークンで通す", async () => {
    const response = await sessionResponse({ sub: "user-9" });
    mockKappaasAuth(() => response);
    await post("/auth/login", { email: "a@example.com", password: "pw" });

    const res = await app.request("/auth/session", { headers: { Cookie: `${COOKIE_NAME}=${SESSION_ID}` } });

    expect(res.status).toBe(204);
    expect(calls).toHaveLength(1);
  });

  test("SESSION_COOKIE_SECURE=false なら、http で使えるよう Secure を外し、名前から __Host- を外す", async () => {
    vi.stubEnv("SESSION_COOKIE_SECURE", "false");
    const response = await sessionResponse();
    mockKappaasAuth(() => response);

    const res = await post("/auth/login", { email: "a@example.com", password: "pw" });

    const cookie = res.headers.get("Set-Cookie")!;
    expect(cookie).toMatch(new RegExp(`^shakyo-session=${SESSION_ID};`));
    expect(cookie).toContain("HttpOnly");
    expect(cookie).not.toContain("Secure");
  });

  test("ログインし直したら、前のセッションを kappaas-auth で消す", async () => {
    const previous = "p".repeat(43);
    const response = await sessionResponse();
    mockKappaasAuth((call) => (call.init.method === "DELETE" ? new Response(null, { status: 204 }) : response));

    const res = await post(
      "/auth/login",
      { email: "a@example.com", password: "pw" },
      { Cookie: `${COOKIE_NAME}=${previous}` }
    );

    expect(res.status).toBe(204);
    expect(calls.map((c) => c.init.method)).toEqual(["POST", "DELETE"]);
    expect(sentBody(calls[1]!)).toEqual({ sessionId: previous });
  });

  test("本文が 16 KB を超えれば、kappaas-auth に送らずに 413", async () => {
    mockKappaasAuth(() => jsonResponse(500, {}));
    const body = JSON.stringify({ email: "a@example.com", password: "a".repeat(17 * 1024) });

    // Content-Length があるとき（読む前に断る）と、ないとき（chunked。読みながら数えて断る）
    const declared = await app.request("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Content-Length": String(body.length) },
      body,
    });
    const chunked = await post("/auth/login", { email: "a@example.com", password: "a".repeat(17 * 1024) });

    expect(declared.status).toBe(413);
    expect(chunked.status).toBe(413);
    expect(calls).toHaveLength(0);
  });

  test("信頼するプロキシの数が決まっていれば、X-Forwarded-For の右端を利用者の IP として送る", async () => {
    vi.stubEnv("TRUSTED_PROXY_COUNT", "1");
    const response = await sessionResponse();
    mockKappaasAuth(() => response);

    await post(
      "/auth/login",
      { email: "a@example.com", password: "pw" },
      { "X-Forwarded-For": "1.1.1.1, 203.0.113.5" }
    );

    expect(sentHeaders(calls[0]!)["X-Forwarded-For"]).toBe("203.0.113.5");
  });

  test("shakyo の user ロールがない利用者は 403 にし、作られたセッションを消す", async () => {
    const response = await sessionResponse({ roles: [] });
    mockKappaasAuth((call) => (call.init.method === "DELETE" ? new Response(null, { status: 204 }) : response));

    const res = await post("/auth/login", { email: "a@example.com", password: "pw" });

    expect(res.status).toBe(403);
    expect(res.headers.get("Set-Cookie")).toBeNull();
    expect(calls[1]!.url).toBe("http://kappaas-auth.test/v1/sessions");
    expect(calls[1]!.init.method).toBe("DELETE");
    expect(sentBody(calls[1]!)).toEqual({ sessionId: SESSION_ID });
  });

  test("パスワードが違えば 401", async () => {
    mockKappaasAuth(() => jsonResponse(401, { code: "UNAUTHORIZED", message: "x" }));

    const res = await post("/auth/login", { email: "a@example.com", password: "bad" });

    expect(res.status).toBe(401);
    expect(res.headers.get("Set-Cookie")).toBeNull();
  });

  test("試行回数が多すぎれば 429", async () => {
    mockKappaasAuth(() => jsonResponse(429, { code: "TOO_MANY_REQUESTS", message: "x" }));

    const res = await post("/auth/login", { email: "a@example.com", password: "pw" });

    expect(res.status).toBe(429);
  });

  test("kappaas-auth に接続できなければ 503", async () => {
    mockKappaasAuth(() => {
      throw new TypeError("fetch failed");
    });

    const res = await post("/auth/login", { email: "a@example.com", password: "pw" });

    expect(res.status).toBe(503);
  });

  test("kappaas-auth が 503 を返せば 503", async () => {
    mockKappaasAuth(() => jsonResponse(503, { code: "SERVICE_UNAVAILABLE", message: "x" }));

    const res = await post("/auth/login", { email: "a@example.com", password: "pw" });

    expect(res.status).toBe(503);
  });

  test("検証できないトークンが返ってきたら 503（設定の誤り）にし、セッションを消す", async () => {
    const response = await sessionResponse({ iss: "https://other.test" });
    mockKappaasAuth((call) => (call.init.method === "DELETE" ? new Response(null, { status: 204 }) : response));

    const res = await post("/auth/login", { email: "a@example.com", password: "pw" });

    expect(res.status).toBe(503);
    expect(res.headers.get("Set-Cookie")).toBeNull();
    expect(calls[1]!.init.method).toBe("DELETE");
  });

  test("メールアドレスかパスワードがなければ、kappaas-auth を呼ばずに 400", async () => {
    mockKappaasAuth(() => jsonResponse(500, {}));

    expect((await post("/auth/login", { email: "a@example.com" })).status).toBe(400);
    expect((await post("/auth/login", { password: "pw" })).status).toBe(400);
    expect((await post("/auth/login", { email: 1, password: "pw" })).status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});

describe("POST /auth/refresh", () => {
  test("なくした（トークンはブラウザに渡さないので、取り直しは backend が行う）", async () => {
    mockKappaasAuth(() => jsonResponse(500, {}));

    expect((await post("/auth/refresh", { refreshToken: "r1" })).status).toBe(404);
    expect(calls).toHaveLength(0);
  });
});

describe("POST /auth/logout", () => {
  test("kappaas-auth のセッションを消し、Cookie も消す", async () => {
    mockKappaasAuth(() => new Response(null, { status: 204 }));

    const res = await post("/auth/logout", {}, { Cookie: `${COOKIE_NAME}=${SESSION_ID}` });

    expect(res.status).toBe(204);
    expect(calls[0]!.url).toBe("http://kappaas-auth.test/v1/sessions");
    expect(calls[0]!.init.method).toBe("DELETE");
    expect(sentBody(calls[0]!)).toEqual({ sessionId: SESSION_ID });
    expect(res.headers.get("Set-Cookie")).toMatch(new RegExp(`^${COOKIE_NAME}=;.*Max-Age=0`));
  });

  test("ログアウトしたら、同じ Cookie では API を使えない", async () => {
    const cookie = sessionCookie();
    mockKappaasAuth((call) =>
      call.url.endsWith("/sessions/token")
        ? jsonResponse(401, { code: "UNAUTHORIZED", message: "x" })
        : new Response(null, { status: 204 })
    );
    expect((await app.request("/auth/session", { headers: { Cookie: cookie } })).status).toBe(204);

    await post("/auth/logout", {}, { Cookie: cookie });

    expect((await app.request("/auth/session", { headers: { Cookie: cookie } })).status).toBe(401);
  });

  test("Cookie がなくても 204（すでにログアウトしている）", async () => {
    mockKappaasAuth(() => new Response(null, { status: 204 }));

    const res = await post("/auth/logout", {});

    expect(res.status).toBe(204);
    expect(calls).toHaveLength(0);
  });

  test("kappaas-auth に接続できなくても、Cookie は消して 204", async () => {
    mockKappaasAuth(() => {
      throw new TypeError("fetch failed");
    });

    const res = await post("/auth/logout", {}, { Cookie: `${COOKIE_NAME}=${SESSION_ID}` });

    expect(res.status).toBe(204);
    expect(res.headers.get("Set-Cookie")).toContain("Max-Age=0");
  });
});

describe("GET /auth/session", () => {
  test("ログインしていれば 204", async () => {
    mockKappaasAuth(() => jsonResponse(500, {}));

    const res = await app.request("/auth/session", { headers: { Cookie: sessionCookie() } });

    expect(res.status).toBe(204);
    expect(calls).toHaveLength(0);
  });

  test("Cookie がなければ 401", async () => {
    expect((await app.request("/auth/session")).status).toBe(401);
  });
});
