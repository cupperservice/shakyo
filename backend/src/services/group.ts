import { ulid } from "ulid";
import type { Group, GroupItem } from "../types/index.js";
import { deleteItem, getItem, putItem, query } from "./dynamo.js";
import { ungroupWritings, userPk } from "./writing.js";

const SK_PREFIX = "GROUP#";

function groupSk(id: string): string {
  return `${SK_PREFIX}${id}`;
}

function toGroup(item: GroupItem): Group {
  return { id: item.id, name: item.name, createdAt: item.createdAt };
}

/** 自分のグループの一覧（名前順） */
export async function listGroups(userId: string): Promise<Group[]> {
  const items = await query<GroupItem>(userPk(userId), SK_PREFIX);
  return items.map(toGroup).sort((a, b) => a.name.localeCompare(b.name, "ja"));
}

/** 自分のグループ1件。ほかの利用者のものや、ないものは null */
export async function getGroup(userId: string, id: string): Promise<Group | null> {
  const item = await getItem<GroupItem>(userPk(userId), groupSk(id));
  return item ? toGroup(item) : null;
}

/** グループの数 */
export async function countGroups(userId: string): Promise<number> {
  return (await query<GroupItem>(userPk(userId), SK_PREFIX)).length;
}

export async function createGroup(userId: string, name: string): Promise<Group> {
  const id = ulid();
  const item: GroupItem = {
    PK: userPk(userId),
    SK: groupSk(id),
    id,
    name,
    createdAt: new Date().toISOString(),
  };
  await putItem({ ...item });
  return toGroup(item);
}

/** 名前を変える。ほかの利用者のものや、ないものは null */
export async function renameGroup(userId: string, id: string, name: string): Promise<Group | null> {
  const item = await getItem<GroupItem>(userPk(userId), groupSk(id));
  if (!item) return null;
  const renamed: GroupItem = { ...item, name };
  await putItem({ ...renamed });
  return toGroup(renamed);
}

/**
 * グループを消す。中の手書きは消さずに未分類に戻す。なければ false。
 * 手書きを先に戻す。途中で失敗しても、グループが残るだけで手書きは失われない
 */
export async function deleteGroup(userId: string, id: string): Promise<boolean> {
  const item = await getItem<GroupItem>(userPk(userId), groupSk(id));
  if (!item) return false;
  await ungroupWritings(userId, id);
  await deleteItem(item.PK, item.SK);
  return true;
}
