import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { KappaasBlobError, deleteObjects, getDownloadUrl, getObject, putObject } from "../services/blob.js";

// ---------------------------------------------------------------------------
// kappaas-blob の代わりに、受け取ったリクエストを記録して決めた応答を返すサーバー
// ---------------------------------------------------------------------------
type Recorded = { method: string; url: string; authorization?: string; contentType?: string; body: Buffer };
type Reply = { status: number; headers?: Record<string, string>; body?: string | Buffer };

let server: Server;
let recorded: Recorded[] = [];
let replies: Reply[] = [];
let tokenPath: string;

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

beforeAll(async () => {
  server = createServer(async (req, res) => {
    recorded.push({
      method: req.method ?? "",
      url: req.url ?? "",
      authorization: req.headers.authorization,
      contentType: req.headers["content-type"],
      body: await readBody(req),
    });
    const reply = replies.shift() ?? { status: 500 };
    res.writeHead(reply.status, reply.headers).end(reply.body);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  process.env.KAPPAAS_BLOB_URL = `http://127.0.0.1:${port}/`;
  tokenPath = join(await mkdtemp(join(tmpdir(), "shakyo-blob-")), "token");
  process.env.KAPPAAS_BLOB_TOKEN_PATH = tokenPath;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(async () => {
  recorded = [];
  replies = [];
  await writeFile(tokenPath, "token-1\n");
});

describe("putObject", () => {
  test("キーの階層ごとにエンコードし、トークンと Content-Type を付けて PUT する", async () => {
    replies.push({ status: 201, body: "{}" });
    await putObject("writings/user a/01/image.png", new Uint8Array([1, 2, 3]), "image/png");
    expect(recorded[0]).toMatchObject({
      method: "PUT",
      url: "/v1/objects/writings/user%20a/01/image.png",
      authorization: "Bearer token-1",
      contentType: "image/png",
    });
    expect([...recorded[0].body]).toEqual([1, 2, 3]);
  });

  test("トークンのファイルが入れ替わったら、新しいトークンを送る", async () => {
    replies.push({ status: 200, body: "{}" }, { status: 200, body: "{}" });
    await putObject("a.json", new Uint8Array(), "application/json");
    await writeFile(tokenPath, "token-2\n");
    await putObject("a.json", new Uint8Array(), "application/json");
    expect(recorded.map((r) => r.authorization)).toEqual(["Bearer token-1", "Bearer token-2"]);
  });

  test("成功以外なら KappaasBlobError（ステータスを持つ）", async () => {
    replies.push({ status: 503, body: '{"code":"SERVICE_UNAVAILABLE"}' });
    await expect(putObject("a.json", new Uint8Array(), "application/json")).rejects.toMatchObject({
      name: "KappaasBlobError",
      status: 503,
    });
  });
});

describe("getObject", () => {
  test("本体と Content-Type を返す", async () => {
    replies.push({ status: 200, headers: { "Content-Type": "application/json" }, body: "[1]" });
    const object = await getObject("writings/u/01/strokes.json");
    expect(recorded[0]).toMatchObject({ method: "GET", url: "/v1/objects/writings/u/01/strokes.json" });
    expect(new TextDecoder().decode(object!.data)).toBe("[1]");
    expect(object!.contentType).toBe("application/json");
  });

  test("404 なら null", async () => {
    replies.push({ status: 404, body: '{"code":"NOT_FOUND"}' });
    expect(await getObject("missing.json")).toBeNull();
  });

  test("403 なら KappaasBlobError", async () => {
    replies.push({ status: 403, body: "{}" });
    await expect(getObject("a.json")).rejects.toBeInstanceOf(KappaasBlobError);
  });
});

describe("deleteObjects", () => {
  test("キーごとに DELETE する", async () => {
    replies.push({ status: 204 }, { status: 204 });
    await deleteObjects(["a/strokes.json", "a/image.png"]);
    expect(recorded.map((r) => `${r.method} ${r.url}`).sort()).toEqual([
      "DELETE /v1/objects/a/image.png",
      "DELETE /v1/objects/a/strokes.json",
    ]);
  });

  test("失敗したキーがあれば KappaasBlobError", async () => {
    replies.push({ status: 204 }, { status: 500 });
    await expect(deleteObjects(["a", "b"])).rejects.toBeInstanceOf(KappaasBlobError);
  });
});

describe("getDownloadUrl", () => {
  test("キーを JSON で送り、プリサインド URL を返す", async () => {
    replies.push({ status: 201, body: JSON.stringify({ url: "https://s3.example/x", method: "GET" }) });
    expect(await getDownloadUrl("writings/u/01/image.png")).toBe("https://s3.example/x");
    expect(recorded[0]).toMatchObject({ method: "POST", url: "/v1/download-urls", contentType: "application/json" });
    expect(JSON.parse(recorded[0].body.toString())).toEqual({ key: "writings/u/01/image.png" });
  });

  test("404 なら null", async () => {
    replies.push({ status: 404, body: "{}" });
    expect(await getDownloadUrl("missing.png")).toBeNull();
  });

  test("応答に url がなければ KappaasBlobError", async () => {
    replies.push({ status: 201, body: "{}" });
    await expect(getDownloadUrl("a.png")).rejects.toBeInstanceOf(KappaasBlobError);
  });
});

test("接続できなければ KappaasBlobError", async () => {
  const saved = process.env.KAPPAAS_BLOB_URL;
  process.env.KAPPAAS_BLOB_URL = "http://127.0.0.1:1";
  try {
    await expect(getObject("a.json")).rejects.toBeInstanceOf(KappaasBlobError);
  } finally {
    process.env.KAPPAAS_BLOB_URL = saved;
  }
});
