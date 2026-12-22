"use client";

import { useEffect, useState } from "react";

export function EstimateAge({ staleAfter }: { staleAfter: number }) {
  const [expired, setExpired] = useState<number>();
  useEffect(() => {
    if (!Number.isFinite(staleAfter)) return;
    const timer = window.setTimeout(
      () => setExpired(staleAfter),
      Math.max(0, staleAfter - Date.now() + 1),
    );
    return () => window.clearTimeout(timer);
  }, [staleAfter]);
  return expired === staleAfter ? <small> · Older than 2 hours</small> : null;
}
