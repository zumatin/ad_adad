import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

export const metadata = {
  title: "口コミ健全度チェック｜口コミの偏りをサクッと可視化",
  description:
    "Google口コミを読む前に、偏りの傾向をスコアで可視化。参考情報として、判断の負担を軽くします。",
};

export default function Home() {
  return (
    <main className="mx-auto max-w-4xl p-6 space-y-10">
      {/* ✅ HERO（サービス感UP） */}
      <header className="relative overflow-hidden rounded-3xl border bg-card/70 supports-[backdrop-filter]:bg-card/60 backdrop-blur p-8 md:p-10">
        {/* glow */}
        <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-primary/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />

        <div className="space-y-4 relative">
          <div className="flex items-center gap-2">
            <Badge variant="secondary">無料</Badge>
            <Badge variant="secondary">参考情報</Badge>
            <Badge variant="secondary">APIなし</Badge>
          </div>

          <h1 className="text-4xl md:text-5xl font-bold tracking-tight">
            口コミを読む前に、偏りだけチェック。
          </h1>

          <p className="text-muted-foreground text-lg md:text-xl max-w-2xl">
            口コミ本文の傾向（短文率・感情語・文体の類似など）をスコア化し、判断の手間を減らします。
            ※事実認定や店舗評価は行いません。
          </p>

          <div className="flex gap-3 flex-wrap pt-2">
            <Button asChild className="shadow-sm">
              <Link href="/check">今すぐチェックする</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/privacy">プライバシー</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* 特徴カード */}
      <section className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>コピペ不要</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Chrome拡張で「表示中の口コミ」をワンクリック取り込み。
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>一目でわかる</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            0〜100のスコア＋結論一言＋理由3点で迷いを減らします。
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>安全設計</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            断定せず「傾向」を提示。参考情報としての利用を前提に設計。
          </CardContent>
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-semibold">使い方（3ステップ）</h2>
        <ol className="list-decimal pl-6 space-y-2 text-muted-foreground">
          <li>ChromeでGoogleマップの店舗ページを開き、「口コミ」を表示。</li>
          <li>拡張機能のボタンを押して取り込み。</li>
          <li>自動で解析ページが開き、結果が表示されます。</li>
        </ol>
      </section>

      {/* 広告枠（LP側） */}
      <Card className="border-dashed">
        <CardHeader>
          <CardTitle className="text-sm text-muted-foreground">おすすめ情報</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          （ここに広告・比較リンクを配置）
        </CardContent>
      </Card>

      <section className="space-y-3">
        <h2 className="text-2xl font-semibold">よくある質問</h2>
        <Accordion type="single" collapsible>
          <AccordionItem value="q1">
            <AccordionTrigger>これは店舗の評価ですか？</AccordionTrigger>
            <AccordionContent className="text-muted-foreground">
              いいえ。口コミ本文の「傾向（偏り）」を参考情報として示すだけで、事実認定や店舗評価は行いません。
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="q2">
            <AccordionTrigger>スコアが低いと“サクラ確定”ですか？</AccordionTrigger>
            <AccordionContent className="text-muted-foreground">
              確定ではありません。短文が多い・表現が似ている等の傾向から「慎重に判断した方が良さそう」という目安です。
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="q3">
            <AccordionTrigger>入力した口コミは保存されますか？</AccordionTrigger>
            <AccordionContent className="text-muted-foreground">
              試作段階では、解析のために送信されたテキストを恒久保存しない設計を前提としています（将来変更があれば告知します）。
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </section>

      <footer className="text-sm text-muted-foreground">
        <div className="flex gap-4">
          <Link href="/terms" className="underline">
            利用規約
          </Link>
          <Link href="/privacy" className="underline">
            プライバシー
          </Link>
        </div>
      </footer>
    </main>
  );
}
