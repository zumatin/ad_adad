export const metadata = { title: "利用規約｜口コミ健全度チェック" };

export default function Terms() {
  return (
    <main className="mx-auto max-w-3xl p-6 space-y-6">
      <h1 className="text-3xl font-bold">利用規約</h1>
      <p className="text-muted-foreground">
        本サービスは、入力された口コミテキストの傾向を参考情報として提示するものであり、
        事実認定・店舗/人物の評価・違法性判断等を行いません。最終的な判断は利用者の責任で行ってください。
      </p>
      <ul className="list-disc pl-6 text-muted-foreground space-y-2">
        <li>本サービスは正確性・完全性を保証しません。</li>
        <li>入力内容は利用者が適法に取得・利用できる範囲でご入力ください。</li>
        <li>当方は本サービス利用により生じたいかなる損害についても責任を負いません。</li>
      </ul>
    </main>
  );
}
