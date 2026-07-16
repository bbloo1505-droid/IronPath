"use client";

import { Suspense } from "react";
import StartWorkoutPage from "./StartWorkoutClient";

export default function Page() {
  return (
    <Suspense fallback={<p className="text-gym-muted">Loading…</p>}>
      <StartWorkoutPage />
    </Suspense>
  );
}
