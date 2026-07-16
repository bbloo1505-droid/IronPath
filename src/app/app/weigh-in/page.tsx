"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { db, enqueueMutation } from "@/lib/db";
import { useToast } from "@/components/ui/Toast";

export default function WeighInPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [weight, setWeight] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const recent = useLiveQuery(() =>
    db.weights.orderBy("weighedOn").reverse().limit(8).toArray(),
  );

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const weightKg = Number(weight);
    if (!Number.isFinite(weightKg) || weightKg < 30 || weightKg > 250) {
      toast("Enter a valid weight in kg", "error");
      return;
    }
    setBusy(true);
    try {
      const existing = await db.weights.where("weighedOn").equals(date).first();
      const id = existing?.id ?? crypto.randomUUID();
      const row = {
        id,
        clientId: existing?.clientId ?? id,
        weighedOn: date,
        weightKg,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
        syncStatus: "pending" as const,
      };
      await db.weights.put(row);
      await enqueueMutation("body_weight_entry", row.clientId, "upsert", row);
      toast("Weight saved", "success");
      router.push("/app/progress");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-5">
      <div>
        <p className="text-sm text-gym-muted">Weekly check-in</p>
        <h1 className="text-2xl font-semibold">Log body weight</h1>
        <p className="mt-1 text-sm text-gym-muted">Kilograms only — no tape measurements.</p>
      </div>
      <Card>
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm text-gym-muted">Date</label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm text-gym-muted">Weight (kg)</label>
            <Input
              inputMode="decimal"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder={recent?.[0] ? String(recent[0].weightKg) : "78.0"}
            />
          </div>
          <Button type="submit" className="w-full" disabled={busy} size="lg">
            Save
          </Button>
        </form>
      </Card>

      {(recent ?? []).length > 0 && (
        <Card>
          <h2 className="mb-3 font-medium">Recent weigh-ins</h2>
          <ul className="space-y-2 text-sm">
            {(recent ?? []).map((w) => (
              <li
                key={w.id}
                className="flex justify-between border-b border-gym-border/50 py-2 last:border-0"
              >
                <span className="text-gym-muted">{w.weighedOn}</span>
                <span className="font-medium">{w.weightKg.toFixed(1)} kg</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
