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

// ✅ Radix(Accordion)はSSRから外す（hydration mismatch根絶）
const DebugAccordion = dynamic(() => import("@/components/DebugAccordion"), { ssr: false });

type Review = { text: string; stars: number | null };
type Result = {
  score: number;
  verdict: string;
  metrics: Record<string, any>;
  stars_breakdown: Record<string, number>;
  samples: Record<string, Review[]>;
};

function verdictVariant(v: string): "default" | "secondary" | "destructive" {
  if (v === "比較的安定") return "default";
  if (v === "やや注意") return "secondary";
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

// --- utils ---
function isProbablyGoogleMapsUrl(s: string) {
  const t = (s || "").trim();
  if (!t) return false;
  try {
    const u = new URL(t);
    return (
      u.hostname.includes("google.") &&
      (u.pathname.includes("/maps") || u.pathname.includes("/search") || u.pathname.includes("/place"))
    );
  } catch {
    return false;
  }
}

export default function CheckPage() {
  const sp = useSearchParams();

  const [mode, setMode] = useState<"url" | "text">("url");
  const [placeUrl, setPlaceUrl] = useState("");
  const [text, setText] = useState("");

  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);

  // ✅ 自動復元/自動解析が失敗したら画面に出す
  const [autoError, setAutoError] = useState("");

  const resultRef = useRef<HTMLDivElement | null>(null);

  // 旧方式（?r=...）も維持
  const incomingText = useMemo(() => sp.get("r") ?? "", [sp]);

  // ✅ token / t 両対応（優先 token）
  const incomingToken = useMemo(() => sp.get("token") ?? sp.get("t") ?? "", [sp]);

  const autorun = useMemo(() => sp.get("autorun") === "1", [sp]);

  async function runCheck(input: string) {
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch("/api/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: input }),
      });

      if (!res.ok) {
        const msg = await res.text().catch(() => "");
        throw new Error(`/api/check failed: ${res.status} ${msg}`);
      }

      const json = (await res.json()) as Result;
      setResult(json);
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    } finally {
      setLoading(false);
    }
  }

  // ✅ token で来た場合：/api/push から本文復元→autorunなら解析
  useEffect(() => {
    if (!incomingToken) return;

    setAutoError("");

    (async () => {
      try {
        let res = await fetch(`/api/push?token=${encodeURIComponent(incomingToken)}`);

        // 失敗したら t= でも復元（サーバが t を見る構成でも動く）
        if (!res.ok) {
          const res2 = await fetch(`/api/push?t=${encodeURIComponent(incomingToken)}`);
          if (res2.ok) res = res2;
        }

        if (!res.ok) {
          throw new Error(`/api/push restore failed: ${res.status}`);
        }

        const json: any = await res.json();
        const txt = typeof json?.text === "string" ? json.text : "";
        if (!txt.trim()) {
          throw new Error("復元したテキストが空です（/api/push保存失敗の可能性）");
        }

        setText(txt);
        setMode("text");

        if (autorun) setTimeout(() => runCheck(txt), 50);
      } catch (e: unknown) {
        console.error(e);
        if (e instanceof Error) setAutoError(e.message);
        else setAutoError(String(e));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingToken, autorun]);

  // ✅ 旧：?r=... で来た場合（後方互換）
  useEffect(() => {
    if (!incomingText) return;
    setAutoError("");

    const decoded = decodeURIComponent(incomingText);
    setText(decoded);
    setMode("text");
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
            <CardTitle className="text-base">自動解析に失敗しました</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-red-700 space-y-2">
            <div>{autoError}</div>
            <div className="text-xs text-red-700/80">
              /api/push が 404 なら route.ts 未反映、/api/check が 500 なら解析API側です。
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>入力</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Button type="button" variant={mode === "url" ? "default" : "outline"} onClick={() => setMode("url")}>
              共有URL（おすすめ）
            </Button>
            <Button type="button" variant={mode === "text" ? "default" : "outline"} onClick={() => setMode("text")}>
              口コミテキスト
            </Button>
          </div>

          {mode === "url" ? (
            <div className="space-y-3">
              <div className="text-sm text-muted-foreground">
                Googleマップで <b>「共有」→「リンクをコピー」</b> したURLを貼ってください。
              </div>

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
                  マップを開く
                </Button>

                <Button type="button" variant="outline" onClick={() => setMode("text")}>
                  次へ（テキスト貼り付けへ）
                </Button>

                <Button type="button" variant="outline" onClick={() => setPlaceUrl("")}>
                  クリア
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="text-sm text-muted-foreground">口コミテキストを貼ってください（拡張機能から自動入力も可能）。</div>

              <Textarea
                placeholder="ここに口コミを貼り付け"
                value={text}
                onChange={(e) => setText(e.target.value)}
                className="min-h-[220px]"
              />

              <div className="flex gap-3">
                <Button onClick={() => runCheck(text)} disabled={loading || !text.trim()}>
                  {loading ? "解析中…" : "解析する"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setText("");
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
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>結果</CardTitle>
          {result?.verdict && <Badge variant={verdictVariant(result.verdict)}>{result.verdict}</Badge>}
        </CardHeader>

        <CardContent className="space-y-5">
          {result ? (
            <>
              <RadialProgress value={result.score} label="健全度スコア" subLabel={`取得：${count}件（入力テキスト）`} />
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
                    {s4.length + s3.length + s2.length === 0 && (
                      <div className="text-sm text-muted-foreground">2〜4★が見つかりませんでした。</div>
                    )}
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

                <div className="text-xs text-muted-foreground">※抜粋です。事実認定ではありません。</div>
              </div>

              {/* ✅ デバッグ（SSRなし） */}
              <DebugAccordion result={result} />
            </>
          ) : (
            <div className="text-sm text-muted-foreground">まだ解析結果はありません。</div>
          )}
        </CardContent>
      </Card>

      <Card className="border-dashed">
        <CardHeader>
          <CardTitle className="text-sm text-muted-foreground">近隣の選択肢も見てみる</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">（ここに広告・比較リンクを自然に配置）</CardContent>
      </Card>
    </main>
  );
}
