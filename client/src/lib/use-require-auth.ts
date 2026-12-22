"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { tokenManager } from "./api";

/** ログインしていなければログイン画面へ移す。ログインしていれば true を返す */
export function useRequireAuth(): boolean {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (tokenManager.getAccessToken()) {
      setReady(true);
    } else {
      router.replace("/login");
    }
  }, [router]);

  return ready;
}
