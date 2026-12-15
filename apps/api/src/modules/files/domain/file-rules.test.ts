import { describe, expect, it } from "vitest";
import { assertUploadAllowed, assertUploadedFileValid } from "./file-rules";

const limits = { maxFileMb: 10, allowedFormats: ["pdf", "docx", "png", "txt", "zip"] };
const bytes = (...b: number[]) => new Uint8Array(b);
const text = (s: string) => new TextEncoder().encode(s);

describe("validación de archivos (beta casos 18–19 + firma real, AGENTS §8)", () => {
  it("rechaza extensiones no permitidas y archivos de más de 10 MB", () => {
    expect(() => assertUploadAllowed("virus.exe", 100, limits)).toThrow(/no está permitido/);
    expect(() => assertUploadAllowed("tarea.pdf", 11 * 1024 * 1024, limits)).toThrow(/10 MB/);
    expect(assertUploadAllowed("Tarea.PDF", 1000, limits)).toBe("pdf");
  });

  it("acepta el contenido real y rechaza un ejecutable renombrado a .pdf", () => {
    expect(() => assertUploadedFileValid("pdf", text("%PDF-1.7 ..."), 1000, limits)).not.toThrow();
    expect(() => assertUploadedFileValid("pdf", bytes(0x4d, 0x5a, 0x90, 0x00), 1000, limits)).toThrow(/no corresponde/);
    expect(() => assertUploadedFileValid("docx", bytes(0x50, 0x4b, 0x03, 0x04), 1000, limits)).not.toThrow();
    expect(() => assertUploadedFileValid("txt", bytes(0x68, 0x00, 0x6c), 3, limits)).toThrow();
  });

  it("vuelve a comprobar el tamaño real después de subir", () => {
    expect(() => assertUploadedFileValid("txt", text("hola"), 11 * 1024 * 1024, limits)).toThrow(/10 MB/);
  });
});

describe("nombre y tipo decididos por el servidor", () => {
  it("quita caracteres bidi y de control; el tipo sale de la extensión", async () => {
    const { mimeTypeOf, sanitizeFileName } = await import("./file-rules");
    expect(sanitizeFileName("tarea‮fdp.exe")).toBe("tareafdp.exe");
    expect(sanitizeFileName("../../etc/passwd")).toBe(".._.._etc_passwd");
    expect(mimeTypeOf("pdf")).toBe("application/pdf");
  });
});
