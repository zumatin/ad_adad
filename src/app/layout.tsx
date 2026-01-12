import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

// ✅ ここが重要（ui 配下）
import PwaRegister from "@/components/ui/pwa-register";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "口コミ健全度チェック",
  description:
    "Googleマップ口コミの偏り傾向を可視化。短文率・類似率などから参考スコアを提示します。",
  manifest: "/manifest.json",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}

        {/* PWA / Service Worker 登録（黙って実行） */}
        <PwaRegister />
      </body>
    </html>
  );
}
