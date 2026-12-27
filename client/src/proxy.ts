import { type NextRequest, NextResponse } from "next/server";

// 画面（HTML）に Content-Security-Policy を付ける。トークンはブラウザに置いていない（セッション ID は HttpOnly の Cookie）が、
// XSS の穴があれば、利用者になりすまして API を呼べてしまう。そこでスクリプトは要求ごとの nonce を持つものだけにする。
// Next.js は要求の CSP から nonce を読み、自分のスクリプトに付ける（そのため画面は動的に描く。app/layout.tsx）
//
// ほかのヘッダー（nosniff など）は API の応答にも付けたいので next.config.ts で付ける

// 取得元（スキーム・ホスト・ポート）の形だけを通す。CSP に ; や ' を混ぜられないようにする
const ORIGIN_PATTERN = /^https?:\/\/[A-Za-z0-9.-]+(:\d+)?$/;

/**
 * 手書きの画像を読む取得元。画像は kappaas-blob が出す S3 の署名付き URL で、環境ごとにホストが違うので、
 * 環境変数 IMAGE_ORIGINS（空白かカンマ区切り）で渡す。ビルドではなく起動した環境の値を、要求ごとに読む
 */
function imageOrigins(): string[] {
  return (process.env.IMAGE_ORIGINS ?? "").split(/[\s,]+/).filter((origin) => ORIGIN_PATTERN.test(origin));
}

function buildContentSecurityPolicy(nonce: string): string {
  // 開発サーバーは、React がエラーの表示に eval を使う（本番のビルドは使わない）
  const isDev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    // MUI（emotion）が style 属性と、動きながら足す <style> を使うので、スタイルはインラインを許す。
    // nonce を並べると 'unsafe-inline' が無視されるので、ここには nonce を入れない
    "style-src 'self' 'unsafe-inline'",
    // data: は和紙の模様（CSS の SVG）
    ["img-src 'self' data:", ...imageOrigins()].join(" "),
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildContentSecurityPolicy(nonce);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      // 画面だけに付ける。API の中継・静的ファイル・ヘルスチェックは HTML を返さないので除く
      source: "/((?!api/|_next/static|_next/image|favicon.ico|health$|readyz$).*)",
      // next/link の先読みは、画面を描かないので除く
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
