import { ulid } from "ulid";
import { DEFAULT_RULING, normalizeStoredStroke, type WritingInput } from "../config/writing-validation.js";
import type { Stroke, WritingDetail, WritingItem, WritingSummary } from "../types/index.js";
import { deleteItem, getItem, putItem, query } from "./dynamo.js";
import { deleteObjects, getDownloadUrl, getObject, putObject } from "./blob.js";
import { gunzip, gzip, isGzip } from "../lib/gzip.js";
import { timed, timedSync } from "../lib/timing.js";

const SK_PREFIX = "WRITING#";

/**
 * 筆跡は gzip で縮めて置く（JSON は数 MB になるが、1/8 ほどになる）。キーは strokes.json のまま。
 * 前に縮めずに置いたものもあるので、読むときは先頭の2バイトで見分ける
 */
const STROKES_CONTENT_TYPE = "application/gzip";
/** 置いた筆跡をほどくときの上限（受け取る本文の上限より十分大きく、壊れたデータでメモリを使い切らない） */
const MAX_STORED_STROKES_BYTES = 64 * 1024 * 1024;

async function encodeStrokes(strokes: Stroke[]): Promise<Uint8Array> {
  return timed("encodeStrokes", () => gzip(new TextEncoder().encode(JSON.stringify(strokes))));
}

async function decodeStrokes(data: Uint8Array): Promise<unknown[]> {
  const json = isGzip(data) ? await timed("gunzipStrokes", () => gunzip(data, MAX_STORED_STROKES_BYTES)) : data;
  return timedSync("parseStrokes", () => JSON.parse(new TextDecoder().decode(json)));
}

/** 筆跡と画像を同時に置く（順に置くより、kappaas-blob と S3 を往復する時間が短くなる） */
async function putStrokesAndImage(strokesKey: string, imageKey: string, input: WritingInput): Promise<void> {
  await Promise.all([
    encodeStrokes(input.strokes).then((data) =>
      timed("blob.putStrokes", () => putObject(strokesKey, data, STROKES_CONTENT_TYPE))
    ),
    timed("blob.putImage", () => putObject(imageKey, input.image, "image/png")),
  ]);
}

export function userPk(userId: string): string {
  return `USER#${userId}`;
}

function writingSk(id: string): string {
  return `${SK_PREFIX}${id}`;
}

async function toSummary(item: WritingItem): Promise<WritingSummary> {
  return {
    id: item.id,
    title: item.title ?? null,
    width: item.width,
    height: item.height,
    // ページを分ける前に保存したものは、全体で1ページ
    pageHeight: item.pageHeight ?? item.height,
    ruling: item.ruling ?? DEFAULT_RULING,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt ?? null,
    groupId: item.groupId ?? null,
    // 画像は保存のときに DynamoDB より先に書くので、ふつうはある。なくても一覧全体は返せるよう、空の URL にする
    imageUrl: (await timed("blob.downloadUrl", () => getDownloadUrl(item.imageKey))) ?? "",
  };
}

/**
 * 手書きを保存する。筆跡は大きくなりうるので（DynamoDB のアイテムは 400KB まで）kappaas-blob（S3）に置き、
 * DynamoDB には一覧に要る情報とキーだけを置く。
 */
export async function createWriting(userId: string, input: WritingInput): Promise<WritingSummary> {
  const id = ulid();
  const prefix = `writings/${userId}/${id}`;
  const strokesKey = `${prefix}/strokes.json`;
  const imageKey = `${prefix}/image.png`;

  // kappaas-blob を先に書く。DynamoDB に書けなかったときに残るのは、一覧に出ないファイルだけになる
  await putStrokesAndImage(strokesKey, imageKey, input);

  const item: WritingItem = {
    PK: userPk(userId),
    SK: writingSk(id),
    id,
    title: input.title,
    width: input.width,
    height: input.height,
    pageHeight: input.pageHeight,
    ruling: input.ruling,
    ...(input.groupId && { groupId: input.groupId }),
    createdAt: new Date().toISOString(),
    strokesKey,
    imageKey,
  };
  await timed("dynamo.putItem", () => putItem({ ...item }));
  return toSummary(item);
}

