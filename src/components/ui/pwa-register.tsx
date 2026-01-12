"use client";

import { useEffect } from "react";

export default function PwaRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;

    // iOS SafariでもOK（ただし挙動はiOS依存）
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  return null;
}
