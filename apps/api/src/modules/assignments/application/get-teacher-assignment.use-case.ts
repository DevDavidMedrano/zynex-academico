import type { Actor } from "../../../shared/kernel/actor";
import type { AssignmentAccess } from "./assignment-access";
import type { AssignmentsDeps } from "./assignments.deps";
import { type AssignmentDto, toAssignmentDto } from "./to-assignment-dto";

export class GetTeacherAssignmentUseCase {
  constructor(
    private readonly d: AssignmentsDeps,
    private readonly access: AssignmentAccess,
  ) {}

  async execute(actor: Actor, id: string): Promise<AssignmentDto> {
    const { assignment, course } = await this.access.forTeacher(actor, id);
    const fileIds = (await this.d.assignments.fileIds(actor.institutionId, [id])).get(id) ?? [];
    const info = await this.d.files.infoByIds(actor.institutionId, fileIds);
    const files = fileIds.flatMap((f) => info.get(f) ?? []);
    return toAssignmentDto(assignment, course, files, this.d.clock.now());
  }
}
