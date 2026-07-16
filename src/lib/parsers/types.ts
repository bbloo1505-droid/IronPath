export type ParseErrorCode =
  | "INVALID_FORMAT"
  | "MISSING_REQUIRED_FIELDS"
  | "PARSE_FAILED"
  | "IMPOSSIBLE_VALUES"
  | "DUPLICATE_SCAN";

export type BodyScanSegment = {
  region: "right_arm" | "left_arm" | "torso" | "right_leg" | "left_leg";
  leanMassKg: number;
  fatMassKg: number;
};

export type NormalizedBodyScan = {
  provider: "evolt_360";
  parserVersion: string;
  sourceFilename?: string;
  templateMarker: string;
  scanTakenAt: string;
  name?: string;
  gender?: string;
  age?: number;
  heightCm: number;
  weightKg: number;
  leanMassKg: number;
  skeletalMuscleMassKg: number;
  proteinKg?: number;
  mineralKg?: number;
  fatMassKg: number;
  subcutaneousFatMassKg?: number;
  visceralFatMassKg?: number;
  visceralFatAreaCm2?: number;
  bodyFatPercent: number;
  visceralFatLevel: number;
  totalBodyWaterKg?: number;
  intracellularFluidKg?: number;
  extracellularFluidKg?: number;
  bmrKcal?: number;
  teeKcal?: number;
  bioAge?: number;
  bwiScore?: number;
  abdominalCircumferenceCm: number;
  waistToHipRatio?: number;
  segments: BodyScanSegment[];
  nutrition?: Record<string, unknown>;
  rawText: string;
};

export type ParseResult =
  | { ok: true; scan: NormalizedBodyScan; confidence: "high" | "medium" }
  | { ok: false; code: ParseErrorCode; message: string };

export interface BodyScanParser {
  readonly id: string;
  canParse(rawText: string, meta: { pageCount: number }): boolean;
  parse(input: {
    rawText: string;
    pageTexts: string[];
    filename?: string;
    sha256: string;
  }): ParseResult;
}

export const EVOLT_PARSER_VERSION = "evolt_v3a5_v1";
