import { describe, expect, it } from "vitest";
import { assertSubmissionContent } from "./submission-content";

const empty = { text: "", links: [], comment: "solo comentario", fileIds: [] };

describe("contenido del envío (beta casos 16–17)", () => {
  it("sin archivo, texto ni enlace → error (el comentario no basta)", () => {
    expect(() => assertSubmissionContent(empty, ["files", "text"], 5)).toThrow(/al menos/);
  });

  it("6 archivos con máximo 5 → error; formas no permitidas → error", () => {
    const six = { ...empty, fileIds: ["1", "2", "3", "4", "5", "6"] };
    expect(() => assertSubmissionContent(six, ["files"], 5)).toThrow(/máximo 5/);
    expect(() => assertSubmissionContent({ ...empty, text: "hola" }, ["files"], 5)).toThrow(/texto/);
    expect(() => assertSubmissionContent({ ...empty, fileIds: ["1"] }, ["files"], 5)).not.toThrow();
  });
});
