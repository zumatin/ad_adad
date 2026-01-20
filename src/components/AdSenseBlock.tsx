"use client";

import Script from "next/script";

/**
 * AdSense枠（安全にフェイルする）
 *
 * 使い方：
 * 1) .env.local に以下を設定
 *    NEXT_PUBLIC_ADSENSE_CLIENT=ca-pub-xxxxxxxxxxxxxxxx
 *    NEXT_PUBLIC_ADSENSE_SLOT=1234567890
 *
 * 2) 本番では自動的に広告表示を試みます。
 *    値が未設定のときは「スポンサー枠（準備中）」を表示するだけで、画面は崩れません。
 */

declare global {
  interface Window {
    adsbygoogle?: any[];
  }
}

export default function AdSenseBlock({ className = "" }: { className?: string }) {
  const client = process.env.NEXT_PUBLIC_ADSENSE_CLIENT || "";
  const slot = process.env.NEXT_PUBLIC_ADSENSE_SLOT || "";

  const enabled = !!client && !!slot;

  return (
    <div className={className}>
      <div className="rounded-2xl border bg-card/60 backdrop-blur p-4">
        <div className="flex items-center justify-between">
          <div className="text-[11px] text-muted-foreground">スポンサー</div>
          {!enabled && <div className="text-[11px] text-muted-foreground">（広告枠：準備中）</div>}
        </div>

        {enabled ? (
          <>
            <Script
              id="adsbygoogle-js"
              async
              strategy="afterInteractive"
              src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`}
              crossOrigin="anonymous"
            />

            <ins
              className="adsbygoogle"
              style={{ display: "block" }}
              data-ad-client={client}
              data-ad-slot={slot}
              data-ad-format="auto"
              data-full-width-responsive="true"
            />

            <Script
              id="adsbygoogle-push"
              strategy="afterInteractive"
              dangerouslySetInnerHTML={{
                __html: `
                  try {
                    (window.adsbygoogle = window.adsbygoogle || []).push({});
                  } catch (e) {
                    // noop
                  }
                `,
              }}
            />
          </>
        ) : (
          <div className="mt-3 h-20 rounded-xl bg-muted/40 flex items-center justify-center text-xs text-muted-foreground">
            ここに広告が表示されます（AdSense設定後）
          </div>
        )}
      </div>
    </div>
  );
}
