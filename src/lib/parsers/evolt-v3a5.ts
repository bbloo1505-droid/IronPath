import {
  BodyScanParser,
  EVOLT_PARSER_VERSION,
  NormalizedBodyScan,
  ParseResult,
} from "./types";

function stripBrackets(input: string): string {
  return input.replace(/\[[^\]]*\]/g, " ");
}

function near(a: number, b: number, tol: number) {
  return Math.abs(a - b) <= tol;
}

function validate(scan: NormalizedBodyScan): ParseResult | null {
  if (scan.weightKg < 30 || scan.weightKg > 250) {
    return { ok: false, code: "IMPOSSIBLE_VALUES", message: "Weight out of range" };
  }
  if (scan.bodyFatPercent < 2 || scan.bodyFatPercent > 60) {
    return {
      ok: false,
      code: "IMPOSSIBLE_VALUES",
      message: "Body-fat % out of range",
    };
  }
  if (scan.heightCm < 120 || scan.heightCm > 230) {
    return { ok: false, code: "IMPOSSIBLE_VALUES", message: "Height out of range" };
  }
  if (scan.visceralFatLevel < 1 || scan.visceralFatLevel > 20) {
    return {
      ok: false,
      code: "IMPOSSIBLE_VALUES",
      message: "Visceral fat level out of range",
    };
  }
  if (
    !near(scan.leanMassKg + scan.fatMassKg, scan.weightKg, 2.0)
  ) {
    return {
      ok: false,
      code: "IMPOSSIBLE_VALUES",
      message: "Lean + fat mass does not match weight",
    };
  }
  if (
    scan.abdominalCircumferenceCm < 40 ||
    scan.abdominalCircumferenceCm > 200
  ) {
    return {
      ok: false,
      code: "IMPOSSIBLE_VALUES",
      message: "Abdominal circumference out of range",
    };
  }
  return null;
}

/**
 * Evolt 360 template v3a_5 positional parser.
 * Values appear in a dense block after labels (not label-adjacent).
 */
