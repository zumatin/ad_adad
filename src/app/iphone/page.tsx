import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default function IPhonePage() {
  return (
    <main className="mx-auto max-w-3xl p-6 space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">iPhoneを1タップ化（ショートカット）</h1>
        <p className="text-muted-foreground">
          Googleマップ → 共有 → 1タップで /check を開いて自動解析します。
        </p>
      </header>

      <Alert>
        <AlertTitle>重要</AlertTitle>
        <AlertDescription>
          iPhoneのGoogleマップは★情報がコピーに入りにくいです。ここでは文章から★を「推定」して表示します（推定と明記）。
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>作るもの（完成形）</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground leading-6 space-y-2">
          <div>① 口コミをコピー</div>
          <div>② 共有 → 「口コミをチェック」</div>
          <div>③ Safariで /check が開き、即解析</div>
        </CardContent>
      </Card>

      <Separator />

      <Card>
        <CardHeader>
          <CardTitle>ショートカット作成手順（画面名ベース）</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground leading-6 space-y-3">
          <ol className="list-decimal pl-5 space-y-2">
            <li>iPhoneの「ショートカット」アプリを開き、右上「＋」</li>
            <li>名前を「口コミをチェック」に変更</li>

            <li>
              「アクションを追加」→ 検索で「クリップボード」→
              「クリップボードを取得」を追加
            </li>

            <li>
              「アクションを追加」→ 検索で「テキストを置換」を追加<br/>
              検索：<code>^</code> ／ 置換：<code>【星不明】 </code><br/>
              「正規表現」をON（とても重要）
            </li>

            <li>
              「アクションを追加」→ 検索で「URLエンコード」を追加<br/>
              （これが encodeURIComponent 相当です）
            </li>

            <li>
              「アクションを追加」→ 検索で「URLを開く」を追加<br/>
              URLは以下を使います（変数は「URLエンコード」の出力を挿入）：
              <div className="mt-2 rounded-lg border bg-muted/40 p-3 text-xs overflow-auto">
                http://192.168.11.11:3000/check?prefill=（URLエンコードの結果）&amp;autorun=1
              </div>
            </li>

            <li>
              画面下の「ⓘ」→「共有シートに表示」をON<br/>
              受け取る項目：テキスト / URL をON
            </li>
          </ol>

          <div className="text-xs">
            これで Googleマップ → 共有 →「口コミをチェック」が出ます。
          </div>
        </CardContent>
      </Card>

      <footer className="text-sm text-muted-foreground">
        <div className="flex gap-4">
          <Link href="/" className="underline">トップ</Link>
          <Link href="/check" className="underline">チェック</Link>
          <Link href="/howto" className="underline">使い方</Link>
        </div>
      </footer>
    </main>
  );
}
