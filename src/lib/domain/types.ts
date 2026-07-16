export type LoadMode = "total" | "per_dumbbell" | "assistance";
export type SetType = "warm_up" | "working" | "drop" | "failure";

export type RecAction =
  | "add_reps"
  | "increase_load"
  | "hold_load"
  | "reduce_load"
  | "reduce_volume"
  | "deload"
  | "maintain_cutting"
  | "improve_technique";

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function effectiveLoad(loadKg: number, loadMode: LoadMode): number {
  if (loadMode === "assistance") return -loadKg;
  return loadKg;
}

/** Session volume contribution. Warm-ups excluded by caller. */
export function setVolumeKg(
  loadKg: number,
  reps: number,
  loadMode: LoadMode,
): number {
  if (loadMode === "per_dumbbell") return loadKg * 2 * reps;
  if (loadMode === "assistance") return loadKg * reps;
  return loadKg * reps;
}

export function epley1Rm(loadKg: number, reps: number): number {
  if (reps <= 0) return 0;
  if (reps === 1) return loadKg;
  return loadKg * (1 + reps / 30);
}

export function isProgressionSet(setType: SetType): boolean {
  return setType === "working" || setType === "failure";
}

export function countsTowardWorkingVolume(setType: SetType): boolean {
  return setType === "working" || setType === "drop" || setType === "failure";
}

export function countsTowardPr(setType: SetType): boolean {
  return setType === "working" || setType === "failure";
}

export function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function formatRest(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}
