import type { Submission } from "../domain/submission";
import type { FileInfo } from "./ports/collaborators.port";

/** Todos los archivos que menciona una entrega (borrador y versiones). */
export const fileIdsOfSubmission = (s: Submission | null): string[] =>
  s ? [...(s.draft?.fileIds ?? []), ...s.versions.flatMap((v) => v.fileIds)] : [];

export function toSubmissionDto(s: Submission, files: Map<string, FileInfo>) {
  const pick = (ids: string[]) => ids.flatMap((id) => files.get(id) ?? []);
  return {
    id: s.id,
    status: s.status,
    draft: s.draft
      ? { text: s.draft.text, links: s.draft.links, comment: s.draft.comment, files: pick(s.draft.fileIds) }
      : null,
    versions: s.versions.map((v) => ({
      number: v.number,
      receiptNumber: v.receiptNumber,
      late: v.late,
      submittedAt: v.submittedAt.toISOString(),
      text: v.text,
      links: v.links,
      comment: v.comment,
      files: pick(v.fileIds),
    })),
    revision:
      s.status === "revision_requested" && s.revision
        ? { instructions: s.revision.instructions, dueAt: s.revision.dueAt.toISOString() }
        : null,
  };
}
