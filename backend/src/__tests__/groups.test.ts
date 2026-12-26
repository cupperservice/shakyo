import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { issueToken, useTestKeys } from "./helpers/tokens.js";
import { validWritingBody } from "./helpers/fixtures.js";

// ---------------------------------------------------------------------------
// インメモリの DynamoDB と kappaas-blob
// ---------------------------------------------------------------------------
const mockTable = vi.hoisted(() => new Map<string, Record<string, unknown>>());
const mockObjects = vi.hoisted(() => new Map<string, { data: Uint8Array; contentType: string }>());

vi.mock("../services/dynamo.js", () => ({
  TABLE_NAME: "shakyo-test",
  getItem: vi.fn(async (pk: string, sk: string) => mockTable.get(`${pk}|${sk}`) ?? null),
  putItem: vi.fn(async (item: Record<string, unknown>) => {
    mockTable.set(`${item.PK}|${item.SK}`, item);
  }),
  deleteItem: vi.fn(async (pk: string, sk: string) => {
    mockTable.delete(`${pk}|${sk}`);
  }),
  query: vi.fn(async (pk: string, skPrefix?: string) =>
    [...mockTable.values()].filter(
      (item) => item.PK === pk && (!skPrefix || String(item.SK).startsWith(skPrefix))
    )
  ),
  checkDynamoDB: vi.fn(async () => {}),
}));

vi.mock("../services/blob.js", () => ({
  putObject: vi.fn(async (key: string, data: Uint8Array, contentType: string) => {
    mockObjects.set(key, { data, contentType });
  }),
  getObject: vi.fn(async (key: string) => mockObjects.get(key) ?? null),
  deleteObjects: vi.fn(async (keys: string[]) => {
    for (const key of keys) mockObjects.delete(key);
  }),
  getDownloadUrl: vi.fn(async (key: string) => (mockObjects.has(key) ? `https://s3.test/${key}` : null)),
}));

import app from "../app.js";

let tokenA: string;
let tokenB: string;

function request(method: string, path: string, token: string | null, body?: unknown) {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  return app.request(path, {
    method,
    headers,
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}

async function create(token: string, overrides: Record<string, unknown> = {}) {
  const res = await request("POST", "/writings", token, validWritingBody(overrides));
  expect(res.status).toBe(201);
  return (await res.json()).writing as { id: string; imageUrl: string };
}

beforeAll(async () => {
  await useTestKeys();
  tokenA = await issueToken({ sub: "user-a" });
  tokenB = await issueToken({ sub: "user-b" });
});

beforeEach(() => {
  mockTable.clear();
  mockObjects.clear();
});

async function createGroup(token: string, name: string) {
  const res = await request("POST", "/groups", token, { name });
  expect(res.status).toBe(201);
  return (await res.json()).group as { id: string; name: string };
}

async function groupIdOf(token: string, writingId: string) {
  const res = await request("GET", "/writings", token);
  const { writings } = await res.json();
  return writings.find((w: { id: string }) => w.id === writingId).groupId;
}

describe("グループを作る・名前を変える", () => {
  test("作ったグループを名前順に返し、ほかの利用者には見えない", async () => {
    await createGroup(tokenA, "  物語  ");
    await createGroup(tokenA, "詩");
    await createGroup(tokenA, "名言");
    await createGroup(tokenB, "Bのグループ");

    const res = await request("GET", "/groups", tokenA);
    expect(res.status).toBe(200);
    const { groups } = await res.json();
    expect(groups.map((g: { name: string }) => g.name)).toEqual(
      ["物語", "詩", "名言"].sort((a, b) => a.localeCompare(b, "ja"))
    );
    expect(groups[0]).toEqual({ id: expect.any(String), name: expect.any(String), createdAt: expect.any(String) });
  });

  test("本文が 16 KB を超えれば 413 で、作らない", async () => {
    const res = await request("POST", "/groups", tokenA, { name: "詩", padding: "a".repeat(17 * 1024) });
    expect(res.status).toBe(413);
    expect([...mockTable.keys()].some((key) => key.includes("GROUP#"))).toBe(false);
  });

  test("名前がない・長すぎるときは 400", async () => {
    expect((await request("POST", "/groups", tokenA, { name: " " })).status).toBe(400);
    expect((await request("POST", "/groups", tokenA, { name: "あ".repeat(51) })).status).toBe(400);
    expect((await request("POST", "/groups", tokenA, "not json")).status).toBe(400);
    expect(mockTable.size).toBe(0);
  });

  test("100個を超えて作ろうとすると 400", async () => {
    for (let i = 0; i < 100; i++) {
      mockTable.set(`USER#user-a|GROUP#${i}`, { PK: "USER#user-a", SK: `GROUP#${i}`, id: String(i), name: "g", createdAt: "" });
    }
    const res = await request("POST", "/groups", tokenA, { name: "もう1つ" });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "グループは100個までにしてください" });
  });

  test("名前を変える。ほかの利用者のものは 404", async () => {
    const group = await createGroup(tokenA, "詩");
    const res = await request("PATCH", `/groups/${group.id}`, tokenA, { name: "英詩" });
    expect(res.status).toBe(200);
    expect((await res.json()).group).toMatchObject({ id: group.id, name: "英詩" });

    expect((await request("PATCH", `/groups/${group.id}`, tokenB, { name: "x" })).status).toBe(404);
    expect((await request("PATCH", "/groups/bad-id", tokenA, { name: "x" })).status).toBe(404);
  });

  test("ログインしていなければ 401", async () => {
    expect((await request("GET", "/groups", null)).status).toBe(401);
  });
});