/**
 * 自分の手書き1件を、新しいタイトル・筆跡・画像で置き換える。作った日時はそのままで、更新日時を付ける。
 * ほかの利用者のものや、ないものは null
 */
export async function updateWriting(
  userId: string,
  id: string,
  input: WritingInput
): Promise<WritingSummary | null> {
  const item = await timed("dynamo.getItem", () => getItem<WritingItem>(userPk(userId), writingSk(id)));
  if (!item) return null;

  // 同じキーに上書きする（前に縮めずに置いたものも、ここで縮めた形になる）
  await putStrokesAndImage(item.strokesKey, item.imageKey, input);

  const updated: WritingItem = {
    ...item,
    title: input.title,
    width: input.width,
    height: input.height,
    pageHeight: input.pageHeight,
    ruling: input.ruling,
    updatedAt: new Date().toISOString(),
  };
  await timed("dynamo.putItem", () => putItem({ ...updated }));
  return toSummary(updated);
}

/**
 * 自分の手書き1件を、グループに入れる（null なら未分類に戻す）。
 * 中身は変えないので、更新日時は変えない。ほかの利用者のものや、ないものは null
 */
export async function moveWriting(
  userId: string,
  id: string,
  groupId: string | null
): Promise<WritingSummary | null> {
  const item = await getItem<WritingItem>(userPk(userId), writingSk(id));
  if (!item) return null;
  const moved: WritingItem = { ...item, groupId: groupId ?? undefined };
  if (!groupId) delete moved.groupId;
  await putItem({ ...moved });
  return toSummary(moved);
}

/** グループに入っている自分の手書きを、すべて未分類に戻す */
export async function ungroupWritings(userId: string, groupId: string): Promise<void> {
  const items = await query<WritingItem>(userPk(userId), SK_PREFIX);
  for (const item of items) {
    if (item.groupId !== groupId) continue;
    const ungrouped: WritingItem = { ...item };
    delete ungrouped.groupId;
    await putItem({ ...ungrouped });
  }
}

/** 自分の手書きの一覧（新しい順） */
export async function listWritings(userId: string): Promise<WritingSummary[]> {
  const items = await timed("dynamo.query", () => query<WritingItem>(userPk(userId), SK_PREFIX));
  // ULID は時刻順に並ぶので、SK の降順が新しい順になる
  items.sort((a, b) => (a.SK < b.SK ? 1 : a.SK > b.SK ? -1 : 0));
  return Promise.all(items.map(toSummary));
}

/** 自分の手書き1件。ほかの利用者のものや、ないものは null */
export async function getWriting(userId: string, id: string): Promise<WritingDetail | null> {
  const item = await timed("dynamo.getItem", () => getItem<WritingItem>(userPk(userId), writingSk(id)));
  if (!item) return null;
  const object = await timed("blob.getStrokes", () => getObject(item.strokesKey));
  const stored: unknown[] = object ? await decodeStrokes(object.data) : [];
  // 色と太さを選べるようにする前に保存した筆跡（点の配列だけ）も、いまの形で返す
  const strokes: Stroke[] = stored.map(normalizeStoredStroke);
  return { ...(await toSummary(item)), strokes };
}

/** 自分の手書き1件を消す。なければ false */
export async function deleteWriting(userId: string, id: string): Promise<boolean> {
  const item = await getItem<WritingItem>(userPk(userId), writingSk(id));
  if (!item) return false;
  // DynamoDB を先に消す。kappaas-blob で消せなかったときに残るのは、一覧に出ないファイルだけになる
  await deleteItem(item.PK, item.SK);
  await deleteObjects([item.strokesKey, item.imageKey]);
  return true;
}
