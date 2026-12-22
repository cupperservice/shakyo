import { NextResponse } from "next/server";

export async function GET() {
  const backendUrl = process.env.BACKEND_BASE_URL ?? "http://localhost:8080";
  try {
    const res = await fetch(`${backendUrl}/health`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      return NextResponse.json(
        { status: "error", reason: "backend unhealthy" },
        { status: 503 }
      );
    }
    return NextResponse.json({ status: "ok" });
  } catch {
    return NextResponse.json(
      { status: "error", reason: "backend unreachable" },
      { status: 503 }
    );
  }
}
