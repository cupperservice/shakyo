import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { issueToken, useTestKeys } from "./helpers/tokens.js";
import { validWritingBody } from "./helpers/fixtures.js";
import { gunzipSync, gzipSync } from "node:zlib";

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

/** client と同じく、本文を gzip で縮めて送る（Content-Encoding: gzip） */
function requestGzip(method: string, path: string, token: string, body: Uint8Array | string) {
  return app.request(path, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "Content-Encoding": "gzip" },
    body: typeof body === "string" ? gzipSync(body) : body,
  });
}

/** kappaas-blob に置いた筆跡（gzip）をほどいて読む */
function storedStrokes(key: string): unknown {
  const object = mockObjects.get(key)!;
  expect(object.contentType).toBe("application/gzip");
  return JSON.parse(gunzipSync(object.data).toString("utf8"));
}

/** 16 KB を超える筆跡（1点あたり 30 バイトほど） */
function longStrokes() {
  const points = Array.from({ length: 1000 }, (_, i) => ({ x: i % 800, y: 20, t: i, p: 0.5 }));
  return [{ color: "#1a1a1a", width: 3, points }];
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

describe("POST /writings", () => {
  test("筆跡と画像を kappaas-blob に、一覧の情報を DynamoDB に置く", async () => {
    const writing = await create(tokenA);

    expect(writing.id).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(writing.imageUrl).toBe(`https://s3.test/writings/user-a/${writing.id}/image.png`);

    const item = mockTable.get(`USER#user-a|WRITING#${writing.id}`);
    expect(item).toMatchObject({
      id: writing.id,
      title: "練習 1",
      width: 800,
      height: 400,
      pageHeight: 400,
      strokesKey: `writings/user-a/${writing.id}/strokes.json`,
      imageKey: `writings/user-a/${writing.id}/image.png`,
    });

    // 筆跡は gzip で縮めて置く
    expect(storedStrokes(`writings/user-a/${writing.id}/strokes.json`)).toEqual(validWritingBody().strokes);
    expect(mockObjects.get(`writings/user-a/${writing.id}/image.png`)!.contentType).toBe("image/png");
  });

  test("お手本の英文（text）を送っても保存しない", async () => {
    const writing = await create(tokenA, { text: "The quick brown fox" });
    expect(mockTable.get(`USER#user-a|WRITING#${writing.id}`)).not.toHaveProperty("text");
  });

  test("タイトルがなければ 400 で、何も保存しない", async () => {
    const res = await request("POST", "/writings", tokenA, validWritingBody({ title: " " }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "タイトルを入力してください" });
    expect(mockTable.size).toBe(0);
    expect(mockObjects.size).toBe(0);
  });

  test("入力がおかしければ 400 で、何も保存しない", async () => {
    const res = await request("POST", "/writings", tokenA, validWritingBody({ strokes: [] }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "何も書かれていません" });
    expect(mockTable.size).toBe(0);
    expect(mockObjects.size).toBe(0);
  });

  test("JSON でなければ 400", async () => {
    expect((await request("POST", "/writings", tokenA, "not json")).status).toBe(400);
  });

  test("本文が大きすぎれば 413", async () => {
    const res = await request("POST", "/writings", tokenA, { image: "a".repeat(21 * 1024 * 1024) });
    expect(res.status).toBe(413);
  });

  test("ほかの API の上限（16 KB）より大きい手書きも保存できる", async () => {
    const res = await request("POST", "/writings", tokenA, validWritingBody({ strokes: longStrokes() }));
    expect(res.status).toBe(201);
  });

  test("トークンがなければ 401", async () => {
    expect((await request("POST", "/writings", null, validWritingBody())).status).toBe(401);
  });

  test("gzip で縮めた本文（Content-Encoding: gzip）も受け取る", async () => {
    const res = await requestGzip("POST", "/writings", tokenA, JSON.stringify(validWritingBody({ strokes: longStrokes() })));
    expect(res.status).toBe(201);
    const { writing } = await res.json();
    expect(storedStrokes(`writings/user-a/${writing.id}/strokes.json`)).toEqual(longStrokes());
  });

  test("ほどいた本文が上限（20 MB）を超えれば、縮めた本文が小さくても 413 で、何も保存しない", async () => {
    // 21 MB の空白は、縮めると数十 KB になる
    const body = `${" ".repeat(21 * 1024 * 1024)}${JSON.stringify(validWritingBody())}`;
    const compressed = gzipSync(body);
    expect(compressed.length).toBeLessThan(1024 * 1024);

    const res = await requestGzip("POST", "/writings", tokenA, compressed);

    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: "データが大きすぎます" });
    expect(mockTable.size).toBe(0);
    expect(mockObjects.size).toBe(0);
  });

  test("gzip と言いながら壊れた本文は 400", async () => {
    const res = await requestGzip("POST", "/writings", tokenA, new TextEncoder().encode("not gzip"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "リクエストの形式が正しくありません" });
  });

  test("gzip 以外の Content-Encoding は 415", async () => {
    const res = await app.request("/writings", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}`, "Content-Type": "application/json", "Content-Encoding": "br" },
      body: JSON.stringify(validWritingBody()),
    });
    expect(res.status).toBe(415);
    expect(mockObjects.size).toBe(0);
  });

  test("筆跡と画像は、片方を置き終わるのを待たずに同時に置く", async () => {
    const { putObject } = await import("../services/blob.js");
    const mocked = vi.mocked(putObject);
    const original = mocked.getMockImplementation()!;
    let inFlight = 0;
    let maxInFlight = 0;
    mocked.mockImplementation(async (...args) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 10));
      inFlight--;
      return original(...args);
    });
    try {
      await create(tokenA);
    } finally {
      mocked.mockImplementation(original);
    }
    expect(maxInFlight).toBe(2);
  });
});

describe("GET /writings", () => {
  test("自分の手書きだけを、新しい順に返す", async () => {
    const first = await create(tokenA, { title: "最初" });
    // ULID は同じミリ秒の中では順序が決まらないため、時刻をずらす
    await new Promise((resolve) => setTimeout(resolve, 2));
    const second = await create(tokenA, { title: "2つめ" });
    await create(tokenB);

    const res = await request("GET", "/writings", tokenA);

    expect(res.status).toBe(200);
    const { writings } = await res.json();
    expect(writings.map((w: { id: string }) => w.id)).toEqual([second.id, first.id]);
    expect(writings[0]).toEqual({
      id: second.id,
      title: "2つめ",
      width: 800,
      height: 400,
      pageHeight: 400,
      ruling: "lined",
      createdAt: expect.any(String),
      updatedAt: null,
      groupId: null,
      imageUrl: `https://s3.test/writings/user-a/${second.id}/image.png`,
    });
  });

  test("画像が kappaas-blob にないものも一覧に出し、imageUrl を空にする", async () => {
    const lost = await create(tokenA, { title: "画像なし" });
    const kept = await create(tokenA, { title: "画像あり" });
    mockObjects.delete(`writings/user-a/${lost.id}/image.png`);

    const res = await request("GET", "/writings", tokenA);
    expect(res.status).toBe(200);
    const { writings } = await res.json();
    const byId = new Map(writings.map((w: { id: string; imageUrl: string }) => [w.id, w.imageUrl]));
    expect(byId.get(lost.id)).toBe("");
    expect(byId.get(kept.id)).toBe(`https://s3.test/writings/user-a/${kept.id}/image.png`);
  });

  test("タイトルを入れる前に保存したもの（title がない）は title を null で返す", async () => {
    mockTable.set("USER#user-a|WRITING#01JFZ8Y8Q2C3D4E5F6G7H8J9K0", {
      PK: "USER#user-a",
      SK: "WRITING#01JFZ8Y8Q2C3D4E5F6G7H8J9K0",
      id: "01JFZ8Y8Q2C3D4E5F6G7H8J9K0",
      width: 800,
      height: 400,
      createdAt: "2026-12-22T00:00:00.000Z",
      strokesKey: "writings/user-a/01JFZ8Y8Q2C3D4E5F6G7H8J9K0/strokes.json",
      imageKey: "writings/user-a/01JFZ8Y8Q2C3D4E5F6G7H8J9K0/image.png",
    });

    const { writings } = await (await request("GET", "/writings", tokenA)).json();

    expect(writings).toHaveLength(1);
    expect(writings[0].title).toBeNull();
    // ページを分ける前に保存したもの（pageHeight がない）は、全体で1ページとして返す
    expect(writings[0].pageHeight).toBe(400);
  });

  test("複数ページのものは、全体の高さと1ページの高さを返す", async () => {
    const created = await create(tokenA, { height: 1200, pageHeight: 400 });

    const { writings } = await (await request("GET", "/writings", tokenA)).json();

    expect(writings[0]).toMatchObject({ id: created.id, height: 1200, pageHeight: 400 });
  });

  test("1件もなければ空の配列", async () => {
    const res = await request("GET", "/writings", tokenA);
    expect(await res.json()).toEqual({ writings: [] });
  });

  test("トークンがなければ 401", async () => {
    expect((await request("GET", "/writings", null)).status).toBe(401);
  });
});

