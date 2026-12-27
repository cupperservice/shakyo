"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authApi } from "./api";

/** ログインしていなければログイン画面へ移す。ログインしていれば true を返す */
export function useRequireAuth(): boolean {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    void authApi.hasSession().then((loggedIn) => {
      if (!active) return;
      if (loggedIn) setReady(true);
      else router.replace("/login");
    });
    return () => {
      active = false;
    };
  }, [router]);

  return ready;
}
