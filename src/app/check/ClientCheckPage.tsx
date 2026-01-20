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
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import AdSenseBlock from "@/components/AdSenseBlock";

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
  daily: { date: string; count: number; shortCount: number }[];
};

type Result = {
  score: number;
  verdict: string;
  metrics: Record<string, any>;
  stars_breakdown: Record<string, number>;
  samples: Record<string, Review[]>; // "1".."5","unknown"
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

export default function ClientCheckPage() {
  const sp = useSearchParams();

  const [mode, setMode] = useState<"url" | "text">("text");
  const [placeUrl, setPlaceUrl] = useState("");
  const [text, setText] = useState("");

  // ✅ 拡張から復元した reviews を保持（手入力時は空のまま）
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

  async function runCheck(input: string, reviews?: Review[]) {
    setLoading(true);
    setResult(null);
    setAutoError("");
    try {
      const payload: any = { text: input };

      // ✅ reviews がある場合のみ一緒に送る（時系列は拡張のみ）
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

      // 拡張導線では入力欄は使わないので閉じる
      if (cameFromExtension) setShowInput(false);
    } catch (e: unknown) {
      console.error(e);
      setAutoError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  // token で来た場合：/api/push から復元→autorunなら解析（reviewsも復元）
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

        // 画面入力欄は txt を優先表示（後方互換）
        if (txt.trim()) setText(txt);
        setIncomingReviews(reviews);
        setMode("text");

        if (autorun) {
          // ✅ 拡張時は reviews も渡す（時系列ON）
          setTimeout(() => runCheck(txt || reviews.map((r) => r.text).join("\n\n"), reviews), 50);
        }
      } catch (e: unknown) {
        console.error(e);
        setAutoError(e instanceof Error ? e.message : String(e));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingToken, autorun]);

  // 旧：?r=... で来た場合（後方互換 / 時系列なし）
  useEffect(() => {
    if (!incomingText) return;
    const decoded = decodeURIComponent(incomingText);
    setText(decoded);
    setMode("text");
    setIncomingReviews([]); // r=はreviews無し扱い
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

  return (
    <main className="mx-auto max-w-3xl p-6 space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">口コミ健全度チェック</h1>
        <p className="text-muted-foreground">※ 口コミテキストの傾向を示す参考情報です。事実認定や店舗評価は行いません。</p>
      </header>

      <div ref={resultRef} />

      {/* 拡張で来たときは「使い方」BOXは不要（= 解析UIに集中） */}
      {!cameFromExtension && (
        <Card>
          <CardHeader>
            <CardTitle>使い方（PC / スマホ）</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground space-y-2">
            <div>
              <b className="text-foreground">PC（おすすめ）</b>：Chrome拡張で自動取得 → 自動入力 → 解析（最強）
            </div>
            <div>
              <b className="text-foreground">スマホ（補助）</b>：口コミを自分でコピー → ここに貼り付け → 解析（規約/安定性◎）
            </div>
          </CardContent>
        </Card>
      )}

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

      {/* 拡張導線では「入力」BOXは実質不要なので出さない */}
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
                  口コミテキスト（スマホ向け）
                </Button>
                <Button type="button" variant={mode === "url" ? "default" : "outline"} onClick={() => setMode("url")}>
                  共有URL（導線）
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
                    <Button
                      type="button"
                      disabled={!placeUrl.trim() || !urlLooksOk}
                      onClick={() => window.open(placeUrl.trim(), "_blank", "noopener,noreferrer")}
                    >
                      マップを開く（口コミを表示）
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
                    口コミテキストを貼ってください（拡張なら自動入力されます）。
                    <br />
                    <span className="text-xs">※ ★が入らない場合、星の内訳は「不明」になります。</span>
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
                        // ✅ 手入力は reviews を送らない（時系列OFF）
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
              <RadialProgress value={result.score} label="健全度スコア" subLabel={`取得：${count}件（入力テキスト）`} />

              {/* 炎上/ステマ/キャンペーン兆候（参考） */}
              {result.campaign && (
                <div className="rounded-2xl border border-border/70 bg-card/60 backdrop-blur p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="space-y-0.5">
                      <div className="text-sm font-medium">炎上/ステマ/キャンペーン兆候（参考）</div>
                      <div className="text-xs text-muted-foreground">
                        {showTime
                          ? "※拡張で取得できた「投稿日（時系列）」も使って、急増/短文集中を検知します。"
                          : "※時系列やSNS外部情報は見ていません。入力テキストの「偏り/同質性」から推定する目安です。"}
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

              {/* ✅ 時系列チャート（拡張 + dateISO あり の時だけ） */}
              {showTime && (
                <TimeBurstChart
                  title="口コミの時系列（全期間ピーク）"
                  subtitle="棒をクリックすると、その期間の口コミが下に展開されます（★フィルタ可）。右上で「直近28日」に切替できます。"
                  data={ts!.daily}
                  reviews={incomingReviews}               // ✅ 生口コミを渡す（ここが肝）
                  spikeScore={ts!.spikeScore}             // ✅ 右上に「急増」バッジ（🔥演出込み）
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

                {(b["unknown"] ?? 0) === count && (
                  <div className="text-xs text-muted-foreground">
                    ※貼り付けテキストに★情報が含まれていないため、星内訳は「不明」扱いです（解析自体はOK）。
                  </div>
                )}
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

              {/* ─────────────────────────────────────────
                  スポンサー枠（広告）
                  - AdSense導入前でも崩れない
                  - 環境変数が無ければプレースホルダ表示
                 ───────────────────────────────────────── */}
              <AdSenseBlock className="mt-2" />

              {/* ─────────────────────────────────────────
                  FAQ（TOPの代わりに、解析ページに集約）
                 ───────────────────────────────────────── */}
              <div className="rounded-2xl border bg-card/60 backdrop-blur p-5">
                <div className="text-sm font-semibold">よくある質問</div>
                <div className="text-xs text-muted-foreground mt-1">結果を見たあとに多い疑問だけ、短くまとめています。</div>

                <div className="mt-4">
                  <Accordion type="single" collapsible className="w-full">
                    <AccordionItem value="q1">
                      <AccordionTrigger>この分析結果は正確ですか？</AccordionTrigger>
                      <AccordionContent className="text-sm text-muted-foreground">
                        公開されている口コミテキストの<strong className="text-foreground">傾向</strong>を可視化した参考指標です。
                        事実認定や店舗評価を断定するものではありません。
                      </AccordionContent>
                    </AccordionItem>

                    <AccordionItem value="q2">
                      <AccordionTrigger>個人情報は取得していますか？</AccordionTrigger>
                      <AccordionContent className="text-sm text-muted-foreground">
                        いいえ。ログイン情報や、個人を特定できる情報の取得は行いません。
                      </AccordionContent>
                    </AccordionItem>

                    <AccordionItem value="q3">
                      <AccordionTrigger>口コミは保存されますか？</AccordionTrigger>
                      <AccordionContent className="text-sm text-muted-foreground">
                        分析のために一時的に処理されますが、恒久的な保存や第三者提供を行わない設計を目指しています。
                        （※今後の公開形態に合わせてポリシーを明記します）
                      </AccordionContent>
                    </AccordionItem>

                    <AccordionItem value="q4">
                      <AccordionTrigger>なぜ「急増」や「炎上」が分かるのですか？</AccordionTrigger>
                      <AccordionContent className="text-sm text-muted-foreground">
                        投稿日時系列・短文集中・★分布の偏りなど、複数指標を組み合わせています。
                        ただし<strong className="text-foreground">確定判断ではなく</strong>、注意喚起の目安です。
                      </AccordionContent>
                    </AccordionItem>

                    <AccordionItem value="q5">
                      <AccordionTrigger>無料で使えますか？</AccordionTrigger>
                      <AccordionContent className="text-sm text-muted-foreground">
                        現在は無料で利用できます。将来的に一部機能を有料化する可能性があります。
                      </AccordionContent>
                    </AccordionItem>
                  </Accordion>
                </div>
              </div>
            </>
          ) : (
            <div className="text-sm text-muted-foreground">まだ解析結果はありません。入力して「解析する」を押してください。</div>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
