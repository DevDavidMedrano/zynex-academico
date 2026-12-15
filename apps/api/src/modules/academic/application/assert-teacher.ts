import type { Actor } from "../../../shared/kernel/actor";
import { InvalidTeacherError } from "../domain/academic.errors";
import type { UserDirectory } from "./ports/user-directory.port";

/** El docente debe existir en la misma escuela, tener rol docente y estar activo. */
export async function assertActiveTeacher(directory: UserDirectory, actor: Actor, teacherId: string): Promise<void> {
  const [teacher] = await directory.findByIds(actor.institutionId, [teacherId]);
  if (teacher?.role !== "teacher" || !teacher.active) {
    throw new InvalidTeacherError("El docente seleccionado no existe o no está activo.");
  }
}
