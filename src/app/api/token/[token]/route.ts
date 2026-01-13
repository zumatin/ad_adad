import { NextRequest, NextResponse } from "next/server";

declare global {
  // eslint-disable-next-line no-var
  var __ADAD_STORE__: Map<string, { text: string; ts: number }> | undefined;
}

const STORE =
  globalThis.__ADAD_STORE__ ??
  (globalThis.__ADAD_STORE__ = new Map<string, { text: string; ts: number }>());

const TTL_MS = 1000 * 60 * 10; // 10分

function gc() {
  const now = Date.now();
  for (const [k, v] of STORE.entries()) {
    if (now - v.ts > TTL_MS) STORE.delete(k);
  }
}

function withCors(res: NextResponse) {
  res.headers.set("Access-Control-Allow-Origin", "*");
  res.headers.set("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.headers.set("Access-Control-Allow-Headers", "Content-Type");
  return res;
}

export async function OPTIONS() {
  return withCors(new NextResponse(null, { status: 204 }));
}

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ token: string }> }
) {
  gc();

  const { token } = await ctx.params;
  const key = (token || "").trim();
  const v = STORE.get(key);

  if (!v) {
    return withCors(
      NextResponse.json({ error: "not_found" }, { status: 404 })
    );
  }

  return withCors(NextResponse.json({ text: v.text }));
}