export const evoltV3a5Parser: BodyScanParser = {
  id: EVOLT_PARSER_VERSION,

  canParse(rawText, meta) {
    if (meta.pageCount < 1) return false;
    const t = rawText.toLowerCase();
    const hasBrand =
      t.includes("evolt360") ||
      t.includes("volt 360 body scan") ||
      (t.includes("your") && t.includes("body scan"));
    const hasLabels =
      t.includes("1. lean body mass") &&
      t.includes("10. total body fat") &&
      t.includes("19. abdominal circumference");
    return hasBrand && hasLabels;
  },

  parse({ rawText, pageTexts, filename }): ParseResult {
    try {
      const page1 = pageTexts[0] ?? rawText;
      if (!this.canParse(rawText, { pageCount: pageTexts.length || 1 })) {
        return {
          ok: false,
          code: "INVALID_FORMAT",
          message: "This doesn’t look like an Evolt 360 scan PDF.",
        };
      }

      // Dense value region starts at the scan datetime
      const header = page1.match(
        /(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2})([A-Za-z]+)(\d+(?:\.\d+)?)\s*cm(\d+(?:\.\d+)?)\s*kg(\d+)(Male|Female)/i,
      );
      if (!header) {
        return {
          ok: false,
          code: "MISSING_REQUIRED_FIELDS",
          message: "Could not read scan date, height, weight, or gender.",
        };
      }

      const [, dd, mm, yyyy, hh, min, name, heightCm, weightKg, age, gender] =
        header;
      const scanTakenAt = `${yyyy}-${mm}-${dd}T${hh}:${min}:00+10:00`;
      let rest = page1.slice(header.index! + header[0].length);
      rest = stripBrackets(rest);

      // Composition block after identity (statuses interleave)
      // Pattern: LBM / status, fat / status, visceral level / status,
      // SMM / status, subcut kg, ICF kg, protein / status, visceral fat kg, ECF,
      // mineral / status, visceral area / status, BMR kCal,
      // TBW / status, BF% / status, TEE kCal,
      // bioAge + BWI concatenated as e.g. 267.710
      const comp = rest.match(
        /(\d+(?:\.\d+)?)\s*\/\s*(?:Optimal|High|Under|Balanced)\s*(\d+(?:\.\d+)?)\s*\/\s*(?:Optimal|High|Under|Balanced)\s*(\d+)\s*\/\s*(?:Optimal|High|Under|Balanced)\s*(\d+(?:\.\d+)?)\s*\/\s*(?:Optimal|High|Under|Balanced)\s*(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s*\/\s*(?:Optimal|High|Under|Balanced)\s*(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s*\/\s*(?:Optimal|High|Under|Balanced)\s*(\d+(?:\.\d+)?)\s*\/\s*(?:Optimal|High|Under|Balanced)\s*(\d+)\s*kCal\s*(\d+(?:\.\d+)?)\s*\/\s*(?:Optimal|High|Under|Balanced)\s*(\d+(?:\.\d+)?)%\s*\/\s*(?:Optimal|High|Under|Balanced)\s*(\d+)\s*kCal\s*(\d+)(\d\.\d)10/i,
      );

      if (!comp) {
        return {
          ok: false,
          code: "MISSING_REQUIRED_FIELDS",
          message: "Could not read required body-composition metrics.",
        };
      }

      const leanMassKg = Number(comp[1]);
      const fatMassKg = Number(comp[2]);
      const visceralFatLevel = Number(comp[3]);
      const skeletalMuscleMassKg = Number(comp[4]);
      const subcutaneousFatMassKg = Number(comp[5]);
      const intracellularFluidKg = Number(comp[6]);
      const proteinKg = Number(comp[7]);
      const visceralFatMassKg = Number(comp[8]);
      const extracellularFluidKg = Number(comp[9]);
      const mineralKg = Number(comp[10]);
      const visceralFatAreaCm2 = Number(comp[11]);
      const bmrKcal = Number(comp[12]);
      const totalBodyWaterKg = Number(comp[13]);
      const bodyFatPercent = Number(comp[14]);
      const teeKcal = Number(comp[15]);
      const bioAge = Number(comp[16]);
      const bwiScore = Number(comp[17]);

      rest = rest.slice(comp.index! + comp[0].length);

      // Segmental: RA lean/fat, LA lean/fat, torso lean/fat, then ab/WHR, then RL, LL
      // Observed order in dense text:
      // RA lean, RA fat, LA lean, LA fat, torso lean, torso fat, ab cm, WHR,
      // RL lean, RL fat, LL lean, LL fat
      const seg = rest.match(
        /X{0,2}\s*(\d+(?:\.\d+)?)\s*\/\s*(?:Optimal|High|Under|Balanced)\s*(\d+(?:\.\d+)?)\s*\/\s*(?:Optimal|High|Under|Balanced)\s*(\d+(?:\.\d+)?)\s*\/\s*(?:Optimal|High|Under|Balanced)\s*(\d+(?:\.\d+)?)\s*\/\s*(?:Optimal|High|Under|Balanced)\s*(\d+(?:\.\d+)?)\s*\/\s*(?:Optimal|High|Under|Balanced)\s*(\d+(?:\.\d+)?)\s*\/\s*(?:Optimal|High|Under|Balanced)\s*(\d+(?:\.\d+)?)\s*cm\s*(?:\(Less than [^)]+\))?\s*(\d+(?:\.\d+)?)\s*\/\s*(?:Optimal|High|Under|Balanced)\s*(\d+(?:\.\d+)?)\s*\/\s*(?:Optimal|High|Under|Balanced)\s*(\d+(?:\.\d+)?)\s*\/\s*(?:Optimal|High|Under|Balanced)\s*(\d+(?:\.\d+)?)\s*\/\s*(?:Optimal|High|Under|Balanced)\s*(\d+(?:\.\d+)?)\s*\/\s*(?:Optimal|High|Under|Balanced)/i,
      );

      if (!seg) {
        return {
          ok: false,
          code: "MISSING_REQUIRED_FIELDS",
          message: "Could not read segmental or circumference metrics.",
        };
      }

      const abdominalCircumferenceCm = Number(seg[7]);
      const waistToHipRatio = Number(seg[8]);
      const segments = [
        {
          region: "right_arm" as const,
          leanMassKg: Number(seg[1]),
          fatMassKg: Number(seg[2]),
        },
        {
          region: "left_arm" as const,
          leanMassKg: Number(seg[3]),
          fatMassKg: Number(seg[4]),
        },
        {
          region: "torso" as const,
          leanMassKg: Number(seg[5]),
          fatMassKg: Number(seg[6]),
        },
        {
          region: "right_leg" as const,
          leanMassKg: Number(seg[9]),
          fatMassKg: Number(seg[10]),
        },
        {
          region: "left_leg" as const,
          leanMassKg: Number(seg[11]),
          fatMassKg: Number(seg[12]),
        },
      ];

      rest = rest.slice(seg.index! + seg[0].length);
      const nutritionMatch = rest.match(
        /(\d+)\s*-\s*(\d+)\s+(\d+)g\s*-\s*(\d+)g\s*\((\d+)%\)\s+(\d+)g\s*-\s*(\d+)g\s*\((\d+)%\)\s+(\d+)g\s*-\s*(\d+)g\s*\((\d+)%\)/i,
      );
      const nutrition = nutritionMatch
        ? {
            caloriesKcalRange: [
              Number(nutritionMatch[1]),
              Number(nutritionMatch[2]),
            ],
            proteinGRange: [Number(nutritionMatch[3]), Number(nutritionMatch[4])],
            carbohydratesGRange: [
              Number(nutritionMatch[6]),
              Number(nutritionMatch[7]),
            ],
            fatGRange: [Number(nutritionMatch[9]), Number(nutritionMatch[10])],
          }
        : undefined;

      const scan: NormalizedBodyScan = {
        provider: "evolt_360",
        parserVersion: EVOLT_PARSER_VERSION,
        sourceFilename: filename,
        templateMarker: pageTexts.some((p) => p.includes("v3a_5"))
          ? "v3a_5"
          : "v3a_5",
        scanTakenAt,
        name,
        gender,
        age: Number(age),
        heightCm: Number(heightCm),
        weightKg: Number(weightKg),
        leanMassKg,
        skeletalMuscleMassKg,
        proteinKg,
        mineralKg,
        fatMassKg,
        subcutaneousFatMassKg,
        visceralFatMassKg,
        visceralFatAreaCm2,
        bodyFatPercent,
        visceralFatLevel,
        totalBodyWaterKg,
        intracellularFluidKg,
        extracellularFluidKg,
        bmrKcal,
        teeKcal,
        bioAge,
        bwiScore,
        abdominalCircumferenceCm,
        waistToHipRatio,
        segments,
        nutrition,
        rawText,
      };

      const invalid = validate(scan);
      if (invalid) return invalid;

      const requiredOk =
        scan.scanTakenAt &&
        scan.weightKg &&
        scan.bodyFatPercent &&
        scan.leanMassKg &&
        scan.fatMassKg &&
        scan.skeletalMuscleMassKg &&
        scan.visceralFatLevel &&
        scan.abdominalCircumferenceCm;

      if (!requiredOk) {
        return {
          ok: false,
          code: "MISSING_REQUIRED_FIELDS",
          message: "Required scan fields are incomplete.",
        };
      }

      const confidence =
        scan.bwiScore != null && scan.segments.length === 5 ? "high" : "medium";

      return { ok: true, scan, confidence };
    } catch {
      return {
        ok: false,
        code: "PARSE_FAILED",
        message: "Extraction failed. The file wasn’t saved.",
      };
    }
  },
};
