"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    // Preserve any query parameters (like ?group=CODE) when redirecting,
    // so that joining via QR code on another device lands in the same group.
    if (typeof window !== "undefined") {
      const search = window.location.search || "";
      router.replace(`/payment-splitter${search}`);
    } else {
      router.replace("/payment-splitter");
    }
  }, [router]);

  return null;
}
