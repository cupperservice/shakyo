import type { NextConfig } from "next";

// 開発サーバーは、localhost 以外から開いた画面に開発用のファイルを配らない。
// iPad など別の端末から開くときは、Mac の IP をカンマ区切りで渡す（例: 192.168.3.20）
const allowedDevOrigins = (process.env.ALLOWED_DEV_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

// API の中継を含むすべての応答に付けるヘッダー。Content-Security-Policy は nonce を要求ごとに作るので src/proxy.ts で付ける
const securityHeaders = [
  // 宣言した Content-Type 以外として読ませない
  { key: "X-Content-Type-Options", value: "nosniff" },
  // ほかのサイトの中に埋め込ませない（クリックジャッキング）。CSP の frame-ancestors を知らない古いブラウザのため
  { key: "X-Frame-Options", value: "DENY" },
  // ほかのサイト（画像を読む S3 を含む）へは Referer を送らない。URL のパスに手書きの ID が入っているため
  { key: "Referrer-Policy", value: "same-origin" },
  // 使わない機能は、埋め込まれたものを含めて使わせない
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins,
  // Next.js を使っていることを知らせない
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
