"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function AutoRefresh({
  date,
  latestUpdatedAt,
  intervalSeconds = 60,
}: {
  date: string;
  latestUpdatedAt: string | null;
  intervalSeconds?: number;
}) {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch(`/api/checklist/refresh?date=${encodeURIComponent(date)}`, { cache: "no-store" });
        if (!response.ok) {
          console.warn("Checklist refresh check failed.", response.status);
          return;
        }
        const payload = await response.json() as { latestUpdatedAt?: string | null };
        if (active && payload.latestUpdatedAt !== latestUpdatedAt) {
          router.refresh();
        }
      } catch (error) {
        console.warn("Checklist refresh check failed.", error);
      }
    };
    const timer = window.setInterval(poll, intervalSeconds * 1000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [date, intervalSeconds, latestUpdatedAt, router]);

  return null;
}
