"use client";

import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { Card } from "@/components/ui/Card";
import { db } from "@/lib/db";

export default function ExercisesPage() {
  const exercises = useLiveQuery(() => db.exercises.orderBy("name").toArray());

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-gym-muted">Exercises</p>
        <h1 className="text-2xl font-semibold">Library</h1>
      </div>
      <div className="space-y-2">
        {(exercises ?? []).map((ex) => (
          <Card key={ex.id} className="flex items-center justify-between gap-3 py-3">
            <div>
              <p className="font-medium">{ex.name}</p>
              <p className="text-sm text-gym-muted">
                {ex.equipment} · {ex.defaultLoadMode.replace("_", " ")}
              </p>
            </div>
            <Link href={`/app/exercises/${ex.id}`} className="text-sm text-gym-blue">
              Progress
            </Link>
          </Card>
        ))}
      </div>
    </div>
  );
}
