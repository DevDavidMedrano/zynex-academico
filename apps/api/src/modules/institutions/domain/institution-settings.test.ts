import { describe, expect, it } from "vitest";
import { applySettingsChanges, convertThreshold, type InstitutionSettings } from "./institution-settings";

const base: InstitutionSettings = {
  id: "i1",
  name: "Colegio Demo Zynex",
  educationLevel: "secondary",
  cycleName: "2026–2027",
  currentTermId: null,
  gradeScale: 10,
  passingGrade: 6,
  riskThreshold: 7,
  attendanceThreshold: 85,
  decimals: 1,
  maxFileMb: 10,
  maxFilesPerSubmission: 5,
  allowedFormats: ["pdf"],
  timezone: "America/Mexico_City",
};

describe("cambio de escala de la institución", () => {
  it("convierte mínimo y umbral de 0–10 a 0–100 (caso de la beta: 6 y 7 → 60 y 70); la asistencia no cambia", () => {
    const next = applySettingsChanges(base, { gradeScale: 100 });
    expect([next.passingGrade, next.riskThreshold, next.attendanceThreshold]).toEqual([60, 70, 85]);
  });

  it("ir y volver entre escalas conserva el valor exacto", () => {
    const at100 = applySettingsChanges({ ...base, gradeScale: 100, passingGrade: 65.25, riskThreshold: 70 }, {});
    const at10 = applySettingsChanges(at100, { gradeScale: 10 });
    expect(at10.passingGrade).toBe(6.525);
    expect(applySettingsChanges(at10, { gradeScale: 100 }).passingGrade).toBe(65.25);
    expect(convertThreshold(6.5, 10, 100)).toBe(65);
  });

  it("los valores enviados junto con la escala nueva ya están en esa escala", () => {
    const next = applySettingsChanges(base, { gradeScale: 100, passingGrade: 70 });
    expect(next.passingGrade).toBe(70);
  });

  it("rechaza un mínimo fuera de la escala y la lista de formatos vacía", () => {
    expect(() => applySettingsChanges(base, { passingGrade: 11 })).toThrow(/entre 0 y 10/);
    expect(() => applySettingsChanges(base, { allowedFormats: [] })).toThrow(/formato/);
  });
});