describe("GET /writings/:id", () => {
  test("罫線を選べるようにする前に保存したもの（ruling がない）は four-line で返す", async () => {
    const id = "01JFZ8Y8Q2C3D4E5F6G7H8J9K1";
    mockTable.set(`USER#user-a|WRITING#${id}`, {
      PK: "USER#user-a",
      SK: `WRITING#${id}`,
      id,
      title: "前の手書き",
      width: 1200,
      height: 1680,
      pageHeight: 1680,
      createdAt: "2026-12-22T00:00:00.000Z",
      strokesKey: `writings/user-a/${id}/strokes.json`,
      imageKey: `writings/user-a/${id}/image.png`,
    });

    const { writing } = await (await request("GET", `/writings/${id}`, tokenA)).json();

    expect(writing.ruling).toBe("four-line");
  });

  test("色と太さを選べるようにする前の筆跡（点の配列だけ）も、黒・中のペンの形で返す", async () => {
    const id = "01JFZ8Y8Q2C3D4E5F6G7H8J9K0";
    const points = [{ x: 1, y: 2, t: 0, p: 0.5 }];
    mockTable.set(`USER#user-a|WRITING#${id}`, {
      PK: "USER#user-a",
      SK: `WRITING#${id}`,
      id,
      width: 1200,
      height: 600,
      createdAt: "2026-12-22T00:00:00.000Z",
      strokesKey: `writings/user-a/${id}/strokes.json`,
      imageKey: `writings/user-a/${id}/image.png`,
    });
    mockObjects.set(`writings/user-a/${id}/strokes.json`, {
      data: new TextEncoder().encode(JSON.stringify([points])),
      contentType: "application/json",
    });

    const { writing } = await (await request("GET", `/writings/${id}`, tokenA)).json();

    expect(writing.strokes).toEqual([{ color: "#1a1a1a", width: 3, points }]);
  });

  test("縮める前に置いた筆跡（gzip でない JSON）も読める", async () => {
    const created = await create(tokenA);
    mockObjects.set(`writings/user-a/${created.id}/strokes.json`, {
      data: new TextEncoder().encode(JSON.stringify(validWritingBody().strokes)),
      contentType: "application/json",
    });

    const { writing } = await (await request("GET", `/writings/${created.id}`, tokenA)).json();

    expect(writing.strokes).toEqual(validWritingBody().strokes);
  });

  test("筆跡を付けて返す", async () => {
    const created = await create(tokenA);

    const res = await request("GET", `/writings/${created.id}`, tokenA);

    expect(res.status).toBe(200);
    const { writing } = await res.json();
    expect(writing.id).toBe(created.id);
    expect(writing.title).toBe("練習 1");
    expect(writing.strokes).toEqual(validWritingBody().strokes);
  });

  test("ほかの利用者の手書きは 404", async () => {
    const created = await create(tokenA);
    expect((await request("GET", `/writings/${created.id}`, tokenB)).status).toBe(404);
  });

  test("ない ID や、ID の形がおかしければ 404", async () => {
    expect((await request("GET", "/writings/01JFZ8Y8Q2C3D4E5F6G7H8J9K0", tokenA)).status).toBe(404);
    expect((await request("GET", "/writings/abc", tokenA)).status).toBe(404);
  });
});

