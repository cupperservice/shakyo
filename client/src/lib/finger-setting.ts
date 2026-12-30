"use client";
import { useEffect, useState } from "react";

const STORAGE_KEY = "fingerDrawing";

/** on・off は自分で選んだもの。pen は、選ぶ前にペンで書いたので自動で切ったもの */
type Saved = "on" | "off" | "pen";

function load(): Saved | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === "on" || saved === "off" || saved === "pen" ? saved : null;
  } catch {
    return null;
  }
}

function save(value: Saved): void {
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // 残せなくても、この画面では選んだまま使える
  }
}

export interface FingerDrawing {
  /** タッチが使える端末か。使えなければ切り替えを出さない */
  available: boolean;
  /** 指（と、指と同じに見えるタッチペン）で書くか。切っていれば指はスクロール */
  enabled: boolean;
  /** 利用者が切り替えた */
  choose: (enabled: boolean) => void;
  /** 端末がペンと見分けるもので書いた。自分で選ぶ前なら、手のひらで線が付かないよう切る */
  onPenUsed: () => void;
}

/** 「指で書く」の切り替え。選んだものを localStorage に残し、どの画面でも同じにする */
export function useFingerDrawing(defaultEnabled: boolean): FingerDrawing {
  const [available, setAvailable] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);

  // サーバーで描いた HTML と食い違わないよう、読むのは画面に出てからにする
  useEffect(() => {
    setAvailable(navigator.maxTouchPoints > 0);
    setSaved(load());
  }, []);

  function change(next: Saved) {
    setSaved(next);
    save(next);
  }

  return {
    available,
    enabled: available && (saved === null ? defaultEnabled : saved === "on"),
    choose: (enabled) => change(enabled ? "on" : "off"),
    onPenUsed: () => {
      if (saved === null) change("pen");
    },
  };
}
