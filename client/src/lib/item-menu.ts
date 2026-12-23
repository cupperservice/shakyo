"use client";
import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";

/** 長押しとみなすまでの時間（ミリ秒） */
const LONG_PRESS_MS = 500;
/** 長押しの途中でこれより動いたら、スクロールとみなしてやめる（px）。長押しのあと、これより動いたら引きずり始める */
const MOVE_TOLERANCE = 10;
/** マウスでこれより動かしたら、引きずり始める（px） */
const MOUSE_DRAG_THRESHOLD = 6;

/** 置ける場所に付ける属性。値が onDrop の target になる */
export const DROP_TARGET_ATTR = "data-drop-target";

export interface ItemMenuState<T> {
  item: T;
  /** メニューを出す位置（画面の座標） */
  top: number;
  left: number;
}

export interface ItemDragState<T> {
  item: T;
  /** 指・ポインターの位置（画面の座標） */
  x: number;
  y: number;
  /** 指・ポインターの下にある置ける場所（DROP_TARGET_ATTR の値） */
  over: string | null;
  /** lifted は長押しで持ち上げたところ（まだ動かしていない）、dragging は引きずっているところ */
  phase: "lifted" | "dragging";
}

export interface ItemDragOptions<T> {
  /** 置ける場所の上で離したとき */
  onDrop: (item: T, target: string) => void;
}

interface Gesture<T> {
  item: T;
  pointerId: number;
  mouse: boolean;
  x: number;
  y: number;
  phase: "pending" | "lifted" | "dragging";
  timer: ReturnType<typeof setTimeout> | null;
  detach: () => void;
}

function dropTargetAt(x: number, y: number): string | null {
  const element = document.elementFromPoint(x, y)?.closest(`[${DROP_TARGET_ATTR}]`);
  return element?.getAttribute(DROP_TARGET_ATTR) ?? null;
}

/**
 * 一覧の1件に、メニューを開く操作と（drag を渡せば）引きずって移す操作を付ける。
 *
 * - マウス：右クリックでメニュー。左ボタンを押したまま動かすと引きずる
 * - iPad（指・ペン）：長押しで持ち上げ、そのまま離せばメニュー、動かせば引きずる（drag がなければ長押しでメニュー）
 *
 * iPad の Safari は長押しで contextmenu を出さないので、Pointer Events で長押しを見る。
 * メニューを開いたり引きずったりしたあとは、離したときのクリック（詳細へ移る）を止める。
 */
export function useItemMenu<T>(drag?: ItemDragOptions<T>) {
  const [menu, setMenu] = useState<ItemMenuState<T> | null>(null);
  const [dragState, setDragState] = useState<ItemDragState<T> | null>(null);
  const gesture = useRef<Gesture<T> | null>(null);
  const suppressClick = useRef(false);
  // onDrop が描くたびに変わっても bind を作り直さない（一覧を描き直さない）よう、ref に置く
  const dragRef = useRef(drag);
  useEffect(() => {
    dragRef.current = drag;
  });
  const draggable = drag !== undefined;

  const endGesture = useCallback(() => {
    const g = gesture.current;
    if (!g) return;
    if (g.timer) clearTimeout(g.timer);
    g.detach();
    gesture.current = null;
    setDragState(null);
  }, []);

  useEffect(() => endGesture, [endGesture]);

  // 持ち上げたあとは、指を動かしてもページがスクロールしないようにする
  // （iOS の Safari は、touchmove を preventDefault すればスクロールを止められる）
  useEffect(() => {
    if (!draggable) return;
    const onTouchMove = (event: TouchEvent) => {
      const phase = gesture.current?.phase;
      if (phase === "lifted" || phase === "dragging") event.preventDefault();
    };
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => document.removeEventListener("touchmove", onTouchMove);
  }, [draggable]);

  const close = useCallback(() => setMenu(null), []);

  const startDragging = useCallback((g: Gesture<T>, x: number, y: number) => {
    g.phase = "dragging";
    suppressClick.current = true;
    setDragState({ item: g.item, x, y, over: dropTargetAt(x, y), phase: "dragging" });
  }, []);

  /** 1件に付けるイベント */
  const bind = useCallback(
    (item: T) => ({
      onContextMenu: (event: MouseEvent) => {
        event.preventDefault();
        endGesture();
        setMenu({ item, top: event.clientY, left: event.clientX });
      },
      onPointerDown: (event: PointerEvent) => {
        const mouse = event.pointerType === "mouse";
        if (mouse && (event.button !== 0 || !draggable)) return;
        endGesture();
        suppressClick.current = false;

        const onMove = (e: globalThis.PointerEvent) => {
          const g = gesture.current;
          if (!g || e.pointerId !== g.pointerId) return;
          const distance = Math.hypot(e.clientX - g.x, e.clientY - g.y);
          if (g.phase === "pending") {
            if (g.mouse) {
              if (distance > MOUSE_DRAG_THRESHOLD) startDragging(g, e.clientX, e.clientY);
            } else if (distance > MOVE_TOLERANCE) {
              // 長押しになる前に動いたら、スクロールとみなす
              endGesture();
            }
          } else if (g.phase === "lifted") {
            if (distance > MOVE_TOLERANCE) startDragging(g, e.clientX, e.clientY);
          } else {
            const over = dropTargetAt(e.clientX, e.clientY);
            setDragState({ item: g.item, x: e.clientX, y: e.clientY, over, phase: "dragging" });
          }
        };
        const onUp = (e: globalThis.PointerEvent) => {
          const g = gesture.current;
          if (!g || e.pointerId !== g.pointerId) return;
          if (g.phase === "lifted") {
            // 持ち上げたまま動かさずに離したら、メニューを開く
            suppressClick.current = true;
            setMenu({ item: g.item, top: g.y, left: g.x });
          } else if (g.phase === "dragging") {
            const target = dropTargetAt(e.clientX, e.clientY);
            if (target !== null) dragRef.current?.onDrop(g.item, target);
          }
          endGesture();
        };
        const onCancel = (e: globalThis.PointerEvent) => {
          if (gesture.current && e.pointerId === gesture.current.pointerId) endGesture();
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onCancel);

        const g: Gesture<T> = {
          item,
          pointerId: event.pointerId,
          mouse,
          x: event.clientX,
          y: event.clientY,
          phase: "pending",
          timer: null,
          detach: () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onCancel);
          },
        };
        if (!mouse) {
          g.timer = setTimeout(() => {
            g.timer = null;
            if (gesture.current !== g) return;
            if (draggable) {
              g.phase = "lifted";
              setDragState({ item, x: g.x, y: g.y, over: null, phase: "lifted" });
            } else {
              suppressClick.current = true;
              setMenu({ item, top: g.y, left: g.x });
              endGesture();
            }
          }, LONG_PRESS_MS);
        }
        gesture.current = g;
      },
      onClickCapture: (event: MouseEvent) => {
        if (!suppressClick.current) return;
        suppressClick.current = false;
        event.preventDefault();
        event.stopPropagation();
      },
    }),
    [draggable, endGesture, startDragging]
  );

  return { menu, bind, close, drag: dragState };
}

/** 長押しで、iPad の Safari のリンクのプレビューや文字の選択が出ないようにする */
export const NO_TOUCH_CALLOUT_SX = {
  WebkitTouchCallout: "none",
  WebkitUserSelect: "none",
  userSelect: "none",
} as const;
