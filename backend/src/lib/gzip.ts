import { promisify } from "node:util";
import { gunzip as gunzipCallback, gzip as gzipCallback } from "node:zlib";

const gzipAsync = promisify(gzipCallback);
const gunzipAsync = promisify(gunzipCallback);

/** ほどいた結果が上限を超えた（小さく縮めた巨大なデータでメモリを使い切らせないため、途中で止める） */
export class GzipTooLargeError extends Error {
  constructor() {
    super("ほどいたデータが大きすぎます");
    this.name = "GzipTooLargeError";
  }
}

/** gzip の形式でない、または壊れている */
export class GzipFormatError extends Error {
  constructor() {
    super("gzip の形式が正しくありません");
    this.name = "GzipFormatError";
  }
}

/** gzip のデータは 0x1f 0x8b で始まる（JSON はこの2バイトで始まらない） */
export function isGzip(data: Uint8Array): boolean {
  return data.length >= 2 && data[0] === 0x1f && data[1] === 0x8b;
}

export async function gzip(data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await gzipAsync(data));
}

/** maxBytes を超えてほどけるものは GzipTooLargeError、形式が違うものは GzipFormatError */
export async function gunzip(data: Uint8Array, maxBytes: number): Promise<Uint8Array> {
  try {
    return new Uint8Array(await gunzipAsync(data, { maxOutputLength: maxBytes }));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE") throw new GzipTooLargeError();
    throw new GzipFormatError();
  }
}
