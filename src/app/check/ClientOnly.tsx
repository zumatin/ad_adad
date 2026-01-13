"use client";

import dynamic from "next/dynamic";

const ClientCheckPage = dynamic(() => import("./ClientCheckPage"), {
  ssr: false,
});

export default function ClientOnly() {
  return <ClientCheckPage />;
}
