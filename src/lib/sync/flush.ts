import { db } from "@/lib/db";

export type SyncFlushResult = {
  ok: boolean;
  configured: boolean;
  flushed: number;
  failed: number;
  error?: string;
};

export async function flushMutationQueue(): Promise<SyncFlushResult> {
  const pending = await db.mutationQueue.orderBy("createdAt").toArray();
  if (pending.length === 0) {
    return { ok: true, configured: true, flushed: 0, failed: 0 };
  }

  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mutations: pending.map((m) => ({
          id: m.id,
          entity: m.entity,
          clientId: m.clientId,
          op: m.op,
          payload: m.payload,
          createdAt: m.createdAt,
        })),
      }),
    });

    if (res.status === 503) {
      return {
        ok: false,
        configured: false,
        flushed: 0,
        failed: pending.length,
        error: "Supabase not configured",
      };
    }

    if (res.status === 401) {
      return {
        ok: false,
        configured: true,
        flushed: 0,
        failed: pending.length,
        error: "Unauthorized — unlock with cloud PIN",
      };
    }

    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      return {
        ok: false,
        configured: true,
        flushed: 0,
        failed: pending.length,
        error: body.error ?? `HTTP ${res.status}`,
      };
    }

    const body = (await res.json()) as {
      results: { id: string; ok: boolean; error?: string }[];
    };

    let flushed = 0;
    let failed = 0;
    for (const result of body.results) {
      if (result.ok) {
        await db.mutationQueue.delete(result.id);
        flushed += 1;
      } else {
        failed += 1;
        const row = await db.mutationQueue.get(result.id);
        if (row) {
          await db.mutationQueue.put({
            ...row,
            attempts: row.attempts + 1,
            lastError: result.error,
          });
        }
      }
    }

    // Mark completed sets synced when their mutations cleared
    const remaining = new Set(
      (await db.mutationQueue.toArray())
        .filter((m) => m.entity === "workout_set")
        .map((m) => m.clientId),
    );
    const sets = await db.sets.toArray();
    for (const set of sets) {
      if (set.isCompleted && !remaining.has(set.clientId) && set.syncStatus !== "synced") {
        await db.sets.put({ ...set, syncStatus: "synced" });
      }
    }

    await db.meta.put({
      key: "lastSyncAt",
      value: new Date().toISOString(),
    });
    await db.meta.put({
      key: "syncState",
      value: failed > 0 ? "error" : "synced",
    });

    return { ok: failed === 0, configured: true, flushed, failed };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      flushed: 0,
      failed: pending.length,
      error: err instanceof Error ? err.message : "Network error",
    };
  }
}

export function startSyncLoop() {
  if (typeof window === "undefined") return () => undefined;

  const run = () => {
    void flushMutationQueue();
  };

  run();
  const interval = window.setInterval(run, 15000);
  const onOnline = () => run();
  window.addEventListener("online", onOnline);

  return () => {
    window.clearInterval(interval);
    window.removeEventListener("online", onOnline);
  };
}
