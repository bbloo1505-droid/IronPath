"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { db } from "@/lib/db";
import { useToast } from "@/components/ui/Toast";
import { flushMutationQueue } from "@/lib/sync/flush";
import { useState } from "react";

export default function SettingsPage() {
  const { toast } = useToast();
  const program = useLiveQuery(() => db.program.get("active"));
  const queueCount = useLiveQuery(() => db.mutationQueue.count());
  const lastSync = useLiveQuery(() => db.meta.get("lastSyncAt"));
  const [syncing, setSyncing] = useState(false);

  async function toggleCutting() {
    if (!program) return;
    await db.program.put({ ...program, cuttingMode: !program.cuttingMode });
    toast(program.cuttingMode ? "Cutting mode off" : "Cutting mode on", "success");
  }

  async function lock() {
    localStorage.removeItem("ironpath_remember");
    try {
      await fetch("/api/auth/pin", { method: "DELETE" });
    } catch {
      // ignore
    }
    toast("Device locked", "info");
    window.location.assign("/app");
  }

  async function syncNow() {
    setSyncing(true);
    try {
      const result = await flushMutationQueue();
      if (!result.configured) {
        toast("Add Supabase keys to .env.local first", "error");
      } else if (!result.ok) {
        toast(result.error ?? "Sync failed", "error");
      } else {
        toast(
          result.flushed === 0 ? "Already up to date" : `Synced ${result.flushed} changes`,
          "success",
        );
      }
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div>
        <p className="text-sm text-gym-muted">Settings</p>
        <h1 className="text-2xl font-semibold">Owner controls</h1>
      </div>

      <Card className="space-y-3">
        <h2 className="font-medium">Training</h2>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm">Cutting mode</p>
            <p className="text-xs text-gym-muted">
              Biases recommendations toward maintain / hold load
            </p>
          </div>
          <Button variant={program?.cuttingMode ? "primary" : "secondary"} onClick={toggleCutting}>
            {program?.cuttingMode ? "On" : "Off"}
          </Button>
        </div>
        <p className="text-sm text-gym-muted">
          Timezone: {program?.timezone ?? "Australia/Brisbane"}
        </p>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-medium">Cloud sync</h2>
        <p className="text-sm text-gym-muted">
          Pending mutations: {queueCount ?? 0}
          {lastSync?.value ? ` · Last sync ${new Date(lastSync.value).toLocaleString()}` : ""}
        </p>
        <p className="text-xs text-gym-dim">
          Project{" "}
          <a
            className="text-gym-blue"
            href="https://supabase.com/dashboard/project/aznuixxleasapabqwxej"
            target="_blank"
            rel="noreferrer"
          >
            aznuixxleasapabqwxej
          </a>
          . See docs/SUPABASE_SETUP.md.
        </p>
        <Button variant="secondary" onClick={syncNow} disabled={syncing}>
          {syncing ? "Syncing…" : "Sync now"}
        </Button>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-medium">Security</h2>
        <p className="text-sm text-gym-muted">
          With Supabase configured, the PIN is hashed with scrypt on the server and a session
          cookie is issued. Local IndexedDB still keeps an unlock marker for offline use. PIN is a
          convenience gate — not bank-grade auth.
        </p>
        <Button variant="secondary" onClick={lock}>
          Lock this device
        </Button>
      </Card>
    </div>
  );
}
