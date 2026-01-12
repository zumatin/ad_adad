"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { RadialProgress } from "@/components/ui/radial-progress";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

type Review = { text: string; stars: number | null };
type Result = {
  score: number;
  verdict: string;
  metrics: Record<string, any>;
  stars_breakdown: Record<string, number>;
  samples: { high: Review[]; low: Review[] };
};

function verdictVariant(v: string): "default" | "secondary" | "destructive" {
  if (v === "比較的安定") return "default";
  if (v === "やや注意") return "secondary";
  return "destructive";
}

/* ==============================
   B) 積層バー
============================== */
function StarBarRow({ label, value, total }: { label: string; value: number; total: number }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <div className="grid grid-cols-[70px_1fr_60px] items-center gap-3">
      <div className="text-sm text-muted-foreground">{label}</div>
      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <div className="h-2 bg-foreground/80" style={{ width: `${pct}%` }} />
      </div>
      <div className="text-sm text-muted-foreground text-right">{value}件</div>
    </div>
  );
}

function RatingStackBar({ total, b }: { total: number; b: Record<string, number> }) {
  const safeTotal = Math.max(0, total);
  const segs = [
    { key: "5", label: "5★", className: "bg-emerald-500" },
    { key: "4", label: "4★", className: "bg-emerald-300" },
    { key: "3", label: "3★", className: "bg-slate-300" },
    { key: "2", label: "2★", className: "bg-amber-300" },
    { key: "1", label: "1★", className: "bg-red-400" },
    { key: "unknown", label: "不明", className: "bg-slate-400" },
  ] as const;

  return (
    <div className="space-y-2">
      <div className="h-3 w-full overflow-hidden rounded-full bg-muted flex">
        {segs.map((s) => {
          const v = b[s.key] ?? 0;
          const w = safeTotal ? (v / safeTotal) * 100 : 0;
          if (w <= 0) return null;
          return <div key={s.key} className={s.className} style={{ width: `${w}%` }} />;
        })}
      </div>

      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {segs.map((s) => {
          const v = b[s.key] ?? 0;
          if (v <= 0) return null;
          return (
            <div key={s.key} className="inline-flex items-center gap-1">
              <span className={`inline-block h-2 w-2 rounded-full ${s.className}`} />
              <span>
                {s.label}: {v}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ==============================
   C) 口コミカード（短縮＋全文）
============================== */
function toneFromStars(stars: number | null): "high" | "mid" | "low" {
  if (stars === 5 || stars === 4) return "high";
  if (stars === 1 || stars === 2) return "low";
  return "mid";
}

function SampleCard({
  r,
  defaultCollapsed = true,
  maxChars = 160,
}: {
  r: Review;
  defaultCollapsed?: boolean;
  maxChars?: number;
}) {
  const tone = toneFromStars(r.stars);

  const border =
    tone === "high" ? "border-emerald-200" : tone === "low" ? "border-red-200" : "border-slate-200";
  const badge =
    tone === "high"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : tone === "low"
      ? "bg-red-50 text-red-700 border-red-200"
      : "bg-slate-50 text-slate-700 border-slate-200";

  const text = r.text ?? "";
  const isLong = text.length > maxChars;

  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  const shown = useMemo(() => {
    if (!isLong) return text;
    if (!collapsed) return text;
    return text.slice(0, maxChars) + "…";
  }, [text, isLong, collapsed, maxChars]);

  return (
    <div className={`rounded-xl border ${border} p-4 space-y-2`}>
      <div className="flex items-center justify-between">
        <div className={`text-xs px-2 py-1 rounded-full border ${badge}`}>
          {r.stars ? `${r.stars}★` : "★不明"}
        </div>
        {isLong && (
          <button
            className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
            onClick={() => setCollapsed((v) => !v)}
            type="button"
          >
            {collapsed ? "全文" : "折りたたむ"}
          </button>
        )}
      </div>

      <div className="text-sm leading-6 whitespace-pre-wrap break-words">{shown}</div>
    </div>
  );
}

/* ==============================
   入力テキストを星別に抽出（サーバ改造不要）
============================== */
function parseStars(line: string): number | null {
  const m1 = line.match(/【\s*([1-5])\s*つ星\s*】/);
  if (m1) return Number(m1[1]);

  const m2 = line.match(/([1-5])\s*つ星/);
  if (m2 && line.indexOf("つ星") < 10) return Number(m2[1]);

  const stars = (line.match(/★/g) || []).length;
  if (stars >= 1 && stars <= 5 && line.indexOf("★") < 10) return stars;

  const m3 = line.match(/([1-5])\s*stars?/i);
  if (m3 && line.toLowerCase().indexOf("star") < 12) return Number(m3[1]);

  return null;
}

function normalize(s: string) {
  return s.trim().replace(/\s+/g, " ");
}

function splitReviews(raw: string): Review[] {
  raw = raw.trim();
  if (!raw) return [];

  let parts = raw
    .split(/\n\s*\n/)
    .map(normalize)
    .filter(Boolean);

  if (parts.length <= 2) {
    const lines = raw.split("\n").map(normalize).filter(Boolean);
    if (lines.length >= 3) parts = lines;
  }

  const seen = new Set<string>();
  const uniq: Review[] = [];
  for (const p of parts) {
    if (!seen.has(p)) {
      seen.add(p);
      uniq.push({ text: p, stars: parseStars(p) });
    }
  }
  return uniq;
}

function pickSamplesByStarFromText(raw: string) {
  const reviews = splitReviews(raw);
  const by: Record<"5" | "4" | "3" | "2" | "1", Review[]> = { "5": [], "4": [], "3": [], "2": [], "1": [] };

  for (const r of reviews) {
    if (r.stars == null) continue;
    const k = String(r.stars) as keyof typeof by;
    if (!by[k]) continue;

    const limit = (k === "5" || k === "1") ? 2 : 1; // 5/1は2件、4/3/2は1件
    if (by[k].length < limit) by[k].push(r);
  }
  return by;
}

export default function CheckPage() {
  const sp = useSearchParams();

  const [text, setText] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);

  // スマホ導線：URLメモ欄（自動取得しない）
  const [mapUrl, setMapUrl] = useState("");

  // クリップボード貼り付けの状態
  const [clipMsg, setClipMsg] = useState<string>("");

  const resultRef = useRef<HTMLDivElement | null>(null);

  const token = useMemo(() => sp.get("t") ?? "", [sp]);
  const autorun = useMemo(() => sp.get("autorun") === "1", [sp]);
  const legacyR = useMemo(() => sp.get("r") ?? "", [sp]);

  async function runCheck(input: string) {
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch("/api/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: input }),
      });

      const json = (await res.json()) as Result;
      setResult(json);

      setTimeout(() => {
        resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 50);
    } finally {
      setLoading(false);
    }
  }

  // token → /api/push から本文取得
  useEffect(() => {
    if (!token) return;

    (async () => {
      try {
        const res = await fetch(`/api/push?token=${encodeURIComponent(token)}`);
        if (!res.ok) return;
        const j = await res.json();
        const raw = typeof j?.text === "string" ? j.text : "";
        if (!raw) return;

        setText(raw);
        if (autorun) setTimeout(() => runCheck(raw), 50);
      } catch {
        // noop
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, autorun]);

  // 互換：r=（token優先）
  useEffect(() => {
    if (!legacyR || token) return;
    try {
      const decoded = decodeURIComponent(legacyR);
      setText(decoded);
      if (autorun) setTimeout(() => runCheck(decoded), 50);
    } catch {
      // noop
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legacyR, autorun, token]);

  const count = (result?.metrics?.["口コミ件数"] as number) ?? 0;
  const b = result?.stars_breakdown ?? ({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, unknown: 0 } as any);

  const samplesByStar = useMemo(() => pickSamplesByStarFromText(text), [text]);

  const knownStars = (b["1"] ?? 0) + (b["2"] ?? 0) + (b["3"] ?? 0) + (b["4"] ?? 0) + (b["5"] ?? 0);
  const unknownStars = b["unknown"] ?? 0;
  const knownRate = count ? Math.round((knownStars / count) * 100) : 0;
  const unknownRate = count ? Math.round((unknownStars / count) * 100) : 0;

  async function pasteFromClipboard() {
    setClipMsg("");
    try {
      if (!navigator?.clipboard?.readText) {
        setClipMsg("この端末では自動貼り付けに対応していません。手動で貼り付けてください。");
        return;
      }
      const t = await navigator.clipboard.readText();
      if (!t || !t.trim()) {
        setClipMsg("クリップボードが空でした。先に口コミをコピーしてください。");
        return;
      }
      setText(t);
      setClipMsg("貼り付けました。必要ならそのまま「チェックする」を押してください。");
    } catch {
      setClipMsg("貼り付けに失敗しました（権限が必要な場合があります）。手動で貼り付けてください。");
    }
  }

  return (
    <main className="mx-auto max-w-3xl p-6 space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">口コミ健全度チェック</h1>
        <p className="text-muted-foreground">
          ※ 口コミテキストの傾向を示す参考情報です。事実認定や店舗評価は行いません。
        </p>
      </header>

      {/* ✅ スマホ導線（/checkに設置。詳細は/howtoへ） */}
      <Card>
        <CardHeader className="space-y-1">
          <CardTitle className="flex items-center justify-between">
            <span>スマホから使う（おすすめ）</span>
            <Link href="/howto" className="text-sm underline text-muted-foreground hover:text-foreground">
              使い方を見る
            </Link>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="text-muted-foreground leading-6">
            Googleマップの口コミは <b>自動収集しません</b>。口コミ文をコピーして貼り付けてください（安全な運用のため）。
          </div>

          <div className="space-y-2">
            <div className="text-xs text-muted-foreground">GoogleマップURL（メモ用・自動取得はしません）</div>
            <input
              value={mapUrl}
              onChange={(e) => setMapUrl(e.target.value)}
              placeholder="例）https://maps.app.goo.gl/..."
              className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={pasteFromClipboard}>
              クリップボードから貼り付け
            </Button>
            <Link href="/howto">
              <Button type="button" variant="outline">
                コピー方法（iPhone/Android）
              </Button>
            </Link>
          </div>

          {clipMsg && <div className="text-xs text-muted-foreground">{clipMsg}</div>}
        </CardContent>
      </Card>

      <div ref={resultRef} />

      {/* 結論 */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>結論</CardTitle>
          {result?.verdict && <Badge variant={verdictVariant(result.verdict)}>{result.verdict}</Badge>}
        </CardHeader>

        <CardContent className="space-y-5">
          {result ? (
            <>
              <RadialProgress value={result.score} label="健全度スコア" subLabel={`取得：${count}件（表示中口コミ）`} />

              {/* D) 取得範囲の注記 */}
              <div className="rounded-xl border bg-muted/30 p-3 text-xs text-muted-foreground leading-5">
                <div className="font-medium text-foreground/80">取得範囲について</div>
                <div>
                  この結果は <b>拡張機能がスクロールで取得できた「表示中の口コミ」</b>を対象にしています（総口コミ数の全件取得は保証できません）。
                </div>
                <div className="mt-1">
                  星情報あり：{knownStars}件（{knownRate}%） / 星不明：{unknownStars}件（{unknownRate}%）
                </div>
              </div>

              <Separator />

              {/* B) 星内訳：積層バー */}
              <div className="space-y-3">
                <div className="text-sm font-medium">星の内訳（直感表示）</div>
                <RatingStackBar total={count} b={b} />

                {/* 既存の詳細行（好みで消してOK） */}
                <div className="pt-2 space-y-2">
                  <StarBarRow label="5★" value={b["5"] ?? 0} total={count} />
                  <StarBarRow label="4★" value={b["4"] ?? 0} total={count} />
                  <StarBarRow label="3★" value={b["3"] ?? 0} total={count} />
                  <StarBarRow label="2★" value={b["2"] ?? 0} total={count} />
                  <StarBarRow label="1★" value={b["1"] ?? 0} total={count} />
                  {(b["unknown"] ?? 0) > 0 && <StarBarRow label="不明" value={b["unknown"] ?? 0} total={count} />}
                </div>
              </div>

              <Separator />

              {/* A) 代表口コミ：最初は 5★ と 1★ だけ */}
              <div className="space-y-4">
                <div className="text-sm font-medium">代表口コミ（抜粋）</div>

                <div className="space-y-3">
                  <div className="text-xs text-muted-foreground">5★（最大2件）</div>
                  {samplesByStar["5"]?.length ? (
                    <div className="space-y-3">
                      {samplesByStar["5"].slice(0, 2).map((r, i) => (
                        <SampleCard key={`5-${i}`} r={r} defaultCollapsed={true} maxChars={160} />
                      ))}
                    </div>
                  ) : (
                    <div className="text-sm text-muted-foreground">5★の口コミが見つかりませんでした（または星が取得できませんでした）。</div>
                  )}
                </div>

                <div className="space-y-3">
                  <div className="text-xs text-muted-foreground">1★（最大2件）</div>
                  {samplesByStar["1"]?.length ? (
                    <div className="space-y-3">
                      {samplesByStar["1"].slice(0, 2).map((r, i) => (
                        <SampleCard key={`1-${i}`} r={r} defaultCollapsed={true} maxChars={160} />
                      ))}
                    </div>
                  ) : (
                    <div className="text-sm text-muted-foreground">1★の口コミが見つかりませんでした（または星が取得できませんでした）。</div>
                  )}
                </div>

                {/* A) 4/3/2は折りたたみ（各1件） */}
                <Accordion type="single" collapsible className="w-full">
                  <AccordionItem value="more-stars">
                    <AccordionTrigger>4★ / 3★ / 2★ も確認する（各1件）</AccordionTrigger>
                    <AccordionContent className="pt-3">
                      <div className="space-y-5">
                        {(["4", "3", "2"] as const).map((k) => {
                          const arr = samplesByStar[k] ?? [];
                          return (
                            <div key={k} className="space-y-2">
                              <div className="text-xs text-muted-foreground">{k}★（最大1件）</div>
                              {arr.length ? (
                                <SampleCard r={arr[0]} defaultCollapsed={true} maxChars={160} />
                              ) : (
                                <div className="text-sm text-muted-foreground">
                                  {k}★の口コミが見つかりませんでした（または星が取得できませんでした）。
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>

                <div className="text-xs text-muted-foreground">
                  ※上記はテキストからの抜粋です。事実認定ではありません。
                </div>
              </div>
            </>
          ) : (
            <div className="text-sm text-muted-foreground">口コミを取り込むと、ここにスコアと内訳・抜粋が表示されます。</div>
          )}
        </CardContent>
      </Card>

      {/* 広告枠 */}
      <Card className="border-dashed">
        <CardHeader>
          <CardTitle className="text-sm text-muted-foreground">近隣の選択肢も見てみる</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">（ここに広告・比較リンクを自然に配置）</CardContent>
      </Card>

      {/* 折りたたみ：入力・デバッグ */}
      <Accordion type="multiple" className="space-y-2">
        <AccordionItem value="input">
          <AccordionTrigger>口コミテキストを確認する（{result ? `${count}件` : "未解析"}）</AccordionTrigger>
          <AccordionContent>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">口コミを入力</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Textarea
                  placeholder="Chrome拡張から自動入力できます（おすすめ）"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  className="min-h-[220px]"
                />
                <div className="flex gap-3">
                  <Button onClick={() => runCheck(text)} disabled={loading || !text.trim()}>
                    {loading ? "解析中…" : "チェックする"}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setText("");
                      setResult(null);
                      setClipMsg("");
                    }}
                  >
                    クリア
                  </Button>
                </div>
              </CardContent>
            </Card>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="debug">
          <AccordionTrigger>解析の詳細（開発者向け）</AccordionTrigger>
          <AccordionContent>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">指標（デバッグ）</CardTitle>
              </CardHeader>
              <CardContent>
                <pre className="text-xs whitespace-pre-wrap break-words text-muted-foreground">
                  {JSON.stringify(result?.metrics ?? {}, null, 2)}
                </pre>
              </CardContent>
            </Card>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </main>
  );
}
