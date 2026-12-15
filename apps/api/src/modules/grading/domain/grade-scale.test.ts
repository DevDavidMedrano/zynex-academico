import { describe, expect, it } from "vitest";
import { ValidationError } from "../../../shared/kernel/domain-error";
import { convertScale, normalizeScore } from "./grade-scale";

describe("normalizeScore", () => {
  it("converts rubric points to the institution scale (beta: 90/100 points)", () => {
    expect(normalizeScore(90, 100, 10)).toBe(9);
    expect(normalizeScore(90, 100, 100)).toBe(90);
  });

  it("converts a 10-point quiz scored 8 to 80 on a 0-100 scale", () => {
    expect(normalizeScore(8, 10, 100)).toBe(80);
  });

  it("rejects points outside the activity range", () => {
    expect(() => normalizeScore(11, 10, 10)).toThrow(ValidationError);
    expect(() => normalizeScore(5, 0, 10)).toThrow(ValidationError);
  });
});

describe("convertScale", () => {
  it("round-trips between scales without losing precision (beta: 9.5 ↔ 95, minimum 6 ↔ 60)", () => {
    expect(convertScale(9.5, 10, 100)).toBe(95);
    expect(convertScale(95, 100, 10)).toBe(9.5);
    expect(convertScale(6, 10, 100)).toBe(60);
    expect(convertScale(convertScale(8.5, 10, 100), 100, 10)).toBe(8.5);
  });
});
