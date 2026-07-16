import { describe, expect, it } from "vitest";
import {
  countsTowardPr,
  countsTowardWorkingVolume,
  effectiveLoad,
  epley1Rm,
  isProgressionSet,
  setVolumeKg,
} from "@/lib/domain/types";

describe("set classification", () => {
  it("excludes warm-ups from PR and progression", () => {
    expect(countsTowardPr("warm_up")).toBe(false);
    expect(isProgressionSet("warm_up")).toBe(false);
    expect(countsTowardWorkingVolume("warm_up")).toBe(false);
  });

  it("includes drop sets in volume but not PR progression load decisions", () => {
    expect(countsTowardWorkingVolume("drop")).toBe(true);
    expect(countsTowardPr("drop")).toBe(false);
    expect(isProgressionSet("drop")).toBe(false);
  });
});

describe("load modes", () => {
  it("treats lower assistance as higher effective load", () => {
    expect(effectiveLoad(40, "assistance")).toBeLessThan(effectiveLoad(30, "assistance"));
  });

  it("doubles dumbbell load for volume", () => {
    expect(setVolumeKg(30, 10, "per_dumbbell")).toBe(600);
    expect(setVolumeKg(100, 5, "total")).toBe(500);
  });
});

describe("e1rm", () => {
  it("uses Epley", () => {
    expect(epley1Rm(100, 10)).toBeCloseTo(133.333, 2);
  });
});
