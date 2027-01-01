"use client";
import { useEffect, useState } from "react";
import { monthOf, type YearMonth } from "./calendar";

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

/** 一覧の分け方。group は左のツリーでグループごとに、calendar は作った日ごとに見る */
export type ListMode = "group" | "calendar";

const LIST_MODE_KEY = "writingListMode";

/** 一覧の分け方を、次に開いたときも同じになるよう localStorage に残す */
export function useListMode(): [ListMode, (mode: ListMode) => void] {
  const [mode, setMode] = useState<ListMode>("group");

  useEffect(() => {
    if (localStorage.getItem(LIST_MODE_KEY) === "calendar") setMode("calendar");
  }, []);

  function changeMode(next: ListMode) {
    setMode(next);
    localStorage.setItem(LIST_MODE_KEY, next);
  }

  return [mode, changeMode];
}

/** カレンダーで見ているところ。day は選んでいる日（dayKey）で、なければ月全体 */
export interface CalendarPosition {
  month: YearMonth;
  day: string | null;
}

const CALENDAR_POSITION_KEY = "writingCalendarPosition";

function loadCalendarPosition(): CalendarPosition | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(CALENDAR_POSITION_KEY) ?? "null");
    const { year, month } = saved.month;
    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return null;
    return { month: { year, month }, day: typeof saved.day === "string" ? saved.day : null };
  } catch {
    return null;
  }
}

/**
 * カレンダーで見ているところ。文章を開いて戻ったときに同じ月と日へ戻れるよう、タブを閉じるまで残す。
 * 最初は今月。一覧を読み込んだあとに（ブラウザで）使い始めるので、はじめから読む
 */
export function useCalendarPosition(): [CalendarPosition, (position: CalendarPosition) => void] {
  const [position, setPosition] = useState<CalendarPosition>(
    () => loadCalendarPosition() ?? { month: monthOf(new Date()), day: null }
  );

  function changePosition(next: CalendarPosition) {
    setPosition(next);
    sessionStorage.setItem(CALENDAR_POSITION_KEY, JSON.stringify(next));
  }

  return [position, changePosition];
}

/** 新しく書き始めるときは、保存して戻ったら今月が出るようにする */
export function clearCalendarPosition(): void {
  sessionStorage.removeItem(CALENDAR_POSITION_KEY);
}
