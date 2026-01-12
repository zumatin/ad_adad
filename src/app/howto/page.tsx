import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";

export default function HowToPage() {
  return (
    <main className="mx-auto max-w-3xl p-6 space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">使い方</h1>
        <p className="text-muted-foreground">
          初見は「貼るだけ」。慣れたら iPhone/PC を最短動線にできます。
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>最短（全員）</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground leading-6">
          <ol className="list-decimal pl-5 space-y-1">
            <li>Googleマップの口コミをコピー</li>
            <li><Link className="underline" href="/check">/check</Link> を開く</li>
            <li>貼り付けて「チェックする」</li>
          </ol>
          <div className="text-xs">
            ※ まずは20〜50件でOK。結果が出たら「次からもっとラクにする」が出ます。
          </div>
        </CardContent>
      </Card>

      <Separator />

      <Card>
        <CardHeader>
          <CardTitle>iPhone（本命）</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground leading-6">
          <div>
            iPhoneはWebの自動貼り付けが制限されることがあるため、ショートカットが最強です。
          </div>
          <Link href="/iphone">
            <Button variant="outline">iPhoneを1タップ化する手順へ</Button>
          </Link>
        </CardContent>
      </Card>

      <Separator />

      <Card>
        <CardHeader>
          <CardTitle>PC（Chrome拡張）</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground leading-6">
          <div>
            PCはChrome拡張が最速です（表示中口コミを取得→自動で /check を開く）。
          </div>
          <div className="text-xs">
            ※ すでにあなたは拡張が動いている状態なので、このページは一般ユーザー向けの説明用に置いてあります。
          </div>
        </CardContent>
      </Card>

      <footer className="text-sm text-muted-foreground">
        <div className="flex gap-4">
          <Link href="/" className="underline">トップ</Link>
          <Link href="/check" className="underline">チェック</Link>
          <Link href="/iphone" className="underline">iPhone</Link>
        </div>
      </footer>
    </main>
  );
}
