"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { RadialProgress } from "@/components/ui/radial-progress";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

// ✅ Dialog
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const DebugAccordion = dynamic(() => import("@/components/DebugAccordion"), { ssr: false });
const TimeBurstChart = dynamic(() => import("@/components/TimeBurstChart"), { ssr: false });

type Review = { text: string; stars: number | null; dateISO?: string; dateText?: string };

type TimeSignals = {
  enabled: boolean;
  totalWithDate: number;
  window7: number;
  window30: number;
  ratio7: number;
  ratio30: number;
  spikeScore: number;
  shortConcentrationScore: number;
  topBurstDay?: { date: string; count: number; shortCount: number };
  daily: { date: string; count: number; shortCount: number; lowStarCount: number; stars: any }[];
};

type Result = {
  score: number;
  verdict: string;
  metrics: Record<string, any>;
  stars_breakdown: Record<string, number>;
  samples: Record<string, Review[]>;
  campaign?: {
    score: number;
    level: "弱め" | "中" | "強め" | string;
    reasons: string[];
    details?: Record<string, any>;
    time?: TimeSignals;
  };
};

function verdictVariant(v: string): "default" | "secondary" | "destructive" {
  if (v === "比較的安定") return "default";
  if (v === "やや注意") return "secondary";
  return "destructive";
}

function campaignVariant(level: string): "default" | "secondary" | "destructive" {
  if (level === "弱め") return "default";
  if (level === "中") return "secondary";
  return "destructive";
}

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

function SampleCard({ r, tone }: { r: Review; tone: "high" | "mid" | "low" }) {
  const style =
    tone === "high"
      ? "border-emerald-200 bg-emerald-50/30"
      : tone === "mid"
      ? "border-slate-200 bg-slate-50/30"
      : "border-red-200 bg-red-50/30";

  const badge =
    tone === "high"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : tone === "mid"
      ? "bg-slate-50 text-slate-700 border-slate-200"
      : "bg-red-50 text-red-700 border-red-200";

  return (
    <div className={`rounded-xl border ${style} p-4 space-y-2`}>
      <div className="flex items-center justify-between">
        <div className={`text-xs px-2 py-1 rounded-full border ${badge}`}>{r.stars ? `${r.stars}★` : "★不明"}</div>
      </div>
      <div className="text-sm leading-6 whitespace-pre-wrap break-words">{r.text}</div>
    </div>
  );
}

function isProbablyGoogleMapsUrl(s: string) {
  const t = (s || "").trim();
  if (!t) return false;
  try {
    const u = new URL(t);
    return u.hostname.includes("google.") && (u.pathname.includes("/maps") || u.pathname.includes("/search") || u.pathname.includes("/place"));
  } catch {
    return false;
  }
}

function fmtJP(dateISO: string) {
  const m = dateISO.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dateISO;
  return `${Number(m[2])}/${Number(m[3])}`;
}

