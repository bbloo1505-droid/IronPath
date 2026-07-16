# IronPath Evolt Parser Plan

## Scope

Version one supports **only** the Evolt 360 PDF layout represented by fixtures:

| File | Scan ID (filename) | Taken at (local) | Weight | BF% |
|------|--------------------|------------------|--------|-----|
| `fixtures/evolt/14320914.pdf` | 14320914 | 2026-05-19 01:29 | 78.6 kg | 22.5% |
| `fixtures/evolt/15257566.pdf` | 15257566 | 2026-07-14 10:38 | 78.0 kg | 22.4% |

Template marker on page 2: **`v3a_5`**.  
Parser id: **`evolt_v3a5_v1`**.

Interface must be replaceable for future providers (DEXA, InBody, later Evolt templates).

---

## 1. Parser interface

```ts
interface BodyScanParser {
  readonly id: string;
  canParse(rawText: string, meta: { pageCount: number }): boolean;
  parse(input: {
    rawText: string;
    pageTexts: string[];
    filename?: string;
    sha256: string;
  }): ParseResult;
}

type ParseResult =
  | { ok: true; scan: NormalizedBodyScan; confidence: "high" | "medium" }
  | { ok: false; code: ParseErrorCode; message: string };
```

`NormalizedBodyScan` matches `body_scans` + `body_scan_segments` columns (see `DATABASE_SCHEMA.md`).

---

## 2. Text extraction strategy

1. Prefer server-side text extraction (`pdfjs-dist` / `unpdf` / `pdf-parse`).
2. Extract **per page**; use **page 1 only** for metrics; page 2 is glossary/disclaimer (`YOUR EVOLT 360 STATS EXPLAINED`).
3. Normalise whitespace: `\t` → space; collapse multiple spaces; keep newlines for block detection.
4. Store full raw text on the scan row for reprocessing when parser version bumps.

### Critical reality

Extracted text is **not** label-adjacent. Labels (numbered 1–24) appear first; numeric values appear later in a dense **value block**.  
**Do not** implement naïve `LEAN BODY MASS\s+([\d.]+)` as the primary strategy — it will fail or mis-assign.

Primary strategy: **positional value-block parser** validated against both fixtures.

---

## 3. Format detection (`canParse`)

Require all of:

- Page count ≥ 1 (typically 2)
- Text contains `evolt360` or `VOLT 360 BODY SCAN` / `YOUR` + `BODY SCAN`
- Numbered labels present: `1. LEAN BODY MASS`, `10. TOTAL BODY FAT`, `19. ABDOMINAL CIRCUMFERENCE`
- Prefer presence of `v3a_5` on page 2 (if page 2 missing, still attempt if page 1 value block matches)

Reject otherwise with `INVALID_FORMAT`.

---

## 4. Identity header parsing

From page-1 value region (observed pattern):

```
19-05-2026 01:29   Ben
176 cm   78.6 kg   25   Male
```

Regex sketches:

- Datetime: `/(\d{2}-\d{2}-\d{4})\s+(\d{2}:\d{2})/`
- Height: `/(\d{2,3}(?:\.\d)?)\s*cm/`
- Weight: `/(\d{2,3}(?:\.\d)?)\s*kg/`
- Gender: `/\b(Male|Female)\b/i`
- Age: integer near gender/weight line

Interpret datetime in profile timezone default `Australia/Brisbane` unless PDF offset known (fixtures have no TZ; store as local +10).

---

## 5. Composition value-block mapping

After identity lines, fixtures show ordered metrics (status words Optimal/High/Balanced and bracket ranges interleave). Parser should:

1. Tokenise numbers and statuses in scan order.
2. Apply a **fixed field sequence** confirmed by golden fixtures.

### Observed mapping (May + July scans)

Approximate order after identity:

| Order cue | Field | Example (Jul) |
|-----------|-------|----------------|
| LBM | lean_mass_kg | 60.5 |
| Fat mass | fat_mass_kg | 17.5 |
| Visceral level | visceral_fat_level | 8 |
| SMM | skeletal_muscle_mass_kg | 33.5 |
| Subcutaneous kg + % | subcutaneous_fat_mass_kg (+ optional %) | 15.2 |
| ICF kg + % | intracellular_fluid_kg | 29.1 |
| Protein | protein_kg | 12.4 |
| Visceral fat mass + % | visceral_fat_mass_kg | 2.3 |
| ECF | extracellular_fluid_kg | 14.4 |
| Mineral | mineral_kg | 4.6 |
| Visceral area | visceral_fat_area_cm2 | 71 |
| BMR | bmr_kcal | 1676 |
| TBW | total_body_water_kg | 43.5 |
| Body fat % | body_fat_percent | 22.4 |
| TEE | tee_kcal | 2581 |
| Bio age | bio_age | 26 |
| BWI | bwi_score | 7.7 |

**BWI quirk:** text may appear as `7.710` (concatenation of `7.7` and max `10`). Normalise with `/(\d\.\d)\s*10\b/` or if value ∈ [0,10] with three decimals ending in 0, treat as `X.Y`.

Implementation approach:

