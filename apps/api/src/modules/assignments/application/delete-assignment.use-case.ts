import type { Actor } from "../../../shared/kernel/actor";
import { AssignmentLockedError } from "../domain/assignments.errors";
import type { AssignmentAccess } from "./assignment-access";
import type { AssignmentsDeps } from "./assignments.deps";

/** Solo se borra una actividad sin entregas (la beta borraba en cascada; aquí se protegen los datos de los alumnos). */
export class DeleteAssignmentUseCase {
  constructor(
    private readonly d: AssignmentsDeps,
    private readonly access: AssignmentAccess,
  ) {}

  async execute(actor: Actor, id: string, { fromExams = false }: { fromExams?: boolean } = {}): Promise<void> {
    await this.d.uow.run(async () => {
      const { assignment } = await this.access.forTeacher(actor, id);
      if (assignment.evaluation === "quiz" && !fromExams) {
        throw new AssignmentLockedError("Este es un examen en línea: bórralo desde «Exámenes».");
      }
      if (await this.d.activity.hasSubmissions(actor.institutionId, id)) {
        throw new AssignmentLockedError("La actividad tiene entregas y no se puede borrar.");
      }
      await this.d.assignments.delete(actor.institutionId, id);
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: "assignment.deleted",
        entityType: "assignment",
        entityId: id,
        details: { title: assignment.title },
      });
    });
  }
}
