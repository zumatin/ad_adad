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

function verdictVariant(v: string): "default" | "secondary" | "destructive" {
  if (v === "比較的安定") return "default";
  if (v === "やや注意") return "secondary";
  return "destructive";
}

function StarBar({
  label,
  value,
  total,
}: {
  label: string;
  value: number;
  total: number;
}) {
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

function SampleCard({ r, tone }: { r: Review; tone: "high" | "low" }) {
  const border = tone === "high" ? "border-emerald-200" : "border-red-200";
  const badge =
    tone === "high"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : "bg-red-50 text-red-700 border-red-200";

  return (
    <div className={`rounded-xl border ${border} p-4 space-y-2`}>
      <div className="flex items-center justify-between">
        <div className={`text-xs px-2 py-1 rounded-full border ${badge}`}>
          {r.stars ? `${r.stars}★` : "★不明"}
        </div>
      </div>
      <div className="text-sm leading-6 whitespace-pre-wrap break-words">
        {r.text}
      </div>
    </div>
  );
}

export default function CheckPage() {
  const sp = useSearchParams();
  const [text, setText] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);

  const resultRef = useRef<HTMLDivElement | null>(null);

  // ✅ token方式（431回避）
  const token = useMemo(() => sp.get("t") ?? "", [sp]);
  const autorun = useMemo(() => sp.get("autorun") === "1", [sp]);

  // （互換）古い r= を一応残す（小さいテキストだけ想定）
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

      setTimeout(
        () =>
          resultRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          }),
        50
      );
    } finally {
      setLoading(false);
    }
  }

  // ✅ token(t) が来たら /api/push から本文取得 → 自動解析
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

  // ✅ 互換：r= のときも動く（token優先）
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
  const b =
    result?.stars_breakdown ?? ({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, unknown: 0 } as any);

  return (
    <main className="mx-auto max-w-3xl p-6 space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">口コミ健全度チェック</h1>
        <p className="text-muted-foreground">
          ※ 口コミテキストの傾向を示す参考情報です。事実認定や店舗評価は行いません。
        </p>
      </header>

      <div ref={resultRef} />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>結論</CardTitle>
          {result?.verdict && (
            <Badge variant={verdictVariant(result.verdict)}>{result.verdict}</Badge>
          )}
        </CardHeader>

        <CardContent className="space-y-5">
          {result ? (
            <>
              <RadialProgress
                value={result.score}
                label="健全度スコア"
                subLabel={`取得：${count}件（表示中口コミ）`}
              />

              <Separator />

              <div className="space-y-3">
                <div className="text-sm font-medium">星の内訳（直感表示）</div>
                <div className="space-y-2">
                  <StarBar label="5★" value={b["5"] ?? 0} total={count} />
                  <StarBar label="4★" value={b["4"] ?? 0} total={count} />
                  <StarBar label="3★" value={b["3"] ?? 0} total={count} />
                  <StarBar label="2★" value={b["2"] ?? 0} total={count} />
                  <StarBar label="1★" value={b["1"] ?? 0} total={count} />
                  {(b["unknown"] ?? 0) > 0 && (
                    <StarBar label="不明" value={b["unknown"] ?? 0} total={count} />
                  )}
                </div>
              </div>

              <Separator />

              <div className="space-y-3">
                <div className="text-sm font-medium">代表口コミ（抜粋）</div>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="space-y-2">
                    <div className="text-xs text-muted-foreground">高評価側（最大2件）</div>
                    {(result.samples?.high?.length ? result.samples.high : []).map((r, i) => (
                      <SampleCard key={i} r={r} tone="high" />
                    ))}
                    {(!result.samples?.high || result.samples.high.length === 0) && (
                      <div className="text-sm text-muted-foreground">高評価の星情報が取得できませんでした。</div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs text-muted-foreground">低評価側（最大2件）</div>
                    {(result.samples?.low?.length ? result.samples.low : []).map((r, i) => (
                      <SampleCard key={i} r={r} tone="low" />
                    ))}
                    {(!result.samples?.low || result.samples.low.length === 0) && (
                      <div className="text-sm text-muted-foreground">低評価の星情報が取得できませんでした。</div>
                    )}
                  </div>
                </div>
              </div>

              <div className="text-xs text-muted-foreground">
                ※上記はテキストから抽出した“傾向”と“抜粋”です。事実認定ではありません。
              </div>
            </>
          ) : (
            <div className="text-sm text-muted-foreground">
              口コミを取り込むと、ここにスコアと内訳・抜粋が表示されます。
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-dashed">
        <CardHeader>
          <CardTitle className="text-sm text-muted-foreground">近隣の選択肢も見てみる</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          （ここに広告・比較リンクを自然に配置）
        </CardContent>
      </Card>

      <Accordion type="multiple" className="space-y-2">
        <AccordionItem value="input">
          <AccordionTrigger>
            口コミテキストを確認する（{result ? `${count}件` : "未解析"}）
          </AccordionTrigger>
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
