"use client";

import { ReactNode, useEffect, useState } from "react";
import { ensureSeeded } from "@/lib/db/seed";
import { ToastProvider } from "@/components/ui/Toast";
import { startSyncLoop } from "@/lib/sync/flush";

export function AppProviders({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await ensureSeeded();
        const { db } = await import("@/lib/db");
        const { recomputePersonalRecordsForExercise } = await import(
          "@/lib/workout/prs"
        );
        const flag = await db.meta.get("prsBackfilledV1");
        if (!flag) {
          const exercises = await db.exercises.toArray();
          for (const exercise of exercises) {
            await recomputePersonalRecordsForExercise(exercise.id);
          }
          await db.meta.put({ key: "prsBackfilledV1", value: "1" });
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    return startSyncLoop();
  }, [ready]);

  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-gym-bg text-gym-muted">
        Loading IronPath…
      </div>
    );
  }

  return <ToastProvider>{children}</ToastProvider>;
}