- Strip bracket ranges `[...]` before numeric pass, **or** ignore tokens inside brackets.
- Strip status words.
- Walk remaining floats with a state machine keyed by expected field list.
- Cross-check: `lean_mass_kg + fat_mass_kg ≈ weight_kg` (±2%).

---

## 6. Segmental data extraction

Labels: RIGHT ARM, LEFT ARM, TORSO, RIGHT LEG, LEFT LEG — each with lean + fat.

Observed pattern (pairs of `value / status [range]`):

Regions in reading order may be: right arm lean/fat, left arm lean/fat, torso lean/fat, right leg lean/fat, left leg lean/fat — **confirm against both goldens** when implementing; adjust order if needed.

Also parse body balance flags (BALANCED/UNBALANCED) if present; store in `nutrition` or `raw` metadata optional — not required for v1 charts.

---

## 7. Circumference and WHR

- Abdominal: `/(\d{2,3}(?:\.\d)?)\s*cm/` near `ABDOMINAL` or after segmental block (fixtures: `89.3 cm`, `89.6 cm`).
- WHR: `/(\d\.\d{2})\s*\/\s*Optimal/` or standalone `0.81`.

---

## 8. Nutrition values (store only)

Capture calorie/macro ranges if present, e.g. `1876 - 1976`, protein/carb/fat gram ranges. Store in `body_scans.nutrition` JSONB.  
**Never display** in IronPath UI (product non-goal).

---

## 9. Required fields for auto-save

Must all be present with high confidence:

- scan_taken_at  
- weight_kg  
- body_fat_percent  
- lean_mass_kg  
- fat_mass_kg  
- skeletal_muscle_mass_kg  
- visceral_fat_level  
- abdominal_circumference_cm  

If any missing → `MISSING_REQUIRED_FIELDS` (do not save).

Medium confidence (optional fields missing like mineral, BWI): still auto-save if required OK; flag `confidence: medium`.

---

## 10. Validation rules (impossible values)

Reject with `IMPOSSIBLE_VALUES` if any:

| Check | Rule |
|-------|------|
| weight_kg | 30–250 |
| body_fat_percent | 2–60 |
| height_cm | 120–230 |
| visceral_fat_level | 1–20 |
| lean + fat vs weight | abs((lean+fat) - weight) ≤ 2.0 kg |
| abdominal_circumference_cm | 40–200 |
| bwi_score | 0–10 |
| bio_age | 10–100 |

---

## 11. Duplicate detection

1. SHA-256 of PDF bytes → UNIQUE(profile_id, content_sha256).
2. Fallback: UNIQUE(profile_id, scan_taken_at, weight_kg).
3. Filename scan id (e.g. `15257566`) stored in `source_filename` for support; not sole uniqueness key.

On duplicate → `DUPLICATE_SCAN` with existing scan id.

---

## 12. Parser versioning

| Version | Notes |
|---------|-------|
| `evolt_v3a5_v1` | Initial positional parser for fixtures |
| `evolt_v3a5_v2+` | Fixes without changing template detection |

Reprocess path: admin/settings “Reparse scans” using stored `raw_text` + original PDF.

When Evolt changes template (new marker ≠ `v3a_5`): new parser class; `canParse` false for old parser.

---

## 13. Failure handling

| Code | User message |
|------|----------------|
| INVALID_FORMAT | “This doesn’t look like an Evolt 360 scan PDF.” |
| MISSING_REQUIRED_FIELDS | “We couldn’t read all required metrics. Try another export or photo of the PDF.” |
| PARSE_FAILED | “Extraction failed. The file wasn’t saved.” |
| IMPOSSIBLE_VALUES | “Values look invalid. The file wasn’t saved.” |
| DUPLICATE_SCAN | “This scan is already in IronPath.” |

No silent save. No review UI on success.

---

## 14. Automated test fixtures

Location: `fixtures/evolt/`

| Artifact | Purpose |
|----------|---------|
| `14320914.pdf` | Real PDF |
| `15257566.pdf` | Real PDF |
| `14320914.expected.json` | Golden normalised scan |
| `15257566.expected.json` | Golden normalised scan |
| `not-evolt.pdf` (generate tiny) | Negative format test |

Tests:

1. `canParse` true for both; false for random PDF.
2. `parse` deep-equals golden (numeric tolerance 0.05).
3. Duplicate hash detection.
4. Sanity validation rejects mutated impossible BF%.

---

## 15. Manual fallback (later versions)

If parser fails on a new Evolt layout:

1. Keep upload in quarantine storage (optional).
2. Show “Manual entry” form with required fields only (future phase — **not v1** unless urgently needed).
3. Prefer shipping a new parser version quickly using a new fixture PDF.

---

## 16. Golden expected values

### 15257566 (2026-07-14) — aligns with asset pack sample

See `fixtures/evolt/15257566.expected.json`.

### 14320914 (2026-05-19)

See `fixtures/evolt/14320914.expected.json`.

Key deltas May → Jul: weight 78.6→78.0, BF% 22.5→22.4, lean 60.9→60.5, SMM 33.8→33.5, ab circ 89.6→89.3.
