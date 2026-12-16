import { describe, expect, it } from "vitest";
import { canPublishAnnouncement, canUseThread } from "./messaging";

describe("mensajes y avisos (AGENTS §17)", () => {
  const course = { teacherId: "laura" };
  it("hilo: el docente de la clase y el propio alumno inscrito; nadie más", () => {
    expect(canUseThread({ userId: "laura", role: "teacher" }, course, "a1", true)).toBe(true);
    expect(canUseThread({ userId: "roberto", role: "teacher" }, course, "a1", true)).toBe(false);
    expect(canUseThread({ userId: "a1", role: "student" }, course, "a1", true)).toBe(true);
    expect(canUseThread({ userId: "a2", role: "student" }, course, "a1", true)).toBe(false);
    expect(canUseThread({ userId: "laura", role: "teacher" }, course, "a1", false)).toBe(false);
    expect(canUseThread({ userId: "admin", role: "institution_admin" }, course, "a1", true)).toBe(false);
  });
  it("avisos: docente en su clase; institucional solo el administrador", () => {
    expect(canPublishAnnouncement({ userId: "laura", role: "teacher" }, course)).toBe(true);
    expect(canPublishAnnouncement({ userId: "roberto", role: "teacher" }, course)).toBe(false);
    expect(canPublishAnnouncement({ userId: "laura", role: "teacher" }, null)).toBe(false);
    expect(canPublishAnnouncement({ userId: "admin", role: "institution_admin" }, null)).toBe(true);
  });
});
