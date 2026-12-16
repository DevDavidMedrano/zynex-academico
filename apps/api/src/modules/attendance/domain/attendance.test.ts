import { describe, expect, it } from "vitest";
import { localDate } from "../../../shared/kernel/dates";
import { assertValidRollCall, isBelowAttendanceThreshold, summarize } from "./attendance";

describe("porcentaje de asistencia (beta asistenciaDe)", () => {
  it("P, P, R, F, J → 80 %; sin registros → null (no 0)", () => {
    expect(summarize(["present", "present", "late", "absent", "excused"]).percentage).toBe(80);
    expect(summarize([]).percentage).toBeNull();
  });

  it("a1 (11 P y 1 F) → 91.67 (se muestra 92 %); a4 (7 P, 4 F, 1 J) → 66.7 % y en seguimiento", () => {
    const a1 = summarize([...Array(11).fill("present"), "absent"]);
    expect(a1.percentage).toBeCloseTo(91.6667, 3);
    const a4 = summarize([...Array(7).fill("present"), ...Array(4).fill("absent"), "excused"]);
    expect(a4.percentage).toBeCloseTo(66.667, 2);
    expect(isBelowAttendanceThreshold(a4.percentage, 85)).toBe(true);
  });

  it("umbral con el valor exacto: 84.6 % está por debajo de 85; 85 no; sin registros no alerta", () => {
    expect(isBelowAttendanceThreshold(84.6, 85)).toBe(true);
    expect(isBelowAttendanceThreshold(85, 85)).toBe(false);
    expect(isBelowAttendanceThreshold(null, 85)).toBe(false);
  });
});

describe("pase de lista", () => {
  const enrolled = ["a1", "a2"];
  it("rechaza fecha futura, alumnos sin marcar y alumnos no inscritos", () => {
    const all = [
      { studentId: "a1", status: "present" },
      { studentId: "a2", status: "absent" },
    ];
    expect(() => assertValidRollCall("2026-12-16", "2026-12-15", enrolled, all)).toThrow(/futura/);
    expect(() => assertValidRollCall("2026-12-15", "2026-12-15", enrolled, all.slice(0, 1))).toThrow(/Falta marcar/);
    expect(() =>
      assertValidRollCall("2026-12-15", "2026-12-15", enrolled, [...all, { studentId: "x", status: "present" }]),
    ).toThrow(/inscrito/);
    expect(() => assertValidRollCall("2026-12-10", "2026-12-15", enrolled, all)).not.toThrow();
  });

  it("«hoy» se calcula en la zona de la escuela (06:00 UTC del 16 es aún 15 en Ciudad de México)", () => {
    expect(localDate(new Date("2026-12-16T05:00:00Z"), "America/Mexico_City")).toBe("2026-12-15");
  });
});
