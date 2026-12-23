"use client";
import { DEFAULT_RULING, isRuling, type Ruling } from "./handwriting";

const STORAGE_KEY = "ruling";

/** 最後に選んだ罫線（新規作成の最初の罫線にする）。なければ4線 */
export function loadLastRuling(): Ruling {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return isRuling(saved) ? saved : DEFAULT_RULING;
  } catch {
    return DEFAULT_RULING;
  }
}

/** 選んだ罫線を、次の新規作成のために残す */
export function saveLastRuling(ruling: Ruling): void {
  try {
    localStorage.setItem(STORAGE_KEY, ruling);
  } catch {
    // 残せなくても、この画面では選んだ罫線のまま使える
  }
}
