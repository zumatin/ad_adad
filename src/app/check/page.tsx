"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { RadialProgress } from "@/components/ui/radial-progress";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

type Review = { text: string; stars: number | null };
type Result = {
  score: number;
  verdict: string;
  metrics: Record<string, any>;
  stars_breakdown: Record<string, number>;
  samples: Record<string, Review[]>; // 1..5, unknown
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

  const [mode, setMode] = useState<"url" | "text">("url"); // default: URL
  const [placeUrl, setPlaceUrl] = useState("");
  const [text, setText] = useState("");

  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);

  const resultRef = useRef<HTMLDivElement | null>(null);

  // 既存の拡張: ?r=...&autorun=1 を継続対応
  const incomingText = useMemo(() => sp.get("r") ?? "", [sp]);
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
      const json = (await res.json()) as Result;
      setResult(json);
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    } finally {
      setLoading(false);
    }
  }

  // 拡張から来たテキストは自動で text モードへ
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

  // 代表口コミ：5は2件、4/3/2は各1件、1は2件（要望）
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

      {/* 入力（最小UI：デフォルトはURL） */}
      <Card>
        <CardHeader>
          <CardTitle>入力</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* mode switch */}
          <div className="flex gap-2">
            <Button
              type="button"
              variant={mode === "url" ? "default" : "outline"}
              onClick={() => setMode("url")}
            >
              共有URL（おすすめ）
            </Button>
            <Button
              type="button"
              variant={mode === "text" ? "default" : "outline"}
              onClick={() => setMode("text")}
            >
              口コミテキスト
            </Button>
          </div>

          {mode === "url" ? (
            <div className="space-y-3">
              <div className="text-sm text-muted-foreground">
                Googleマップ（アプリ/ブラウザ）で <b>「共有」→「リンクをコピー」</b> したURLを貼ってください。
                <br />
                <span className="text-xs">
                  ※ 現段階ではURLから自動で口コミ本文を取得しません（規約/安定性配慮）。貼り付けを最短化する導線として使います。
                </span>
              </div>

              <Textarea
                placeholder="例）https://maps.app.goo.gl/....  または  https://www.google.com/maps/place/..."
                value={placeUrl}
                onChange={(e) => setPlaceUrl(e.target.value)}
                className="min-h-[90px]"
              />

              {!urlLooksOk && (
                <div className="text-sm text-red-600">
                  URLの形式がGoogleマップっぽくありません。共有リンクを貼れているか確認してください。
                </div>
              )}

              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  disabled={!placeUrl.trim() || !urlLooksOk}
                  onClick={() => {
                    // URLを新規タブで開いて、口コミ画面へ誘導する（自動取得はしない）
                    window.open(placeUrl.trim(), "_blank", "noopener,noreferrer");
                  }}
                >
                  マップを開く（口コミを表示）
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    // テキストモードへ移動して「貼るだけ」にする
                    setMode("text");
                    setTimeout(() => {
                      // iOS向け：自動貼り付けは期待せず、UI誘導だけ
                    }, 0);
                  }}
                >
                  次へ（テキスト貼り付けへ）
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setPlaceUrl("");
                  }}
                >
                  クリア
                </Button>
              </div>

              <div className="rounded-xl border p-4 text-sm space-y-2 bg-muted/30">
                <div className="font-medium">最短の手順（iPhone）</div>
                <ol className="list-decimal pl-5 space-y-1 text-muted-foreground">
                  <li>Googleマップで店舗を開く → 共有 → リンクをコピー</li>
                  <li>ここに貼る → 「マップを開く」</li>
                  <li>マップで口コミを表示 → 必要な範囲をコピーして下の「口コミテキスト」に貼る</li>
                </ol>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="text-sm text-muted-foreground">
                口コミテキストを貼ってください（拡張機能から自動入力も可能）。
                <br />
                <span className="text-xs">※ ★が入らなくても解析は可能です（星内訳は不明扱いになります）。</span>
              </div>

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
                  }}
                >
                  クリア
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 結論 */}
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

              {/* 代表口コミ：要望の並び */}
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

                <div className="text-xs text-muted-foreground">
                  ※上記は入力テキストからの“抜粋”です。事実認定ではありません。
                </div>
              </div>
            </>
          ) : (
            <div className="text-sm text-muted-foreground">まだ解析結果はありません。入力して「解析する」を押してください。</div>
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

      {/* デバッグ */}
      <Accordion type="multiple" className="space-y-2">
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
