"use client";
import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";

/** 長押しとみなすまでの時間（ミリ秒） */
const LONG_PRESS_MS = 500;
/** 長押しの途中でこれより動いたら、スクロールとみなしてやめる（px） */
const MOVE_TOLERANCE = 10;

export interface ItemMenuState<T> {
  item: T;
  /** メニューを出す位置（画面の座標） */
  top: number;
  left: number;
}

/**
 * 一覧の1件に、メニューを開く操作を付ける。マウスは右クリック、iPad（指・ペン）は長押し。
 * iPad の Safari は長押しで contextmenu を出さないので、Pointer Events で長押しを見る。
 * 長押しでメニューを開いたときは、指を離したときのクリック（詳細へ移る）を止める。
 */
export function useItemMenu<T>() {
  const [menu, setMenu] = useState<ItemMenuState<T> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const suppressClick = useRef(false);

  const cancelPress = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  }, []);

  useEffect(() => cancelPress, [cancelPress]);

  const close = useCallback(() => setMenu(null), []);

  /** 1件に付けるイベント */
  const bind = useCallback(
    (item: T) => ({
      onContextMenu: (event: MouseEvent) => {
        event.preventDefault();
        cancelPress();
        setMenu({ item, top: event.clientY, left: event.clientX });
      },
      onPointerDown: (event: PointerEvent) => {
        if (event.pointerType === "mouse") return;
        suppressClick.current = false;
        const { clientX, clientY } = event;
        start.current = { x: clientX, y: clientY };
        timer.current = setTimeout(() => {
          timer.current = null;
          suppressClick.current = true;
          setMenu({ item, top: clientY, left: clientX });
        }, LONG_PRESS_MS);
      },
      onPointerMove: (event: PointerEvent) => {
        const from = start.current;
        if (!from) return;
        if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > MOVE_TOLERANCE) cancelPress();
      },
      onPointerUp: cancelPress,
      onPointerCancel: cancelPress,
      onClickCapture: (event: MouseEvent) => {
        if (!suppressClick.current) return;
        suppressClick.current = false;
        event.preventDefault();
        event.stopPropagation();
      },
    }),
    [cancelPress]
  );

  return { menu, bind, close };
}

/** 長押しで、iPad の Safari のリンクのプレビューや文字の選択が出ないようにする */
export const NO_TOUCH_CALLOUT_SX = {
  WebkitTouchCallout: "none",
  WebkitUserSelect: "none",
  userSelect: "none",
} as const;
