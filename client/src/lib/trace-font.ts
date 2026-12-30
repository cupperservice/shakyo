"use client";
import "@fontsource/andika/latin-400.css";
import { useEffect, useState } from "react";
import { TRACE_FONT } from "./handwriting";

/** なぞる字のフォントを、要るときに読み込む。canvas に描けるようになったら true */
export function useTraceFont(needed: boolean): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!needed || ready) return;
    let active = true;
    // 読めなかったときは、端末にある字体で敷く
    void document.fonts
      .load(`100px "${TRACE_FONT}"`)
      .catch(() => [])
      .then(() => active && setReady(true));
    return () => {
      active = false;
    };
  }, [needed, ready]);

  return needed && ready;
}
