"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Cloud, CloudOff, RefreshCw } from "lucide-react";
import { db } from "@/lib/db";
import { flushMutationQueue } from "@/lib/sync/flush";
import { useState } from "react";

export function SyncStatusChip() {
  const queueCount = useLiveQuery(() => db.mutationQueue.count(), []) ?? 0;
  const syncState = useLiveQuery(() => db.meta.get("syncState"), []);
  const [busy, setBusy] = useState(false);

  const state = syncState?.value ?? "synced";
  const pending = queueCount > 0;

  async function retry() {
    setBusy(true);
    try {
      await flushMutationQueue();
    } finally {
      setBusy(false);
    }
  }

  if (pending || state === "error") {
    return (
      <button
        type="button"
        onClick={retry}
        className="focus-ring inline-flex items-center gap-1.5 rounded-control border border-gym-amber/40 bg-gym-amber/10 px-2.5 py-1 text-xs text-gym-amber"
        title="Retry sync"
      >
        {busy ? <RefreshCw size={14} className="animate-spin" /> : <CloudOff size={14} />}
        {pending ? `Saved offline (${queueCount})` : "Sync error"}
      </button>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-gym-muted">
      <Cloud size={14} className="text-gym-green" />
      Synced
    </span>
  );
}
