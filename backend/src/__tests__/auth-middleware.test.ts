import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { Hono } from "hono";
import { clearTokenCacheForTesting } from "../lib/token-cache.js";
import { authMiddleware, type AuthVariables } from "../middleware/auth.js";
import { issueToken, otherPrivateKey, sessionCookie, useTestKeys } from "./helpers/tokens.js";

const app = new Hono<{ Variables: AuthVariables }>();
app.use("*", authMiddleware);
app.get("/me", (c) => c.json({ userId: c.get("userId") }));

const COOKIE_NAME = "__Host-shakyo-session";
const SESSION_ID = "s".repeat(43);
const cookie = `${COOKIE_NAME}=${SESSION_ID}`;

let tokenCalls = 0;

/** kappaas-auth の POST /v1/sessions/token の応答を差し替える */
function mockTokenEndpoint(respond: () => Response | Promise<Response>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe("http://kappaas-auth.test/v1/sessions/token");
      expect(JSON.parse(init.body as string)).toEqual({ sessionId: SESSION_ID });
      tokenCalls++;
      return respond();
    })
  );
}

function tokenResponse(accessToken: string, expiresIn = 900): Response {
  return new Response(JSON.stringify({ accessToken, expiresIn }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

async function withToken(options: Parameters<typeof issueToken>[0] = {}) {
  const accessToken = await issueToken(options);
  mockTokenEndpoint(() => tokenResponse(accessToken));
}

function get(headers: Record<string, string> = { Cookie: cookie }) {
  return app.request("/me", { headers });
}

beforeAll(async () => {
  await useTestKeys();
});

afterEach(() => {
  vi.unstubAllGlobals();
  clearTokenCacheForTesting();
  tokenCalls = 0;
});

describe("authMiddleware", () => {
  test("覚えているトークンがあれば、kappaas-auth を呼ばずにその利用者にする", async () => {
    mockTokenEndpoint(() => new Response(null, { status: 500 }));

    const res = await get({ Cookie: sessionCookie("user-7") });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ userId: "user-7" });
    expect(tokenCalls).toBe(0);
  });

  test("覚えていなければ kappaas-auth から取り、次からはそれを使う", async () => {
    await withToken({ sub: "user-42" });

    const first = await get();
    const second = await get();

    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ userId: "user-42" });
    expect(second.status).toBe(200);
    expect(tokenCalls).toBe(1);
  });

  test("同時に来ても、kappaas-auth から取るのは 1 回だけ", async () => {
    await withToken();

    const results = await Promise.all(Array.from({ length: 5 }, () => get()));

    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    expect(tokenCalls).toBe(1);
  });

  test("期限まで 1 分を切ったトークンは使わず、取り直す", async () => {
    const accessToken = await issueToken();
    mockTokenEndpoint(() => tokenResponse(accessToken, 30));

    await get();
    await get();

    expect(tokenCalls).toBe(2);
  });

  test("Cookie がなければ 401", async () => {
    expect((await get({})).status).toBe(401);
  });

  test("Bearer のトークンは受け付けない（401）", async () => {
    const res = await get({ Authorization: `Bearer ${await issueToken()}` });
    expect(res.status).toBe(401);
  });

  test("形の違うセッション ID は、kappaas-auth に送らずに 401", async () => {
    mockTokenEndpoint(() => new Response(null, { status: 500 }));

    expect((await get({ Cookie: `${COOKIE_NAME}=bad.value!` })).status).toBe(401);
    expect((await get({ Cookie: `${COOKIE_NAME}=short` })).status).toBe(401);
    expect(tokenCalls).toBe(0);
  });

  test("セッションが切れていれば 401 にし、Cookie を消す", async () => {
    mockTokenEndpoint(
      () => new Response(JSON.stringify({ code: "UNAUTHORIZED", message: "x" }), { status: 401 })
    );

    const res = await get();

    expect(res.status).toBe(401);
    expect(res.headers.get("Set-Cookie")).toMatch(new RegExp(`^${COOKIE_NAME}=;.*Max-Age=0`));
  });

  test("kappaas-auth に接続できなければ 503（Cookie は消さない）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      })
    );

    const res = await get();

    expect(res.status).toBe(503);
    expect(res.headers.get("Set-Cookie")).toBeNull();
  });

  test("kappaas-auth が 503 を返せば 503", async () => {
    mockTokenEndpoint(() => new Response(null, { status: 503 }));

    expect((await get()).status).toBe(503);
  });

  test("ほかの鍵で署名したトークンが返ってきたら 503（設定の誤り）", async () => {
    await withToken({ privateKey: await otherPrivateKey() });
    expect((await get()).status).toBe(503);
  });

  test("ほかのサービス宛て（aud）のトークンが返ってきたら 503", async () => {
    await withToken({ aud: "kakeibon" });
    expect((await get()).status).toBe(503);
  });

  test("期限切れのトークンが返ってきたら 503", async () => {
    await withToken({ expiresIn: "-1s" });
    expect((await get()).status).toBe(503);
  });

  test("user ロールがなければ 403", async () => {
    await withToken({ roles: [] });
    expect((await get()).status).toBe(403);
  });

  test("roles が配列でなければ 403", async () => {
    await withToken({ roles: "user" });
    expect((await get()).status).toBe(403);
  });
});
