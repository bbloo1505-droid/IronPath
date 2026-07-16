"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Brain, Moon, PersonStanding, Zap } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { startWorkout } from "@/lib/workout/session";
import { useToast } from "@/components/ui/Toast";

const scales = [
  { key: "sleep", label: "Sleep", icon: Moon },
  { key: "energy", label: "Energy", icon: Zap },
  { key: "soreness", label: "Soreness", icon: PersonStanding },
  { key: "stress", label: "Stress", icon: Brain },
] as const;

type Scores = Record<(typeof scales)[number]["key"], number>;

export default function StartWorkoutClient() {
  const router = useRouter();
  const params = useSearchParams();
  const templateId = params.get("template") ?? "upper-a";
  const { toast } = useToast();
  const [scores, setScores] = useState<Scores>({
    sleep: 3,
    energy: 3,
    soreness: 3,
    stress: 3,
  });
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const title = useMemo(() => templateId.replace(/-/g, " ").toUpperCase(), [templateId]);

  async function begin(withReadiness: boolean) {
    setBusy(true);
    try {
      await startWorkout({
        templateId,
        readiness: withReadiness
          ? { ...scores, note: note.trim() || undefined }
          : undefined,
      });
      router.push("/app/workouts/active");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not start workout", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <p className="text-sm text-gym-muted">Pre-workout</p>
        <h1 className="text-2xl font-semibold">Readiness check-in</h1>
        <p className="mt-1 text-sm text-gym-muted">
          Starting {title}. Ratings never block training.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {scales.map(({ key, label, icon: Icon }) => (
          <Card key={key}>
            <div className="mb-3 flex items-center gap-2">
              <Icon size={18} className="text-gym-blue" strokeWidth={1.75} />
              <h2 className="font-medium">{label}</h2>
              <span className="ml-auto text-lg font-semibold text-gym-blue">
                {scores[key]}
              </span>
            </div>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setScores((s) => ({ ...s, [key]: n }))}
                  className={`focus-ring min-h-11 flex-1 rounded-control border text-sm font-medium transition ${
                    scores[key] === n
                      ? "border-gym-blue bg-gym-blue/15 text-gym-blue"
                      : "border-gym-border text-gym-muted hover:border-gym-borderStrong"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </Card>
        ))}
      </div>

      <Card>
        <label className="mb-2 block text-sm text-gym-muted">Optional note</label>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          className="focus-ring w-full rounded-control border border-gym-border bg-gym-surface2 px-3 py-2 text-sm text-gym-text outline-none"
          placeholder="Anything affecting today’s session?"
        />
      </Card>

      <div className="flex flex-wrap gap-3">
        <Button size="lg" disabled={busy} onClick={() => begin(true)}>
          Save & start
        </Button>
        <Button
          size="lg"
          variant="secondary"
          disabled={busy}
          onClick={() => begin(false)}
        >
          Skip check-in
        </Button>
      </div>
    </div>
  );
}
