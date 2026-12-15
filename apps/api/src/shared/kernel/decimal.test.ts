import { describe, expect, it } from "vitest";
import { fromMilli, milliToDecimalString, roundForDisplay, toMilli } from "./decimal";

describe("milésimas exactas (ADR 0003)", () => {
  it("convierte texto y números sin error de coma flotante", () => {
    expect(toMilli("9.5")).toBe(9500);
    expect(toMilli(0.1) + toMilli(0.2)).toBe(toMilli(0.3));
    expect(fromMilli(toMilli("65.25"))).toBe(65.25);
    expect(milliToDecimalString(6525)).toBe("6.525");
    expect(() => toMilli("1.2345")).toThrow();
  });

  it("redondea solo al mostrar, mitad hacia arriba", () => {
    expect(roundForDisplay(1.005, 2)).toBe(1.01);
    expect(roundForDisplay(2.675, 2)).toBe(2.68);
    expect(roundForDisplay(6.525, 1)).toBe(6.5);
    expect(roundForDisplay(8.45, 1)).toBe(8.5);
  });
});
