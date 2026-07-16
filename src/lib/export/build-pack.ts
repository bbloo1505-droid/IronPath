import JSZip from "jszip";
import { db } from "@/lib/db";
import { countsTowardWorkingVolume, setVolumeKg } from "@/lib/domain/types";
import { prTypeLabel } from "@/lib/domain/prs";

function csvEscape(value: unknown): string {
  if (value == null) return "";
  const s = String(value);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(csvEscape).join(",")];
  for (const row of rows) {
    lines.push(row.map(csvEscape).join(","));
  }
  return lines.join("\n");
}

function inRange(iso: string, start: string, end: string) {
  const day = iso.slice(0, 10);
  return day >= start && day <= end;
}

export type ExportOptions = {
  rangeStart: string;
  rangeEnd: string;
  includeJson: boolean;
  includePhotos: boolean;
  includeSummaryHtml: boolean;
};

export async function buildProgressReviewPack(options: ExportOptions): Promise<Blob> {
  const { rangeStart, rangeEnd } = options;
  const zip = new JSZip();

  const sessions = (await db.sessions.toArray()).filter(
    (s) =>
      s.status === "completed" &&
      inRange(s.endedAt ?? s.startedAt, rangeStart, rangeEnd),
  );
  sessions.sort((a, b) =>
    (a.endedAt ?? a.startedAt).localeCompare(b.endedAt ?? b.startedAt),
  );

  const workoutRows: unknown[][] = [];
  const setRows: unknown[][] = [];
  const readinessRows: unknown[][] = [];

  for (const session of sessions) {
    const exercises = await db.sessionExercises
      .where("sessionId")
      .equals(session.id)
      .sortBy("position");
    let volume = 0;
    let workingSets = 0;

    for (const se of exercises) {
      const sets = await db.sets.where("sessionExerciseId").equals(se.id).toArray();
      for (const set of sets) {
        if (set.isCompleted && countsTowardWorkingVolume(set.setType)) {
          workingSets += 1;
          if (set.loadKg != null && set.reps != null) {
            volume += setVolumeKg(set.loadKg, set.reps, se.loadMode);
          }
        }
        setRows.push([
          session.id,
          session.templateName,
          session.endedAt ?? session.startedAt,
          se.exerciseName,
          set.setIndex,
          set.setType,
          set.loadKg,
          set.reps,
          set.rir,
          set.isCompleted ? "yes" : "no",
          set.isTechnicalFailure ? "yes" : "no",
        ]);
      }
    }

    workoutRows.push([
      session.id,
      session.templateName,
      session.startedAt,
      session.endedAt ?? "",
      exercises.length,
      workingSets,
      Math.round(volume),
    ]);

    const readiness = await db.readiness.where("sessionId").equals(session.id).first();
    if (readiness) {
      readinessRows.push([
        session.id,
        session.endedAt ?? session.startedAt,
        readiness.sleep,
        readiness.energy,
        readiness.soreness,
        readiness.stress,
        readiness.note ?? "",
      ]);
    }
  }

  const weights = (await db.weights.toArray()).filter((w) =>
    inRange(w.weighedOn, rangeStart, rangeEnd),
  );
  const recommendations = (await db.recommendations.toArray()).filter((r) =>
    inRange(r.createdAt, rangeStart, rangeEnd),
  );
  const prs = await db.personalRecords.toArray();
  const exercises = await db.exercises.toArray();
  const program = await db.program.get("active");
  const templates = await db.templates.orderBy("sortIndex").toArray();

  zip.file(
    "workouts.csv",
    toCsv(
      [
        "session_id",
        "template",
        "started_at",
        "ended_at",
        "exercises",
        "working_sets",
        "volume_kg",
      ],
      workoutRows,
    ),
  );
  zip.file(
    "sets.csv",
    toCsv(
      [
        "session_id",
        "template",
        "date",
        "exercise",
        "set_index",
        "set_type",
        "load_kg",
        "reps",
        "rir",
        "completed",
        "technical_failure",
      ],
      setRows,
    ),
  );
  zip.file(
    "weekly_weights.csv",
    toCsv(
      ["date", "weight_kg"],
      weights
        .sort((a, b) => a.weighedOn.localeCompare(b.weighedOn))
        .map((w) => [w.weighedOn, w.weightKg]),
    ),
  );
  zip.file(
    "readiness.csv",
    toCsv(
      ["session_id", "date", "sleep", "energy", "soreness", "stress", "note"],
      readinessRows,
    ),
  );
  zip.file(
    "recommendations.csv",
    toCsv(
      [
        "date",
        "exercise",
        "action",
        "status",
        "proposed_load_kg",
        "confidence",
        "explanation",
      ],
      recommendations.map((r) => [
        r.createdAt,
        r.exerciseName,
        r.action,
        r.status,
        r.proposedLoadKg ?? "",
        r.confidence,
        r.explanation,
      ]),
    ),
  );
  zip.file(
    "personal_records.csv",
    toCsv(
      ["exercise", "type", "value", "load_kg", "reps", "achieved_at"],
      prs.map((p) => [
        p.exerciseName,
        p.recordType,
        p.value,
        p.loadKg ?? "",
        p.reps ?? "",
        p.achievedAt,
      ]),
    ),
  );
  zip.file(
    "exercises.csv",
    toCsv(
      ["id", "name", "equipment", "load_mode", "custom"],
      exercises.map((e) => [
        e.id,
        e.name,
        e.equipment,
        e.defaultLoadMode,
        e.isCustom ? "yes" : "no",
      ]),
    ),
  );
  zip.file(
    "program.csv",
    toCsv(
      ["name", "sequence", "cursor", "cutting_mode", "timezone", "goal_bf"],
      [
        [
          program?.name ?? "",
          (program?.sequence ?? []).join(" > "),
          program?.sequenceCursor ?? 0,
          program?.cuttingMode ? "yes" : "no",
          program?.timezone ?? "",
          program?.goalBodyFatPercent ?? 15,
        ],
      ],
    ),
  );
  zip.file(
    "templates.csv",
    toCsv(
      ["id", "slug", "name", "sort_index"],
      templates.map((t) => [t.id, t.slug, t.name, t.sortIndex]),
    ),
  );

  if (options.includeJson) {
    zip.file(
      "ironpath-export.json",
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          rangeStart,
          rangeEnd,
          program,
          templates,
          exercises,
          sessions,
          weights,
          recommendations,
          personalRecords: prs,
        },
        null,
        2,
      ),
    );
  }

  if (options.includeSummaryHtml) {
    const recentPrs = [...prs]
      .sort((a, b) => b.achievedAt.localeCompare(a.achievedAt))
      .slice(0, 12);
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>IronPath Progress Review</title>
<style>
  body { font-family: Georgia, serif; background:#0a1220; color:#e8eef7; margin:0; padding:32px; }
  h1 { color:#1687FF; margin-bottom:4px; }
  h2 { margin-top:28px; border-bottom:1px solid #1B2B3D; padding-bottom:6px; }
  .meta { color:#8aa0b8; margin-bottom:24px; }
  table { width:100%; border-collapse:collapse; margin-top:12px; font-size:14px; }
  th, td { text-align:left; padding:8px 6px; border-bottom:1px solid #1B2B3D; }
  th { color:#8aa0b8; font-weight:600; }
  .hint { margin-top:32px; color:#8aa0b8; font-size:13px; }
</style>
</head>
<body>
  <h1>IronPath</h1>
  <p class="meta">Progress Review Pack · ${rangeStart} → ${rangeEnd}</p>
  <h2>Summary</h2>
  <p>${sessions.length} completed workouts · ${weights.length} weigh-ins · ${recommendations.length} recommendations</p>
  <h2>Workouts</h2>
  <table>
    <thead><tr><th>Date</th><th>Workout</th><th>Working sets</th><th>Volume</th></tr></thead>
    <tbody>
      ${workoutRows
        .map(
          (r) =>
            `<tr><td>${String(r[3] || r[2]).slice(0, 10)}</td><td>${r[1]}</td><td>${r[5]}</td><td>${r[6]} kg</td></tr>`,
        )
        .join("")}
    </tbody>
  </table>
  <h2>Personal records</h2>
  <table>
    <thead><tr><th>Exercise</th><th>Type</th><th>Value</th><th>When</th></tr></thead>
    <tbody>
      ${recentPrs
        .map(
          (p) =>
            `<tr><td>${p.exerciseName}</td><td>${prTypeLabel(p.recordType)}</td><td>${p.value}${
              p.recordType === "best_load" || p.recordType === "est_1rm"
                ? " kg"
                : p.recordType === "best_volume_session"
                  ? " kg"
                  : ""
            }</td><td>${p.achievedAt.slice(0, 10)}</td></tr>`,
        )
        .join("")}
    </tbody>
  </table>
  <p class="hint">Tip: open this file in a browser and use Print → Save as PDF for a printable summary. CSV sheets open in Excel.</p>
</body>
</html>`;
    zip.file("summary.html", html);
  }

  if (options.includePhotos) {
    const photoSets = (await db.photoSets.toArray()).filter((s) =>
      inRange(s.takenOn, rangeStart, rangeEnd),
    );
    for (const set of photoSets) {
      const photos = await db.photos.where("photoSetId").equals(set.id).toArray();
      for (const photo of photos) {
        zip.file(
          `photos/${set.takenOn}/${photo.pose}.jpg`,
          await photo.blob.arrayBuffer(),
        );
      }
    }
  }

  return zip.generateAsync({ type: "blob" });
}
