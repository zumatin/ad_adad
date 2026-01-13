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

const DebugAccordion = dynamic(() => import("@/components/DebugAccordion"), { ssr: false });

type Review = { text: string; stars: number | null };
type Result = {
  score: number;
  verdict: string;
  metrics: Record<string, any>;
  stars_breakdown: Record<string, number>;
  samples: Record<string, Review[]>; // "1".."5","unknown"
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
        <div className={`text-xs px-2 py-1 rounded-full border ${badge}`}>
          {r.stars ? `${r.stars}★` : "★不明"}
        </div>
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
    return (
      u.hostname.includes("google.") &&
      (u.pathname.includes("/maps") || u.pathname.includes("/search") || u.pathname.includes("/place"))
    );
  } catch {
    return false;
  }
}

export default function ClientCheckPage() {
  const sp = useSearchParams();

  const [mode, setMode] = useState<"url" | "text">("text");
  const [placeUrl, setPlaceUrl] = useState("");
  const [text, setText] = useState("");

  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [autoError, setAutoError] = useState("");

  const [showInput, setShowInput] = useState(true);

  const resultRef = useRef<HTMLDivElement | null>(null);

  const incomingText = useMemo(() => sp.get("r") ?? "", [sp]);
  const incomingToken = useMemo(() => sp.get("token") ?? sp.get("t") ?? "", [sp]);
  const autorun = useMemo(() => sp.get("autorun") === "1", [sp]);

  const cameFromExtension = !!incomingToken || (!!incomingText && autorun);

  async function runCheck(input: string) {
    setLoading(true);
    setResult(null);
    setAutoError("");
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
        if (!txt.trim()) throw new Error("復元したテキストが空です（/api/push保存失敗の可能性）");

        setText(txt);
        setMode("text");

        if (autorun) setTimeout(() => runCheck(txt), 50);
      } catch (e: unknown) {
        console.error(e);
        setAutoError(e instanceof Error ? e.message : String(e));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingToken, autorun]);

  // 旧：?r=... で来た場合（後方互換）
  useEffect(() => {
    if (!incomingText) return;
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
        <p className="text-muted-foreground">
          ※ 口コミテキストの傾向を示す参考情報です。事実認定や店舗評価は行いません。
        </p>
      </header>

      <div ref={resultRef} />

      {/* 使い方 */}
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

          {cameFromExtension && (
            <div className="pt-2 text-xs">
              ✅ 拡張から読み込み済み。入力欄は自動で閉じます（必要なら下のボタンで開けます）。
            </div>
          )}
        </CardContent>
      </Card>

      {autoError && (
        <Card className="border-red-200 bg-red-50/30">
          <CardHeader>
            <CardTitle className="text-base">自動処理に失敗しました</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-red-700 space-y-2">
            <div>{autoError}</div>
            <div className="text-xs text-red-700/80">
              /api/push(復元) or /api/check(解析) のどちらかが失敗しています。
            </div>
          </CardContent>
        </Card>
      )}

      {/* 入力（畳める） */}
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
                <div className="text-sm text-muted-foreground">
                  共有URLを貼って「マップを開く」→口コミをコピーして戻ってきてください。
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
        )}
      </Card>

      {/* ✅ 結果：スコア主役UI */}
      <div>
        {result ? (
          <>
            <Card className="relative overflow-hidden">
              <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-primary/15 blur-3xl" />

              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div className="space-y-1">
                  <CardTitle>健全度スコア</CardTitle>
                  <div className="text-sm text-muted-foreground">取得：{count}件（入力テキスト）</div>
                </div>
                {result.verdict && <Badge variant={verdictVariant(result.verdict)}>{result.verdict}</Badge>}
              </CardHeader>

              <CardContent className="flex flex-col md:flex-row items-center md:items-start gap-6">
                {/* 主役リング */}
                <div className="w-full md:w-[260px] flex justify-center">
                  <div className="rounded-2xl border bg-background/40 supports-[backdrop-filter]:bg-background/30 backdrop-blur px-6 py-5 shadow-[0_16px_40px_-28px_rgba(37,99,235,0.55)]">
                    <RadialProgress value={result.score} label="スコア" subLabel=" / 100" />
                  </div>
                </div>

                {/* 右側：短い説明 */}
                <div className="flex-1 space-y-2">
                  <div className="text-sm text-muted-foreground">
                    ※このスコアは「口コミ本文の傾向」を数値化した参考情報です。確定判断ではありません。
                  </div>

                  <div className="grid gap-2 text-sm">
                    <div className="rounded-xl border bg-card/60 p-3">
                      <div className="font-medium">見ているポイント</div>
                      <div className="text-muted-foreground">短文率 / 類似表現 / 感情語の偏り など</div>
                    </div>
                    <div className="rounded-xl border bg-card/60 p-3">
                      <div className="font-medium">使い方のコツ</div>
                      <div className="text-muted-foreground">低いほど「慎重に読む」目安。高くても鵜呑みはNG。</div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="mt-6">
              <CardHeader>
                <CardTitle>詳細</CardTitle>
              </CardHeader>

              <CardContent className="space-y-5">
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
                </div>

                <DebugAccordion result={result} />
              </CardContent>
            </Card>
          </>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>結果</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              まだ解析結果はありません。入力して「解析する」を押してください。
            </CardContent>
          </Card>
        )}
      </div>
    </main>
  );
}
