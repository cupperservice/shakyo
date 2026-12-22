import type { NextConfig } from "next";

// 開発サーバーは、localhost 以外から開いた画面に開発用のファイルを配らない。
// iPad など別の端末から開くときは、Mac の IP をカンマ区切りで渡す（例: 192.168.3.20）
const allowedDevOrigins = (process.env.ALLOWED_DEV_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins,
};

export default nextConfig;
