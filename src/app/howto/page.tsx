"use client";

import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function HowtoPage() {
  return (
    <main className="mx-auto max-w-3xl p-6 space-y-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">スマホでの使い方（最短）</h1>
        <p className="text-muted-foreground">
          このサイトは <b>ユーザーが取得した口コミテキスト</b> を分析するツールです（自動でGoogleから収集しません）。
        </p>
        <div className="flex flex-wrap gap-2">
          <Badge variant="secondary">iPhone</Badge>
          <Badge variant="secondary">Android</Badge>
          <Badge variant="secondary">コピペ最短</Badge>
        </div>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>結論：一番ラクな流れ</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm leading-6">
          <ol className="list-decimal pl-5 space-y-1">
            <li>Googleマップで店舗ページを開く</li>
            <li>「口コミ」タブで、必要な口コミを表示する</li>
            <li>口コミ文を <b>コピー</b>（複数ならメモ帳に貼ってまとめてもOK）</li>
            <li>このサイトの <b>/check</b> に貼り付けて「チェックする」</li>
          </ol>
          <Separator />
          <div className="text-muted-foreground">
            ポイント：<b>全部の口コミを集める必要はありません。</b> まずは 20〜50件くらいでも傾向は見えます。
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>iPhone（Safari）でコピーするコツ</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm leading-6">
          <ol className="list-decimal pl-5 space-y-2">
            <li>Googleマップで店 → 「口コミ」へ</li>
            <li>口コミ文を長押しして「コピー」</li>
            <li>複数コピーが面倒なら、いったん <b>メモ</b> アプリに貼って連結してから、まとめてコピー</li>
          </ol>
          <div className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
            ※ iPhoneはアプリ内のテキスト選択が難しい場合があります。その場合は「メモに貼る」経由が安定です。
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Android（Chrome）でコピーするコツ</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm leading-6">
          <ol className="list-decimal pl-5 space-y-2">
            <li>Googleマップで店 → 「口コミ」へ</li>
            <li>口コミ文を長押ししてコピー</li>
            <li>まとめるならメモ帳に貼ってから一括コピー</li>
          </ol>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>よくある質問</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm leading-6">
          <div>
            <div className="font-medium">Q. URLを貼るだけで自動取得できますか？</div>
            <div className="text-muted-foreground">
              A. しません。Googleマップの口コミを自動取得して再利用する方法は運用リスクが高いため、
              本サービスはユーザーが取得したテキストの分析に限定しています。
            </div>
          </div>

          <div>
            <div className="font-medium">Q. 口コミは保存されますか？</div>
            <div className="text-muted-foreground">
              A. 試作段階では、解析のために送信されたテキストを恒久保存しない設計を前提としています（将来変更時は告知します）。
            </div>
          </div>

          <div>
            <div className="font-medium">Q. どれくらい貼れば良い？</div>
            <div className="text-muted-foreground">
              A. まずは 20〜50件程度がおすすめです。短文が多い店は数が少ないと偏りが出やすいです。
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex gap-3">
        <Link href="/check">
          <Button>チェック画面へ</Button>
        </Link>
        <Link href="/">
          <Button variant="outline">トップへ</Button>
        </Link>
      </div>
    </main>
  );
}