describe("PATCH /writings/:id（グループに入れる）", () => {
  test("本文が 16 KB を超えれば 413", async () => {
    const writing = await create(tokenA);
    const res = await request("PATCH", `/writings/${writing.id}`, tokenA, { groupId: null, padding: "a".repeat(17 * 1024) });
    expect(res.status).toBe(413);
  });

  test("グループに入れ、null で未分類に戻す。更新日時は変えない", async () => {
    const group = await createGroup(tokenA, "詩");
    const writing = await create(tokenA);

    const res = await request("PATCH", `/writings/${writing.id}`, tokenA, { groupId: group.id });
    expect(res.status).toBe(200);
    expect((await res.json()).writing).toMatchObject({ id: writing.id, groupId: group.id, updatedAt: null });
    expect(await groupIdOf(tokenA, writing.id)).toBe(group.id);

    expect((await request("PATCH", `/writings/${writing.id}`, tokenA, { groupId: null })).status).toBe(200);
    expect(await groupIdOf(tokenA, writing.id)).toBeNull();
    expect(mockTable.get(`USER#user-a|WRITING#${writing.id}`)).not.toHaveProperty("groupId");
  });

  test("編集してもグループはそのまま", async () => {
    const group = await createGroup(tokenA, "詩");
    const writing = await create(tokenA);
    await request("PATCH", `/writings/${writing.id}`, tokenA, { groupId: group.id });
    expect((await request("PUT", `/writings/${writing.id}`, tokenA, validWritingBody({ title: "直した" }))).status).toBe(200);
    expect(await groupIdOf(tokenA, writing.id)).toBe(group.id);
  });

  test("ほかの利用者のグループ・ないグループには入れられない", async () => {
    const other = await createGroup(tokenB, "Bのグループ");
    const writing = await create(tokenA);
    const res = await request("PATCH", `/writings/${writing.id}`, tokenA, { groupId: other.id });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "グループが見つかりません" });
    expect((await request("PATCH", `/writings/${writing.id}`, tokenA, { groupId: "nope" })).status).toBe(400);
    expect((await request("PATCH", `/writings/${writing.id}`, tokenA, {})).status).toBe(400);
    expect(await groupIdOf(tokenA, writing.id)).toBeNull();
  });

  test("ほかの利用者の手書きは 404", async () => {
    const group = await createGroup(tokenB, "Bのグループ");
    const writing = await create(tokenA);
    expect((await request("PATCH", `/writings/${writing.id}`, tokenB, { groupId: group.id })).status).toBe(404);
  });
});

describe("POST /writings（グループに入れて作る）", () => {
  test("groupId を送ると、そのグループに入れて作る", async () => {
    const group = await createGroup(tokenA, "詩");
    const writing = await create(tokenA, { groupId: group.id });
    expect(await groupIdOf(tokenA, writing.id)).toBe(group.id);
  });

  test("ないグループ・ほかの利用者のグループなら、未分類で作る", async () => {
    const other = await createGroup(tokenB, "Bのグループ");
    const a = await create(tokenA, { groupId: other.id });
    const b = await create(tokenA, { groupId: "01JFZ8Y8Q2C3D4E5F6G7H8J9K0" });
    const c = await create(tokenA, { groupId: null });
    expect(await groupIdOf(tokenA, a.id)).toBeNull();
    expect(await groupIdOf(tokenA, b.id)).toBeNull();
    expect(await groupIdOf(tokenA, c.id)).toBeNull();
    expect(mockTable.get(`USER#user-a|WRITING#${a.id}`)).not.toHaveProperty("groupId");
  });

  test("groupId の形がおかしければ 400 で、何も保存しない", async () => {
    const res = await request("POST", "/writings", tokenA, validWritingBody({ groupId: 123 }));
    expect(res.status).toBe(400);
    expect(mockTable.size).toBe(0);
  });

  test("編集で groupId を送っても、グループは変えない", async () => {
    const group = await createGroup(tokenA, "詩");
    const writing = await create(tokenA, { groupId: group.id });
    const res = await request("PUT", `/writings/${writing.id}`, tokenA, validWritingBody({ groupId: null }));
    expect(res.status).toBe(200);
    expect(await groupIdOf(tokenA, writing.id)).toBe(group.id);
  });
});

describe("DELETE /groups/:id", () => {
  test("グループを消すと、中の手書きは消さずに未分類に戻す", async () => {
    const poems = await createGroup(tokenA, "詩");
    const stories = await createGroup(tokenA, "物語");
    const a = await create(tokenA);
    const b = await create(tokenA);
    await request("PATCH", `/writings/${a.id}`, tokenA, { groupId: poems.id });
    await request("PATCH", `/writings/${b.id}`, tokenA, { groupId: stories.id });

    const res = await request("DELETE", `/groups/${poems.id}`, tokenA);
    expect(res.status).toBe(204);

    expect(await groupIdOf(tokenA, a.id)).toBeNull();
    expect(await groupIdOf(tokenA, b.id)).toBe(stories.id);
    const { groups } = await (await request("GET", "/groups", tokenA)).json();
    expect(groups.map((g: { id: string }) => g.id)).toEqual([stories.id]);
  });

  test("ほかの利用者のもの・ないものは 404", async () => {
    const group = await createGroup(tokenA, "詩");
    expect((await request("DELETE", `/groups/${group.id}`, tokenB)).status).toBe(404);
    expect((await request("DELETE", "/groups/bad-id", tokenA)).status).toBe(404);
    expect(mockTable.has(`USER#user-a|GROUP#${group.id}`)).toBe(true);
  });
});
