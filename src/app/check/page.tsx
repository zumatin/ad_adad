"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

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

/** 既存の判定ラベル → Badgeの見た目 */
function verdictVariant(v: string): "default" | "secondary" | "destructive" {
  if (v === "比較的安定") return "default";
  if (v === "やや注意") return "secondary";
  return "destructive";
}

/** 星内訳の横棒 */
function StarBar({ label, value, total }: { label: string; value: number; total: number }) {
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

/** 代表口コミカード（高評価=緑 / 低評価=赤 / 中間=灰） */
function SampleCard({ r }: { r: Review }) {
  const tone: "high" | "mid" | "low" =
    r.stars === 5 || r.stars === 4 ? "high" : r.stars === 1 || r.stars === 2 ? "low" : "mid";

  const border =
    tone === "high" ? "border-emerald-200" : tone === "low" ? "border-red-200" : "border-slate-200";
  const badge =
    tone === "high"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : tone === "low"
      ? "bg-red-50 text-red-700 border-red-200"
      : "bg-slate-50 text-slate-700 border-slate-200";

  return (
    <div className={`rounded-xl border ${border} p-4 space-y-2`}>
      <div className="flex items-center justify-between">
        <div className={`text-xs px-2 py-1 rounded-full border ${badge}`}>
          {r.stars ? `${r.stars}★` : "★不明"}
        </div>
      </div>
      <div className="text-sm leading-6 whitespace-pre-wrap break-words">{r.text}</div>
    </div>
  );
}

/* ====== ここから：サーバ(route.ts)と同等の星パース＆分割 ====== */

// 例: 【5つ星】(2か月前) 〜 のような先頭から星を拾う（route.ts準拠）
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

// route.ts と同じく「空行区切り → 少なければ行区切り」に対応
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

/** 星ごとに最大2件ずつ抽出（5→4→3→2→1） */
function pickSamplesByStarFromText(raw: string, perStar = 2) {
  const reviews = splitReviews(raw);
  const map: Record<"5" | "4" | "3" | "2" | "1", Review[]> = { "5": [], "4": [], "3": [], "2": [], "1": [] };

  for (const r of reviews) {
    if (r.stars == null) continue;
    const k = String(r.stars) as keyof typeof map;
    if (k in map && map[k].length < perStar) map[k].push(r);
  }
  return map;
}

/* ====== ここまで：星パース＆分割 ====== */

export default function CheckPage() {
  const sp = useSearchParams();

  const [text, setText] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);

  const resultRef = useRef<HTMLDivElement | null>(null);

  // token方式（/api/pushで保存→/check?t=...で引く）
  const token = useMemo(() => sp.get("t") ?? "", [sp]);
  const autorun = useMemo(() => sp.get("autorun") === "1", [sp]);

  // （互換）旧r方式も残す（短文のみ想定）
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

  // token → /api/push から本文を取得して自動解析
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

  // 互換：r= があるとき（token優先）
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

  // ✅ UI用：入力テキストから星別サンプルを作る（API改造不要で即動く）
  const samplesByStar = useMemo(() => pickSamplesByStarFromText(text, 2), [text]);

  return (
    <main className="mx-auto max-w-3xl p-6 space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">口コミ健全度チェック</h1>
        <p className="text-muted-foreground">
          ※ 口コミテキストの傾向を示す参考情報です。事実認定や店舗評価は行いません。
        </p>
      </header>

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

              <Separator />

              {/* 星内訳 */}
              <div className="space-y-3">
                <div className="text-sm font-medium">星の内訳（直感表示）</div>
                <div className="space-y-2">
                  <StarBar label="5★" value={b["5"] ?? 0} total={count} />
                  <StarBar label="4★" value={b["4"] ?? 0} total={count} />
                  <StarBar label="3★" value={b["3"] ?? 0} total={count} />
                  <StarBar label="2★" value={b["2"] ?? 0} total={count} />
                  <StarBar label="1★" value={b["1"] ?? 0} total={count} />
                  {(b["unknown"] ?? 0) > 0 && <StarBar label="不明" value={b["unknown"] ?? 0} total={count} />}
                </div>
              </div>

              <Separator />

              {/* ✅ 代表口コミ：星別（5→4→3→2→1）、各2件を“2行”表示 */}
              <div className="space-y-4">
                <div className="text-sm font-medium">代表口コミ（星別・最大2件ずつ）</div>

                {(["5", "4", "3", "2", "1"] as const).map((k) => {
                  const arr = samplesByStar[k] ?? [];
                  const title =
                    k === "5" ? "5★（高評価）" : k === "1" ? "1★（低評価）" : `${k}★`;

                  return (
                    <div key={k} className="space-y-2">
                      <div className="text-xs text-muted-foreground">{title}</div>

                      {arr.length ? (
                        // 「2行で表示」＝縦に2枚
                        <div className="space-y-3">
                          {arr.slice(0, 2).map((r, i) => (
                            <SampleCard key={`${k}-${i}`} r={r} />
                          ))}
                        </div>
                      ) : (
                        <div className="text-sm text-muted-foreground">
                          該当する口コミがありません（または星が取得できませんでした）。
                        </div>
                      )}

                      <Separator />
                    </div>
                  );
                })}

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
