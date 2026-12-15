---
name: caso-de-uso
description: Crea un caso de uso (application layer) con sus puertos, DTO, errores de dominio, ruta Hono y pruebas, respetando la regla de dependencias. Úsalo para cada acción del sistema, por ejemplo SubmitAssignment, PublishGrades, StartQuizAttempt o RecordAttendance.
---

# Crear un caso de uso

## Plantilla
```ts
// apps/api/src/modules/<feature>/application/<verb-noun>.use-case.ts
export interface SubmitAssignmentInput { actor: Actor; assignmentId: string; files: FileRef[]; text?: string; links?: string[] }

export class SubmitAssignmentUseCase {
  constructor(
    private readonly assignments: AssignmentRepository,   // puerto (application/ports)
    private readonly submissions: SubmissionRepository,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
    private readonly uow: UnitOfWork,
  ) {}

  async execute(input: SubmitAssignmentInput): Promise<SubmissionDto> {
    // 1. Cargar agregados filtrando por input.actor.institutionId
    // 2. Autorizar: el actor es alumno del grupo (o miembro del equipo)
    // 3. Aplicar la regla de dominio (la entidad decide; aquí solo se orquesta)
    // 4. Persistir dentro de this.uow.run(...)
    // 5. Devolver DTO (nunca filas de Drizzle ni entidades crudas)
  }
}
```

## Reglas
- El caso de uso **orquesta**; la decisión vive en el dominio (`assignment.canAcceptSubmission(now)`, `grade.normalize(scale)`).
- `actor` (id, rol, institutionId) viene del middleware de sesión; nunca del body.
- Autorización en el caso de uso o en una policy del dominio, no solo en la ruta.
- Fechas con `this.clock.now()`; IDs con `this.ids.next()`.
- Errores tipados del dominio (`DeadlinePassedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`); la presentación los mapea a HTTP.
- Operaciones críticas idempotentes (clave `Idempotency-Key`).

## Ruta (presentation)
Valida con Zod (`@hono/zod-openapi`), llama `useCase.execute`, responde el DTO con el código HTTP correcto. Sin lógica de negocio.

## Pruebas obligatorias
1. Unitaria con dobles de puertos y `Clock` fijo: camino feliz, cada error tipado y casos límite.
2. Integración de la ruta: permisos (otro alumno, otro grupo, otra institución → 403/404) y validación (422).
