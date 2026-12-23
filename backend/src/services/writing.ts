import { ulid } from "ulid";
import { DEFAULT_RULING, normalizeStoredStroke, type WritingInput } from "../config/writing-validation.js";
import type { Stroke, WritingDetail, WritingItem, WritingSummary } from "../types/index.js";
import { deleteItem, getItem, putItem, query } from "./dynamo.js";
import { DATA_BUCKET, deleteObjects, getObjectBinary, getPresignedUrl, putObjectBinary } from "./s3.js";

const SK_PREFIX = "WRITING#";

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
    imageUrl: await getPresignedUrl(DATA_BUCKET, item.imageKey),
  };
}

/**
 * 手書きを保存する。筆跡は大きくなりうるので（DynamoDB のアイテムは 400KB まで）S3 に置き、
 * DynamoDB には一覧に要る情報と S3 のキーだけを置く。
 */
export async function createWriting(userId: string, input: WritingInput): Promise<WritingSummary> {
  const id = ulid();
  const prefix = `writings/${userId}/${id}`;
  const strokesKey = `${prefix}/strokes.json`;
  const imageKey = `${prefix}/image.png`;

  // S3 を先に書く。DynamoDB に書けなかったときに残るのは、一覧に出ないファイルだけになる
  await putObjectBinary(
    DATA_BUCKET,
    strokesKey,
    new TextEncoder().encode(JSON.stringify(input.strokes)),
    "application/json"
  );
  await putObjectBinary(DATA_BUCKET, imageKey, input.image, "image/png");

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
  await putItem({ ...item });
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
  const item = await getItem<WritingItem>(userPk(userId), writingSk(id));
  if (!item) return null;

  // S3 は同じキーに上書きする
  await putObjectBinary(
    DATA_BUCKET,
    item.strokesKey,
    new TextEncoder().encode(JSON.stringify(input.strokes)),
    "application/json"
  );
  await putObjectBinary(DATA_BUCKET, item.imageKey, input.image, "image/png");

  const updated: WritingItem = {
    ...item,
    title: input.title,
    width: input.width,
    height: input.height,
    pageHeight: input.pageHeight,
    ruling: input.ruling,
    updatedAt: new Date().toISOString(),
  };
  await putItem({ ...updated });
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
  const items = await query<WritingItem>(userPk(userId), SK_PREFIX);
  // ULID は時刻順に並ぶので、SK の降順が新しい順になる
  items.sort((a, b) => (a.SK < b.SK ? 1 : a.SK > b.SK ? -1 : 0));
  return Promise.all(items.map(toSummary));
}

/** 自分の手書き1件。ほかの利用者のものや、ないものは null */
export async function getWriting(userId: string, id: string): Promise<WritingDetail | null> {
  const item = await getItem<WritingItem>(userPk(userId), writingSk(id));
  if (!item) return null;
  const object = await getObjectBinary(DATA_BUCKET, item.strokesKey);
  const stored: unknown[] = object ? JSON.parse(new TextDecoder().decode(object.data)) : [];
  // 色と太さを選べるようにする前に保存した筆跡（点の配列だけ）も、いまの形で返す
  const strokes: Stroke[] = stored.map(normalizeStoredStroke);
  return { ...(await toSummary(item)), strokes };
}

/** 自分の手書き1件を消す。なければ false */
export async function deleteWriting(userId: string, id: string): Promise<boolean> {
  const item = await getItem<WritingItem>(userPk(userId), writingSk(id));
  if (!item) return false;
  // DynamoDB を先に消す。S3 を消せなかったときに残るのは、一覧に出ないファイルだけになる
  await deleteItem(item.PK, item.SK);
  await deleteObjects(DATA_BUCKET, [item.strokesKey, item.imageKey]);
  return true;
}
