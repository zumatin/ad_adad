export const metadata = { title: "プライバシー｜口コミ健全度チェック" };

export default function Privacy() {
  return (
    <main className="mx-auto max-w-3xl p-6 space-y-6">
      <h1 className="text-3xl font-bold">プライバシーポリシー</h1>
      <p className="text-muted-foreground">
        本サービスは、入力されたテキストを解析に利用します。現時点の試作では、解析のために送信された内容を恒久保存しない設計を前提とします。
        （将来変更がある場合は本ページで告知します）
      </p>
      <ul className="list-disc pl-6 text-muted-foreground space-y-2">
        <li>アクセス解析・広告のため Cookie を利用する場合があります。</li>
        <li>広告配信事業者が Cookie を利用し、興味に応じた広告を表示する場合があります。</li>
      </ul>
    </main>
  );
}