export default function ClientCheckPage() {
  const sp = useSearchParams();

  const [mode, setMode] = useState<"url" | "text">("text");
  const [placeUrl, setPlaceUrl] = useState("");
  const [text, setText] = useState("");

  // ✅ 拡張から復元した reviews を保持
  const [incomingReviews, setIncomingReviews] = useState<Review[]>([]);

  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [autoError, setAutoError] = useState("");

  const [showInput, setShowInput] = useState(true);
  const resultRef = useRef<HTMLDivElement | null>(null);

  const incomingText = useMemo(() => sp.get("r") ?? "", [sp]);
  const incomingToken = useMemo(() => sp.get("token") ?? sp.get("t") ?? "", [sp]);
  const autorun = useMemo(() => sp.get("autorun") === "1", [sp]);

  const cameFromExtension = !!incomingToken || (!!incomingText && autorun);

  // ✅ クリック→その日の口コミモーダル
  const [openDay, setOpenDay] = useState(false);
  const [selectedDay, setSelectedDay] = useState<string>("");
  const [starFilter, setStarFilter] = useState<"all" | "1" | "2" | "3" | "4" | "5" | "unknown">("all");

  async function runCheck(input: string, reviews?: Review[]) {
    setLoading(true);
    setResult(null);
    setAutoError("");
    try {
      const payload: any = { text: input };
      if (Array.isArray(reviews) && reviews.length > 0) payload.reviews = reviews;

      const res = await fetch("/api/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const msg = await res.text().catch(() => "");
        throw new Error(`/api/check failed: ${res.status} ${msg}`);
      }

      const json = (await res.json()) as Result;
      setResult(json);
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);

      if (cameFromExtension) setShowInput(false);
    } catch (e: unknown) {
      console.error(e);
      setAutoError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  // token で来た場合：/api/push から復元→autorunなら解析
  useEffect(() => {
    if (!incomingToken) return;
    setAutoError("");

    (async () => {
      try {
        let res = await fetch(`/api/push?token=${encodeURIComponent(incomingToken)}`);
        if (!res.ok) {
          const res2 = await fetch(`/api/push?t=${encodeURIComponent(incomingToken)}`);
          if (res2.ok) res = res2;
        }
        if (!res.ok) throw new Error(`/api/push restore failed: ${res.status}`);

        const json: any = await res.json();
        const txt = typeof json?.text === "string" ? json.text : "";
        const reviews = Array.isArray(json?.reviews) ? (json.reviews as Review[]) : [];

        if (!txt.trim() && reviews.length === 0) throw new Error("復元したテキスト/レビューが空です（/api/push保存失敗の可能性）");

        if (txt.trim()) setText(txt);
        setIncomingReviews(reviews);
        setMode("text");

        if (autorun) {
          setTimeout(() => runCheck(txt || reviews.map((r) => r.text).join("\n\n"), reviews), 50);
        }
      } catch (e: unknown) {
        console.error(e);
        setAutoError(e instanceof Error ? e.message : String(e));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingToken, autorun]);

  // 旧：?r=...（後方互換 / 時系列なし）
  useEffect(() => {
    if (!incomingText) return;
    const decoded = decodeURIComponent(incomingText);
    setText(decoded);
    setMode("text");
    setIncomingReviews([]);
    if (autorun) setTimeout(() => runCheck(decoded), 50);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingText, autorun]);

  const count = result?.metrics?.["口コミ件数"] ?? 0;
  const b = result?.stars_breakdown ?? { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, unknown: 0 };
  const samples = result?.samples ?? {};
  const pick = (k: string, n: number) => (samples[k] ?? []).slice(0, n);

  const s5 = pick("5", 2);
  const s4 = pick("4", 1);
  const s3 = pick("3", 1);
  const s2 = pick("2", 1);
  const s1 = pick("1", 2);

  const urlLooksOk = !placeUrl.trim() || isProbablyGoogleMapsUrl(placeUrl);

  const ts = result?.campaign?.time;
  const showTime = !!(cameFromExtension && ts?.enabled && Array.isArray(ts.daily) && ts.daily.length > 0);

  // ✅ 選択日の口コミ（拡張 reviews から絞り込み）
  const dayReviews = useMemo(() => {
    if (!selectedDay) return [];
    const base = incomingReviews.filter((r) => r.dateISO === selectedDay);
    if (starFilter === "all") return base;
    if (starFilter === "unknown") return base.filter((r) => r.stars == null);
    const s = Number(starFilter);
    return base.filter((r) => r.stars === s);
  }, [incomingReviews, selectedDay, starFilter]);

  return (
    <main className="mx-auto max-w-3xl p-6 space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">口コミ健全度チェック</h1>
        <p className="text-muted-foreground">※ 口コミテキストの傾向を示す参考情報です。事実認定や店舗評価は行いません。</p>
      </header>

      <div ref={resultRef} />

      {autoError && (
        <Card className="border-red-200 bg-red-50/30">
          <CardHeader>
            <CardTitle className="text-base">自動処理に失敗しました</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-red-700 space-y-2">
            <div>{autoError}</div>
            <div className="text-xs text-red-700/80">/api/push(復元) or /api/check(解析) のどちらかが失敗しています。</div>
          </CardContent>
        </Card>
      )}

      {/* 入力欄（あなたの要望で：拡張時は基本閉じたまま運用OK） */}
      {!cameFromExtension && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>入力</CardTitle>
            <Button variant="outline" onClick={() => setShowInput((v) => !v)}>
              {showInput ? "閉じる" : "開く"}
            </Button>
          </CardHeader>

          {showInput && (
            <CardContent className="space-y-4">
              <div className="flex gap-2 flex-wrap">
                <Button type="button" variant={mode === "text" ? "default" : "outline"} onClick={() => setMode("text")}>
                  口コミテキスト
                </Button>
                <Button type="button" variant={mode === "url" ? "default" : "outline"} onClick={() => setMode("url")}>
                  共有URL
                </Button>
              </div>

              {mode === "url" ? (
                <div className="space-y-3">
                  <div className="text-sm text-muted-foreground">共有URLを貼って「マップを開く」→口コミをコピーして戻ってきてください。</div>

                  <Textarea
                    placeholder="例）https://maps.app.goo.gl/....  または  https://www.google.com/maps/place/..."
                    value={placeUrl}
                    onChange={(e) => setPlaceUrl(e.target.value)}
                    className="min-h-[90px]"
                  />

                  {!urlLooksOk && <div className="text-sm text-red-600">URLの形式がGoogleマップっぽくありません。</div>}

                  <div className="flex flex-wrap gap-3">
                    <Button type="button" disabled={!placeUrl.trim() || !urlLooksOk} onClick={() => window.open(placeUrl.trim(), "_blank", "noopener,noreferrer")}>
                      マップを開く
                    </Button>

                    <Button type="button" variant="outline" onClick={() => setMode("text")}>
                      次へ（貼り付けへ）
                    </Button>

                    <Button type="button" variant="outline" onClick={() => setPlaceUrl("")}>
                      クリア
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-sm text-muted-foreground">
                    口コミテキストを貼ってください（複数件あると精度が上がります）。
                  </div>

                  <Textarea
                    placeholder="ここに口コミを貼り付け（複数件あると精度が上がります）"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    className="min-h-[220px]"
                  />

                  <div className="flex gap-3 flex-wrap">
                    <Button
                      onClick={() => {
                        setIncomingReviews([]);
                        runCheck(text);
                      }}
                      disabled={loading || !text.trim()}
                    >
                      {loading ? "解析中…" : "解析する"}
                    </Button>

                    <Button
                      variant="outline"
                      onClick={() => {
                        setText("");
                        setIncomingReviews([]);
                        setResult(null);
                        setAutoError("");
                      }}
                    >
                      クリア
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          )}
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>結果</CardTitle>
          {result?.verdict && <Badge variant={verdictVariant(result.verdict)}>{result.verdict}</Badge>}
        </CardHeader>

        <CardContent className="space-y-5">
          {result ? (
            <>
              <RadialProgress value={result.score} label="健全度スコア" subLabel={`取得：${count}件`} />

              {result.campaign && (
                <div className="rounded-2xl border border-border/70 bg-card/60 backdrop-blur p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="space-y-0.5">
                      <div className="text-sm font-medium">炎上/ステマ/キャンペーン兆候（参考）</div>
                      <div className="text-xs text-muted-foreground">
                        {showTime ? "※拡張で取得できた投稿日（時系列）を使って急増も検知します。" : "※時系列は使っていません。"}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={campaignVariant(result.campaign.level)}>{result.campaign.level}</Badge>
                      <Badge variant="secondary">{result.campaign.score}/100</Badge>
                    </div>
                  </div>

                  <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div className="h-2 bg-foreground/80" style={{ width: `${Math.max(0, Math.min(100, result.campaign.score))}%` }} />
                  </div>

                  <ul className="text-sm text-muted-foreground space-y-1 list-disc pl-5">
                    {result.campaign.reasons?.slice(0, 6).map((t, i) => (
                      <li key={`cr-${i}`}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}

              {showTime && (
                <TimeBurstChart
                  title="口コミの時系列（全体ピーク / 直近28日）"
                  subtitle="直近28日モードでは、棒をクリックするとその日の口コミ一覧が開きます（案A）。"
                  data={ts!.daily as any}
                  spikeScore={ts!.spikeScore}
                  onSelectDay={(dateISO) => {
                    setSelectedDay(dateISO);
                    setStarFilter("all");
                    setOpenDay(true);
                  }}
                />
              )}

              <Separator />

              <div className="space-y-3">
                <div className="text-sm font-medium">星の内訳</div>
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

              <div className="space-y-3">
                <div className="text-sm font-medium">代表口コミ（抜粋）</div>

                <div className="space-y-2">
                  <div className="text-xs text-muted-foreground">5★（2件）</div>
                  <div className="grid gap-3">
                    {s5.map((r, i) => (
                      <SampleCard key={`5-${i}`} r={r} tone="high" />
                    ))}
                    {s5.length === 0 && <div className="text-sm text-muted-foreground">5★が見つかりませんでした。</div>}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs text-muted-foreground">4★ / 3★ / 2★（各1件）</div>
                  <div className="grid gap-3">
                    {s4.map((r, i) => (
                      <SampleCard key={`4-${i}`} r={r} tone="mid" />
                    ))}
                    {s3.map((r, i) => (
                      <SampleCard key={`3-${i}`} r={r} tone="mid" />
                    ))}
                    {s2.map((r, i) => (
                      <SampleCard key={`2-${i}`} r={r} tone="mid" />
                    ))}
                    {s4.length + s3.length + s2.length === 0 && <div className="text-sm text-muted-foreground">2〜4★が見つかりませんでした。</div>}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs text-muted-foreground">1★（2件）</div>
                  <div className="grid gap-3">
                    {s1.map((r, i) => (
                      <SampleCard key={`1-${i}`} r={r} tone="low" />
                    ))}
                    {s1.length === 0 && <div className="text-sm text-muted-foreground">1★が見つかりませんでした。</div>}
                  </div>
                </div>
              </div>

              <DebugAccordion result={result} />
            </>
          ) : (
            <div className="text-sm text-muted-foreground">まだ解析結果はありません。</div>
          )}
        </CardContent>
      </Card>

      {/* ✅ クリックした日付の口コミ一覧 */}
      <Dialog open={openDay} onOpenChange={setOpenDay}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {selectedDay ? `${fmtJP(selectedDay)} の口コミ` : "口コミ"}
              <span className="ml-2 text-sm text-muted-foreground">（{dayReviews.length}件）</span>
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={starFilter === "all" ? "default" : "outline"} onClick={() => setStarFilter("all")}>
              全部
            </Button>
            {(["5", "4", "3", "2", "1"] as const).map((s) => (
              <Button key={s} size="sm" variant={starFilter === s ? "default" : "outline"} onClick={() => setStarFilter(s)}>
                {s}★
              </Button>
            ))}
            <Button size="sm" variant={starFilter === "unknown" ? "default" : "outline"} onClick={() => setStarFilter("unknown")}>
              不明
            </Button>
          </div>

          <div className="mt-3 max-h-[60vh] overflow-auto space-y-3 pr-1">
            {dayReviews.length > 0 ? (
              dayReviews.map((r, i) => (
                <div key={`day-${i}`} className="rounded-xl border bg-card p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <Badge variant="secondary">{r.stars ? `${r.stars}★` : "★不明"}</Badge>
                    {r.dateText && <div className="text-xs text-muted-foreground">{r.dateText}</div>}
                  </div>
                  <div className="text-sm leading-6 whitespace-pre-wrap break-words">{r.text}</div>
                </div>
              ))
            ) : (
              <div className="text-sm text-muted-foreground">
                この日付の口コミが見つかりませんでした（拡張が dateISO を取れていない可能性があります）。
              </div>
            )}
          </div>

          <div className="mt-2 text-xs text-muted-foreground">
            ※ 案A：直近28日モードのみ日付クリック対応。次に案Bで週/月ピークにも対応できます。
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}
