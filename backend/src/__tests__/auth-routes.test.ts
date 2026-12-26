import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import app from "../app.js";
import { issueToken, useTestKeys } from "./helpers/tokens.js";

type FetchCall = { url: string; init: RequestInit };

const calls: FetchCall[] = [];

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

beforeAll(async () => {
  await useTestKeys();
});

afterEach(() => {
  vi.unstubAllGlobals();
  calls.length = 0;
});

describe("POST /auth/login", () => {
  test("kappaas-auth に service=shakyo を付けて送り、トークンを返す", async () => {
    const accessToken = await issueToken();
    mockKappaasAuth(() => jsonResponse(200, { accessToken, refreshToken: "r1", expiresIn: 900 }));

    const res = await post("/auth/login", { email: "a@example.com", password: "pw" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ accessToken, refreshToken: "r1", expiresIn: 900 });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("http://kappaas-auth.test/v1/auth/login");
    expect(sentBody(calls[0]!)).toEqual({ email: "a@example.com", password: "pw", service: "shakyo" });
    expect(sentHeaders(calls[0]!)["X-Forwarded-For"]).toBeTruthy();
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
    try {
      const accessToken = await issueToken();
      mockKappaasAuth(() => jsonResponse(200, { accessToken, refreshToken: "r1", expiresIn: 900 }));

      await post(
        "/auth/login",
        { email: "a@example.com", password: "pw" },
        { "X-Forwarded-For": "1.1.1.1, 203.0.113.5" }
      );

      expect(sentHeaders(calls[0]!)["X-Forwarded-For"]).toBe("203.0.113.5");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  test("shakyo の user ロールがない利用者は 403", async () => {
    const accessToken = await issueToken({ roles: [] });
    mockKappaasAuth(() => jsonResponse(200, { accessToken, refreshToken: "r1", expiresIn: 900 }));

    const res = await post("/auth/login", { email: "a@example.com", password: "pw" });

    expect(res.status).toBe(403);
  });

  test("パスワードが違えば 401", async () => {
    mockKappaasAuth(() => jsonResponse(401, { code: "INVALID_CREDENTIALS", message: "x" }));

    const res = await post("/auth/login", { email: "a@example.com", password: "bad" });

    expect(res.status).toBe(401);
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
    mockKappaasAuth(() => jsonResponse(503, { code: "UNAVAILABLE", message: "x" }));

    const res = await post("/auth/login", { email: "a@example.com", password: "pw" });

    expect(res.status).toBe(503);
  });

  test("検証できないトークンが返ってきたら 503（設定の誤り）", async () => {
    const accessToken = await issueToken({ iss: "https://other.test" });
    mockKappaasAuth(() => jsonResponse(200, { accessToken, refreshToken: "r1", expiresIn: 900 }));

    const res = await post("/auth/login", { email: "a@example.com", password: "pw" });

    expect(res.status).toBe(503);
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
  test("リフレッシュトークンを送り、新しいトークンを返す", async () => {
    const accessToken = await issueToken();
    mockKappaasAuth(() => jsonResponse(200, { accessToken, refreshToken: "r2", expiresIn: 900 }));

    const res = await post("/auth/refresh", { refreshToken: "r1" });

    expect(res.status).toBe(200);
    expect((await res.json()).refreshToken).toBe("r2");
    expect(calls[0]!.url).toBe("http://kappaas-auth.test/v1/auth/refresh");
    expect(sentBody(calls[0]!)).toEqual({ refreshToken: "r1" });
  });

  test("リフレッシュトークンが無効なら 401", async () => {
    mockKappaasAuth(() => jsonResponse(401, { code: "INVALID_TOKEN", message: "x" }));

    expect((await post("/auth/refresh", { refreshToken: "bad" })).status).toBe(401);
  });

  test("リフレッシュトークンがなければ 400", async () => {
    mockKappaasAuth(() => jsonResponse(500, {}));

    expect((await post("/auth/refresh", {})).status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});

describe("POST /auth/logout", () => {
  test("アクセストークンとリフレッシュトークンを kappaas-auth に送る", async () => {
    mockKappaasAuth(() => new Response(null, { status: 204 }));

    const res = await post("/auth/logout", { refreshToken: "r1" }, { Authorization: "Bearer at1" });

    expect(res.status).toBe(204);
    expect(calls[0]!.url).toBe("http://kappaas-auth.test/v1/auth/logout");
    expect(sentHeaders(calls[0]!).Authorization).toBe("Bearer at1");
    expect(sentBody(calls[0]!)).toEqual({ refreshToken: "r1" });
  });

  test("アクセストークンがなければ 401", async () => {
    mockKappaasAuth(() => new Response(null, { status: 204 }));

    expect((await post("/auth/logout", { refreshToken: "r1" })).status).toBe(401);
    expect(calls).toHaveLength(0);
  });

  test("kappaas-auth が 401 を返せば 401", async () => {
    mockKappaasAuth(() => jsonResponse(401, { code: "UNAUTHORIZED", message: "x" }));

    const res = await post("/auth/logout", { refreshToken: "r1" }, { Authorization: "Bearer at1" });

    expect(res.status).toBe(401);
  });
});
