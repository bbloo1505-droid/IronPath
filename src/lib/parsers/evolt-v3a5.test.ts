import { readFileSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";
import { parseEvoltPdf } from "@/lib/parsers";

const fixtures = join(process.cwd(), "fixtures", "evolt");

describe("evolt v3a5 parser", () => {
  it("parses July 2026 fixture", async () => {
    const bytes = new Uint8Array(readFileSync(join(fixtures, "15257566.pdf")));
    const expected = JSON.parse(
      readFileSync(join(fixtures, "15257566.expected.json"), "utf8"),
    );
    const result = await parseEvoltPdf({
      bytes,
      filename: "15257566.pdf",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.scan.weightKg).toBeCloseTo(expected.weightKg, 1);
    expect(result.scan.bodyFatPercent).toBeCloseTo(expected.bodyFatPercent, 1);
    expect(result.scan.leanMassKg).toBeCloseTo(expected.leanMassKg, 1);
    expect(result.scan.fatMassKg).toBeCloseTo(expected.fatMassKg, 1);
    expect(result.scan.skeletalMuscleMassKg).toBeCloseTo(
      expected.skeletalMuscleMassKg,
      1,
    );
    expect(result.scan.visceralFatLevel).toBe(expected.visceralFatLevel);
    expect(result.scan.abdominalCircumferenceCm).toBeCloseTo(
      expected.abdominalCircumferenceCm,
      1,
    );
    expect(result.scan.bwiScore).toBeCloseTo(expected.bwiScore, 1);
    expect(result.scan.bioAge).toBe(expected.bioAge);
    expect(result.scan.segments).toHaveLength(5);
    expect(result.scan.scanTakenAt).toBe(expected.scanTakenAt);
  });

  it("parses May 2026 fixture", async () => {
    const bytes = new Uint8Array(readFileSync(join(fixtures, "14320914.pdf")));
    const expected = JSON.parse(
      readFileSync(join(fixtures, "14320914.expected.json"), "utf8"),
    );
    const result = await parseEvoltPdf({
      bytes,
      filename: "14320914.pdf",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.scan.weightKg).toBeCloseTo(expected.weightKg, 1);
    expect(result.scan.bodyFatPercent).toBeCloseTo(expected.bodyFatPercent, 1);
    expect(result.scan.leanMassKg).toBeCloseTo(expected.leanMassKg, 1);
    expect(result.scan.abdominalCircumferenceCm).toBeCloseTo(
      expected.abdominalCircumferenceCm,
      1,
    );
  });

  it("rejects non-evolt bytes", async () => {
    const bytes = new TextEncoder().encode("%PDF-1.4 fake not evolt");
    const result = await parseEvoltPdf({ bytes, filename: "fake.pdf" });
    expect(result.ok).toBe(false);
  });
});
