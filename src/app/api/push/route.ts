// src/app/api/push/route.ts
import { NextResponse } from "next/server";

type Review = { text: string; stars: number | null; dateISO?: string; dateText?: string };
type PushPayload = {
  text?: string;
  reviews?: Review[];
  meta?: Record<string, any>;
};

type StoreValue = {
  text: string;
  reviews: Review[];
  meta: Record<string, any>;
  createdAt: number;
};

declare global {
  // eslint-disable-next-line no-var
  var __PUSH_STORE__:
    | Map<string, StoreValue>
    | undefined;
}

function store(): Map<string, StoreValue> {
  if (!globalThis.__PUSH_STORE__) globalThis.__PUSH_STORE__ = new Map();
  return globalThis.__PUSH_STORE__;
}

function token() {
  // 充分：dev用途の短いtoken
  return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
}

function normalizeReviews(reviews: any): Review[] {
  if (!Array.isArray(reviews)) return [];
  const out: Review[] = [];
  for (const r of reviews) {
    const text = typeof r?.text === "string" ? r.text : "";
    const stars = typeof r?.stars === "number" ? r.stars : null;
    const dateISO = typeof r?.dateISO === "string" ? r.dateISO : "";
    const dateText = typeof r?.dateText === "string" ? r.dateText : "";
    if (!text.trim()) continue;
    out.push({ text: text.trim(), stars, dateISO, dateText });
  }
  return out.slice(0, 400); // 念のため上限
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as PushPayload;

  const text = typeof body.text === "string" ? body.text : "";
  const reviews = normalizeReviews(body.reviews);

  const meta = (body.meta && typeof body.meta === "object") ? body.meta : {};
  const t = token();

  store().set(t, {
    text,
    reviews,
    meta,
    createdAt: Date.now(),
  });

  // 簡易GC（古いのを捨てる）
  const TTL = 1000 * 60 * 60; // 1h
  for (const [k, v] of store().entries()) {
    if (Date.now() - v.createdAt > TTL) store().delete(k);
  }

  return NextResponse.json({ token: t });
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const t = searchParams.get("token") || searchParams.get("t") || "";
  if (!t) return NextResponse.json({ error: "token required" }, { status: 400 });

  const v = store().get(t);
  if (!v) return NextResponse.json({ error: "not found (expired?)" }, { status: 404 });

  return NextResponse.json({
    text: v.text,
    reviews: v.reviews,
    meta: v.meta,
  });
}
