import { readFile } from "node:fs/promises";
import { getKappaasBlobTokenPath, getKappaasBlobUrl } from "../lib/env.js";

// 筆跡と画像は kappaas-blob（S3 の保管サービス）に置く。S3 のキーの先頭は kappaas-blob が shakyo/ にするので、ここでは付けない

// kappaas-blob が応答しないときに、利用者を待たせ続けないための上限
const REQUEST_TIMEOUT_MS = 10_000;

/** kappaas-blob が成功以外を返した、または届かなかった。応答の本文は内部の情報なので、ステータスだけを持つ */
export class KappaasBlobError extends Error {
  constructor(
    message: string,
    public readonly status?: number
  ) {
    super(message);
    this.name = "KappaasBlobError";
  }
}

// kubelet が期限の前にトークンを入れ替えるので、毎回ファイルから読み直す
async function authorizationHeader(): Promise<string> {
  const token = (await readFile(getKappaasBlobTokenPath(), "utf8")).trim();
  return `Bearer ${token}`;
}

// キーは / で階層を表すので、階層ごとにエンコードして / はそのまま残す
function objectPath(key: string): string {
  return `/v1/objects/${key.split("/").map(encodeURIComponent).join("/")}`;
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", await authorizationHeader());
  try {
    return await fetch(`${getKappaasBlobUrl()}${path}`, {
      ...init,
      headers,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new KappaasBlobError("kappaas-blob に接続できません");
  }
}

function assertOk(response: Response, operation: string): void {
  if (!response.ok) {
    throw new KappaasBlobError(`kappaas-blob の${operation}に失敗しました`, response.status);
  }
}

export async function putObject(key: string, body: Uint8Array, contentType: string): Promise<void> {
  const response = await request(objectPath(key), {
    method: "PUT",
    headers: { "Content-Type": contentType },
    // fetch の本文は ArrayBuffer を持つ型でなければならない（SharedArrayBuffer の場合を除くためコピーする）
    body: new Uint8Array(body),
  });
  assertOk(response, "保存");
  // 本文（メタデータ）は使わないので捨てる
  await response.body?.cancel();
}

/** ないときは null */
export async function getObject(key: string): Promise<{ data: Uint8Array; contentType: string } | null> {
  const response = await request(objectPath(key));
  if (response.status === 404) {
    await response.body?.cancel();
    return null;
  }
  assertOk(response, "取得");
  return {
    data: new Uint8Array(await response.arrayBuffer()),
    contentType: response.headers.get("Content-Type") ?? "application/octet-stream",
  };
}

/** まとめて消す。ないキーはエラーにならない（kappaas-blob が 204 を返す） */
export async function deleteObjects(keys: string[]): Promise<void> {
  await Promise.all(
    keys.map(async (key) => {
      const response = await request(objectPath(key), { method: "DELETE" });
      assertOk(response, "削除");
      await response.body?.cancel();
    })
  );
}

/**
 * ブラウザに見せる URL（S3 のプリサインド URL。有効期間は kappaas-blob が決める。既定 15 分）。
 * オブジェクトがないときは null
 */
export async function getDownloadUrl(key: string): Promise<string | null> {
  const response = await request("/v1/download-urls", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key }),
  });
  if (response.status === 404) {
    await response.body?.cancel();
    return null;
  }
  assertOk(response, "URL の発行");
  const { url } = (await response.json()) as { url?: unknown };
  if (typeof url !== "string") throw new KappaasBlobError("kappaas-blob の応答の形が違います");
  return url;
}
