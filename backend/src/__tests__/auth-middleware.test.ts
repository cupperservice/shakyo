import { beforeAll, describe, expect, test } from "vitest";
import { Hono } from "hono";
import { authMiddleware, type AuthVariables } from "../middleware/auth.js";
import { issueToken, otherPrivateKey, useTestKeys } from "./helpers/tokens.js";

const app = new Hono<{ Variables: AuthVariables }>();
app.use("*", authMiddleware);
app.get("/me", (c) => c.json({ userId: c.get("userId") }));

function get(token?: string) {
  return app.request("/me", token ? { headers: { Authorization: `Bearer ${token}` } } : {});
}

beforeAll(async () => {
  await useTestKeys();
});

describe("authMiddleware", () => {
  test("正しいトークンなら sub を利用者 ID にする", async () => {
    const res = await get(await issueToken({ sub: "user-42" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ userId: "user-42" });
  });

  test("トークンがなければ 401", async () => {
    expect((await get()).status).toBe(401);
  });

  test("Bearer でなければ 401", async () => {
    const res = await app.request("/me", { headers: { Authorization: "Basic abc" } });
    expect(res.status).toBe(401);
  });

  test("ほかの鍵で署名したトークンは 401", async () => {
    const token = await issueToken({ privateKey: await otherPrivateKey() });
    expect((await get(token)).status).toBe(401);
  });

  test("ほかのサービス宛て（aud）のトークンは 401", async () => {
    expect((await get(await issueToken({ aud: "kakeibon" }))).status).toBe(401);
  });

  test("発行者（iss）が違うトークンは 401", async () => {
    expect((await get(await issueToken({ iss: "https://evil.test" }))).status).toBe(401);
  });

  test("期限切れのトークンは 401", async () => {
    expect((await get(await issueToken({ expiresIn: "-1s" }))).status).toBe(401);
  });

  test("アクセストークンでない種類（typ）は 401", async () => {
    expect((await get(await issueToken({ typ: "JWT" }))).status).toBe(401);
  });

  test("sub がなければ 401", async () => {
    expect((await get(await issueToken({ sub: "" }))).status).toBe(401);
  });

  test("user ロールがなければ 403", async () => {
    expect((await get(await issueToken({ roles: [] }))).status).toBe(403);
    expect((await get(await issueToken({ roles: ["admin"] }))).status).toBe(403);
  });

  test("roles が配列でなければ 403", async () => {
    expect((await get(await issueToken({ roles: "user" }))).status).toBe(403);
  });
});
