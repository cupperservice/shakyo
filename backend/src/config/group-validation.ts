import { isValidWritingId, type ValidationResult } from "./writing-validation.js";

export const MAX_GROUP_NAME_LENGTH = 50;
/** 1人が作れるグループの数 */
export const MAX_GROUPS = 100;

/** グループの ID も ulid で作るので、手書きと同じ形 */
export function isValidGroupId(id: string): boolean {
  return isValidWritingId(id);
}

/** { name } を読み、グループの名前として確かめる */
export function validateGroupName(body: unknown): ValidationResult<string> {
  if (typeof body !== "object" || body === null) {
    return { ok: false, error: "リクエストの形式が正しくありません" };
  }
  const { name } = body as Record<string, unknown>;
  if (typeof name !== "string" || !name.trim()) {
    return { ok: false, error: "グループの名前を入力してください" };
  }
  const normalized = name.trim();
  if (normalized.length > MAX_GROUP_NAME_LENGTH) {
    return { ok: false, error: `グループの名前は${MAX_GROUP_NAME_LENGTH}文字以内にしてください` };
  }
  return { ok: true, value: normalized };
}

/** { groupId } を読む。null は未分類に戻す */
export function validateMoveInput(body: unknown): ValidationResult<string | null> {
  if (typeof body !== "object" || body === null || !("groupId" in body)) {
    return { ok: false, error: "リクエストの形式が正しくありません" };
  }
  const { groupId } = body as Record<string, unknown>;
  if (groupId === null) return { ok: true, value: null };
  if (typeof groupId !== "string" || !isValidGroupId(groupId)) {
    return { ok: false, error: "グループが見つかりません" };
  }
  return { ok: true, value: groupId };
}