describe("PUT /writings/:id", () => {
  test("ほかの API の上限（16 KB）より大きい手書きでも置き換えられる", async () => {
    const created = await create(tokenA);
    const res = await request("PUT", `/writings/${created.id}`, tokenA, validWritingBody({ strokes: longStrokes() }));
    expect(res.status).toBe(200);
  });

  const updatedStrokes = [
    {
      color: "#d32f2f",
      width: 1.5,
      points: [
        { x: 30, y: 500, t: 0, p: 0.4 },
        { x: 40, y: 520, t: 20, p: 0.5 },
      ],
    },
  ];

  test("タイトル・筆跡・画像・大きさを置き換え、作った日時はそのままで更新日時を付ける", async () => {
    const created = await create(tokenA);
    const before = mockTable.get(`USER#user-a|WRITING#${created.id}`)!;

    const res = await request(
      "PUT",
      `/writings/${created.id}`,
      tokenA,
      validWritingBody({ title: "  練習 2  ", height: 800, ruling: "plain", strokes: updatedStrokes })
    );

    expect(res.status).toBe(200);
    const { writing } = await res.json();
    expect(writing.id).toBe(created.id);
    expect(writing.title).toBe("練習 2");
    expect(writing.height).toBe(800);
    expect(writing.ruling).toBe("plain");
    expect(writing.createdAt).toBe(before.createdAt);
    expect(writing.updatedAt).toEqual(expect.any(String));

    const item = mockTable.get(`USER#user-a|WRITING#${created.id}`)!;
    expect(item.createdAt).toBe(before.createdAt);
    expect(item.updatedAt).toBe(writing.updatedAt);
    expect(item.ruling).toBe("plain");
    expect(item.strokesKey).toBe(before.strokesKey);
    expect(item.imageKey).toBe(before.imageKey);
    // kappaas-blob では同じキーに上書きし、増やさない
    expect(mockObjects.size).toBe(2);
    expect(storedStrokes(`writings/user-a/${created.id}/strokes.json`)).toEqual(updatedStrokes);

    const detail = await (await request("GET", `/writings/${created.id}`, tokenA)).json();
    expect(detail.writing.strokes).toEqual(updatedStrokes);
    expect(detail.writing.updatedAt).toBe(writing.updatedAt);
  });

  test("編集していないものの updatedAt は null", async () => {
    const created = await create(tokenA);
    const { writing } = await (await request("GET", `/writings/${created.id}`, tokenA)).json();
    expect(writing.updatedAt).toBeNull();
  });

  test("入力がおかしければ 400 で、元のまま残す", async () => {
    const created = await create(tokenA);

    const res = await request("PUT", `/writings/${created.id}`, tokenA, validWritingBody({ title: "" }));

    expect(res.status).toBe(400);
    const item = mockTable.get(`USER#user-a|WRITING#${created.id}`)!;
    expect(item.title).toBe("練習 1");
    expect(item.updatedAt).toBeUndefined();
  });

  test("ほかの利用者の手書きは書き換えられない（404）", async () => {
    const created = await create(tokenA);

    const res = await request("PUT", `/writings/${created.id}`, tokenB, validWritingBody({ title: "乗っ取り" }));

    expect(res.status).toBe(404);
    expect(mockTable.get(`USER#user-a|WRITING#${created.id}`)!.title).toBe("練習 1");
    expect(mockTable.has(`USER#user-b|WRITING#${created.id}`)).toBe(false);
  });

  test("ない ID や、ID の形がおかしければ 404", async () => {
    expect((await request("PUT", "/writings/01JFZ8Y8Q2C3D4E5F6G7H8J9K0", tokenA, validWritingBody())).status).toBe(404);
    expect((await request("PUT", "/writings/abc", tokenA, validWritingBody())).status).toBe(404);
    expect(mockTable.size).toBe(0);
    expect(mockObjects.size).toBe(0);
  });

  test("ログインしていなければ 401", async () => {
    const created = await create(tokenA);
    expect((await request("PUT", `/writings/${created.id}`, null, validWritingBody())).status).toBe(401);
  });
});

