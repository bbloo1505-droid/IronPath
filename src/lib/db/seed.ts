import defaultProgram from "../../../data/default-program.json";
import { db } from "./index";
import type { LoadMode } from "@/lib/domain/types";
import { slugify } from "@/lib/domain/types";

type ProgramJson = typeof defaultProgram;

function inferLoadMode(
  name: string,
  explicit?: string,
): LoadMode {
  if (explicit === "assistance") return "assistance";
  const n = name.toLowerCase();
  if (n.includes("dumbbell") || n.includes("db ")) return "per_dumbbell";
  if (n.includes("barbell") || (n.includes("squat") && n.includes("back")))
    return "total";
  if (n.includes("assisted")) return "assistance";
  return "total";
}

function inferEquipment(name: string, loadMode: LoadMode): string {
  const n = name.toLowerCase();
  if (loadMode === "assistance") return "assisted";
  if (n.includes("dumbbell")) return "dumbbell";
  if (n.includes("barbell")) return "barbell";
  if (n.includes("cable")) return "cable";
  if (n.includes("machine") || n.includes("pec deck") || n.includes("hack"))
    return "machine";
  return "other";
}

export async function ensureSeeded() {
  const seeded = await db.meta.get("seeded");
  if (seeded?.value === "true") return;

  const programJson = defaultProgram as ProgramJson;
  const exerciseIds = new Map<string, string>();

  for (const workout of programJson.workouts) {
    for (const ex of workout.exercises) {
      const slug = slugify(ex.name);
      if (exerciseIds.has(slug)) continue;
      const id = crypto.randomUUID();
      const loadMode = inferLoadMode(ex.name, (ex as { loadMode?: string }).loadMode);
      exerciseIds.set(slug, id);
      await db.exercises.put({
        id,
        name: ex.name,
        slug,
        equipment: inferEquipment(ex.name, loadMode),
        defaultLoadMode: loadMode,
        isCustom: false,
      });
    }
  }

  for (const [index, workout] of programJson.workouts.entries()) {
    const templateId = workout.id;
    await db.templates.put({
      id: templateId,
      slug: workout.id,
      name: workout.name,
      sortIndex: index,
    });

    for (const [position, ex] of workout.exercises.entries()) {
      const slug = slugify(ex.name);
      const exerciseId = exerciseIds.get(slug)!;
      const loadMode = inferLoadMode(ex.name, (ex as { loadMode?: string }).loadMode);
      await db.templateExercises.put({
        id: crypto.randomUUID(),
        templateId,
        exerciseId,
        position,
        targetSets: ex.sets,
        repsMin: ex.reps[0],
        repsMax: ex.reps[1],
        rirStart: ex.rir[0],
        rirEnd: ex.rir[1],
        restSec: ex.restSec,
        loadMode,
      });
    }
  }

  await db.program.put({
    id: "active",
    name: programJson.name,
    scheduleMode: "rotation",
    sequence: [...programJson.sequence],
    sequenceCursor: 0,
    cuttingMode: false,
    timezone: "Australia/Brisbane",
    goalBodyFatPercent: 15,
  });

  await db.meta.put({ key: "seeded", value: "true" });
  await db.meta.put({ key: "syncState", value: "synced" });
}
