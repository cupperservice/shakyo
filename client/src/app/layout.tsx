import type { Metadata } from "next";
import { connection } from "next/server";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v15-appRouter";
import { ColorModeProvider } from "@/context/ColorModeContext";

export const metadata: Metadata = {
  title: "shakyo",
  description: "英文を手書きで書き写して残すアプリ",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // 画面は要求ごとに描く。Next.js は要求の CSP の nonce を自分のスクリプトに付けるが、
  // ビルドのときに作っておいた画面には付けられず、スクリプトが CSP で止まるため（src/proxy.ts）
  await connection();
  return (
    <html lang="ja">
      <body>
        <AppRouterCacheProvider>
          <ColorModeProvider>{children}</ColorModeProvider>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