describe("DELETE /writings/:id", () => {
  test("DynamoDB と kappaas-blob の両方から消す", async () => {
    const created = await create(tokenA);

    const res = await request("DELETE", `/writings/${created.id}`, tokenA);

    expect(res.status).toBe(204);
    expect(mockTable.size).toBe(0);
    expect(mockObjects.size).toBe(0);
  });

  test("ほかの利用者の手書きは消せない（404）", async () => {
    const created = await create(tokenA);

    expect((await request("DELETE", `/writings/${created.id}`, tokenB)).status).toBe(404);
    expect(mockTable.size).toBe(1);
    expect(mockObjects.size).toBe(2);
  });

  test("ない ID は 404", async () => {
    expect((await request("DELETE", "/writings/01JFZ8Y8Q2C3D4E5F6G7H8J9K0", tokenA)).status).toBe(404);
  });
});

describe("処理ごとの時間のログ（TIMING_LOG）", () => {
  /** 要求のあいだに stdout へ出た timing のログ */
  async function timingLogs(run: () => Promise<unknown>): Promise<Record<string, unknown>[]> {
    const lines: string[] = [];
    const spy = vi.spyOn(process.stdout, "write").mockImplementation((chunk: string | Uint8Array) => {
      lines.push(String(chunk));
      return true;
    });
    try {
      await run();
    } finally {
      spy.mockRestore();
    }
    return lines
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .filter((entry) => String(entry.message).endsWith(" timing"));
  }

  test("TIMING_LOG=true なら、保存・編集・読み込みの処理ごとの時間を1行ずつ出す。ID は出さない", async () => {
    vi.stubEnv("TIMING_LOG", "true");
    try {
      const created = await create(tokenA);
      const logs = await timingLogs(async () => {
        await requestGzip("PUT", `/writings/${created.id}`, tokenA, JSON.stringify(validWritingBody({ title: "直した" })));
        await request("GET", `/writings/${created.id}`, tokenA);
      });

      expect(logs.map((entry) => entry.message)).toEqual(["PUT /writings/:id timing", "GET /writings/:id timing"]);
      const [put, get] = logs as [Record<string, unknown>, Record<string, unknown>];
      expect(put.status).toBe(200);
      expect(typeof put.total_ms).toBe("number");
      expect(Object.keys(put.timings_ms as object).sort()).toEqual(
        [
          "blob.downloadUrl",
          "blob.putImage",
          "blob.putStrokes",
          "dynamo.getItem",
          "dynamo.putItem",
          "encodeStrokes",
          "gunzipBody",
          "parseJson",
          "readBody",
          "validate",
        ].sort()
      );
      expect(Object.keys(get.timings_ms as object).sort()).toEqual(
        ["blob.downloadUrl", "blob.getStrokes", "dynamo.getItem", "gunzipStrokes", "parseStrokes"].sort()
      );
      const text = JSON.stringify(logs);
      expect(text).not.toContain(created.id);
      expect(text).not.toContain("user-a");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  test("TIMING_LOG がなければ出さない", async () => {
    const created = await create(tokenA);
    const logs = await timingLogs(() => request("GET", `/writings/${created.id}`, tokenA));
    expect(logs).toEqual([]);
  });
});

describe("GET /health", () => {
  test("認証なしで 200", async () => {
    expect((await app.request("/health")).status).toBe(200);
  });
});
