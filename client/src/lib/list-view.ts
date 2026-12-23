"use client";
import { useEffect, useState } from "react";

/** 一覧の表示の形。card はカードを並べる、list は1行ずつ並べる */
export type ListView = "card" | "list";

const STORAGE_KEY = "writingListView";
const DEFAULT_VIEW: ListView = "card";

function isListView(value: unknown): value is ListView {
  return value === "card" || value === "list";
}

/** 一覧の表示の形を、次に開いたときも同じになるよう localStorage に残す */
export function useListView(): [ListView, (view: ListView) => void] {
  const [view, setView] = useState<ListView>(DEFAULT_VIEW);

  // サーバーで描いた HTML と食い違わないよう、読み込むのは画面に出てからにする
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isListView(saved)) setView(saved);
  }, []);

  function changeView(next: ListView) {
    setView(next);
    localStorage.setItem(STORAGE_KEY, next);
  }

  return [view, changeView];
}

const GROUP_FILTER_KEY = "writingListGroup";

/** 一覧の左のツリーで選んでいるもの（all・none・グループの ID）を、次に開いたときも同じになるよう残す */
export function useGroupFilter(): [string, (filter: string) => void] {
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    const saved = localStorage.getItem(GROUP_FILTER_KEY);
    if (saved) setFilter(saved);
  }, []);

  function changeFilter(next: string) {
    setFilter(next);
    localStorage.setItem(GROUP_FILTER_KEY, next);
  }

  return [filter, changeFilter];
}
