import { FileRejectedError } from "./files.errors";

export interface UploadLimits {
  maxFileMb: number;
  allowedFormats: readonly string[];
}

const MB = 1024 * 1024;

/** Extensión en minúsculas sin punto («Tarea.PDF» → «pdf»). */
export function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

/** Primera barrera (antes de emitir la URL): extensión permitida por la escuela y tamaño declarado. */
export function assertUploadAllowed(name: string, sizeBytes: number, limits: UploadLimits): string {
  const ext = extensionOf(name);
  if (!ext || !limits.allowedFormats.includes(ext)) {
    throw new FileRejectedError(
      `El formato «.${ext || "?"}» no está permitido. Usa: ${limits.allowedFormats.join(", ")}.`,
    );
  }
  if (!SIGNATURES[ext]) throw new FileRejectedError(`No se puede verificar el contenido de archivos «.${ext}».`);
  if (sizeBytes > limits.maxFileMb * MB) {
    throw new FileRejectedError(`El archivo supera el máximo de ${limits.maxFileMb} MB.`);
  }
  return ext;
}

/** Bytes que hay que leer del inicio del archivo para verificar su tipo real. */
export const SIGNATURE_BYTES = 512;

const startsWith = (bytes: Uint8Array, sig: readonly number[], offset = 0) =>
  sig.every((b, i) => bytes[offset + i] === b);
const ZIP = [0x50, 0x4b, 0x03, 0x04];
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

/** Texto plano: sin bytes nulos ni de control (salvo tabulador y saltos) en el inicio del archivo. */
const looksLikeText = (bytes: Uint8Array) => bytes.every((b) => b === 0x09 || b === 0x0a || b === 0x0d || b >= 0x20);

/** Firma real por extensión: Office moderno es ZIP; Office antiguo es OLE. */
const SIGNATURES: Record<string, (bytes: Uint8Array) => boolean> = {
  pdf: (b) => startsWith(b, ascii("%PDF-")),
  zip: (b) => startsWith(b, ZIP),
  docx: (b) => startsWith(b, ZIP),
  xlsx: (b) => startsWith(b, ZIP),
  pptx: (b) => startsWith(b, ZIP),
  doc: (b) => startsWith(b, OLE),
  xls: (b) => startsWith(b, OLE),
  ppt: (b) => startsWith(b, OLE),
  jpg: (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  jpeg: (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  png: (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  webp: (b) => startsWith(b, ascii("RIFF")) && startsWith(b, ascii("WEBP"), 8),
  txt: looksLikeText,
};

/** Segunda barrera (después de subir): el contenido corresponde a la extensión y el tamaño real está dentro del límite. */
export function assertUploadedFileValid(ext: string, head: Uint8Array, realSize: number, limits: UploadLimits): void {
  if (realSize > limits.maxFileMb * MB)
    throw new FileRejectedError(`El archivo supera el máximo de ${limits.maxFileMb} MB.`);
  if (realSize === 0) throw new FileRejectedError("El archivo está vacío.");
  if (!SIGNATURES[ext]?.(head)) {
    throw new FileRejectedError(`El contenido del archivo no corresponde a un «.${ext}».`);
  }
}

/** Tipo MIME decidido por el servidor según la extensión verificada (nunca el que manda el cliente). */
const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  zip: "application/zip",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  doc: "application/msword",
  xls: "application/vnd.ms-excel",
  ppt: "application/vnd.ms-powerpoint",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  txt: "text/plain; charset=utf-8",
};
export const mimeTypeOf = (ext: string) => MIME_BY_EXTENSION[ext] ?? "application/octet-stream";

/**
 * Nombre para mostrar: sin caracteres de control ni de dirección bidireccional (U+202E «tarea‮fdp.exe» se vería como
 * «tareaexe.pdf»), sin rutas y con un máximo de 150 caracteres.
 */
export function sanitizeFileName(name: string): string {
  const clean = name
    .replace(/[\p{Cc}‪-‮⁦-⁩‎‏]/gu, "")
    .replace(/[/]/g, "_")
    .trim();
  return clean.slice(-150) || "archivo";
}
