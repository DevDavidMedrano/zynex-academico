import type { SubmissionContent } from "./submission";
import { EmptySubmissionError, InvalidSubmissionError } from "./submissions.errors";

/**
 * Contenido de un envío: al menos un archivo, texto o enlace (beta app.js:879), solo en las formas que permite la
 * actividad y sin pasar el máximo de archivos de la escuela.
 */
export function assertSubmissionContent(
  content: SubmissionContent,
  allowedModes: readonly string[],
  maxFiles: number,
): void {
  const hasText = content.text.trim().length > 0;
  if (!hasText && content.links.length === 0 && content.fileIds.length === 0) {
    throw new EmptySubmissionError("Agrega al menos un archivo, un texto o un enlace.");
  }
  if (hasText && !allowedModes.includes("text")) throw new InvalidSubmissionError("Esta actividad no acepta texto.");
  if (content.links.length > 0 && !allowedModes.includes("links")) {
    throw new InvalidSubmissionError("Esta actividad no acepta enlaces.");
  }
  if (content.fileIds.length > 0 && !allowedModes.includes("files")) {
    throw new InvalidSubmissionError("Esta actividad no acepta archivos.");
  }
  if (content.fileIds.length > maxFiles) {
    throw new InvalidSubmissionError(`Puedes adjuntar como máximo ${maxFiles} archivos.`);
  }
}
