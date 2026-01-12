import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

export default function HomePage() {
  return (
    <main className="mx-auto max-w-4xl p-6 space-y-8">
      <header className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Badge variant="secondary">貼るだけ</Badge>
          <Badge variant="secondary">iPhone 1タップ対応</Badge>
          <Badge variant="secondary">PCは拡張で自動</Badge>
          <Badge variant="secondary">ログイン不要</Badge>
        </div>

        <h1 className="text-4xl font-bold tracking-tight">
          口コミを貼るだけで、<br className="hidden md:block" />
          “傾向”が一目でわかる
        </h1>

        <p className="text-muted-foreground leading-7">
          口コミテキストから「短文の多さ」「表現の偏り」などの傾向を見える化します。<br />
          ※ 事実認定や店舗評価は行いません（参考情報）。
        </p>

        <div className="flex flex-wrap gap-3">
          <Link href="/check">
            <Button>今すぐチェック</Button>
          </Link>
          <Link href="/iphone">
            <Button variant="outline">iPhoneを1タップ化</Button>
          </Link>
          <Link href="/howto">
            <Button variant="outline">使い方</Button>
          </Link>
        </div>
      </header>

      <Separator />

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="border-dashed">
          <CardHeader>
            <CardTitle className="text-base">初見でも簡単</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground leading-6">
            口コミを貼り付けて「チェックする」だけ。まずは20〜50件でOK。
          </CardContent>
        </Card>

        <Card className="border-dashed">
          <CardHeader>
            <CardTitle className="text-base">iPhoneが本命</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground leading-6">
            Googleマップ → 共有 → 1タップで解析（ショートカット）。
          </CardContent>
        </Card>

        <Card className="border-dashed">
          <CardHeader>
            <CardTitle className="text-base">PCは自動</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground leading-6">
            Chrome拡張で表示中の口コミを取得して、/check を自動で開きます。
          </CardContent>
        </Card>
      </div>

      <Card className="border-dashed">
        <CardHeader>
          <CardTitle className="text-sm text-muted-foreground">広告枠（自然に配置）</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          例：近隣の比較、予約、クーポン、関連サービスなど
        </CardContent>
      </Card>

      <footer className="text-sm text-muted-foreground">
        <div className="flex gap-4">
          <Link href="/terms" className="underline">利用規約</Link>
          <Link href="/privacy" className="underline">プライバシー</Link>
          <Link href="/howto" className="underline">使い方</Link>
          <Link href="/iphone" className="underline">iPhone</Link>
        </div>
      </footer>
    </main>
  );
}
