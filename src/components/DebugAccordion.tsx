"use client";

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Result = { metrics: Record<string, any> } | null;

export default function DebugAccordion({ result }: { result: Result }) {
  return (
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
  );
}
