import { NextRequest, NextResponse } from "next/server";

declare global {
  // eslint-disable-next-line no-var
  var __ADAD_STORE__: Map<string, { text: string; ts: number }> | undefined;
}
const STORE = globalThis.__ADAD_STORE__ ?? (globalThis.__ADAD_STORE__ = new Map());
const TTL_MS = 1000 * 60 * 10; // 10分

function gc() {
  const now = Date.now();
  for (const [k, v] of STORE.entries()) {
    if (now - v.ts > TTL_MS) STORE.delete(k);
  }
}
function token() {
  return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
}

function withCors(res: NextResponse) {
  // Chrome拡張からのPOSTを通すための最低限
  res.headers.set("Access-Control-Allow-Origin", "*");
  res.headers.set("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.headers.set("Access-Control-Allow-Headers", "Content-Type");
  return res;
}

export async function OPTIONS() {
  return withCors(new NextResponse(null, { status: 204 }));
}

export async function POST(req: NextRequest) {
  gc();
  const body = await req.json().catch(() => ({}));
  const text = typeof body?.text === "string" ? body.text : "";
  if (!text.trim()) {
    return withCors(NextResponse.json({ error: "empty" }, { status: 400 }));
  }
  const t = token();
  STORE.set(t, { text, ts: Date.now() });
  return withCors(NextResponse.json({ token: t }));
}

export async function GET(req: NextRequest) {
  gc();
  const t = new URL(req.url).searchParams.get("token") || "";
  const v = STORE.get(t);
  if (!v) return withCors(NextResponse.json({ error: "not_found" }, { status: 404 }));
  return withCors(NextResponse.json({ text: v.text }));
}
