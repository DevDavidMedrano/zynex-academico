---
name: nuevo-modulo
description: Crea un módulo nuevo de backend con Clean Architecture (domain, application, infrastructure, presentation e index.ts) y su carpeta de frontend, siguiendo AGENTS.md §3. Úsalo cuando haya que empezar una funcionalidad nueva como assignments, submissions, exams o attendance.
---

# Crear un módulo con Clean Architecture

## 1. Antes de crear
- Confirma el nombre en inglés con el glosario (`AGENTS.md` §15) y que el módulo esté en la lista de §14.1. Si no está, pregunta.
- Revisa si ya existe en `apps/api/src/modules/`. No dupliques.
- Pide al subagente `experto-dominio` las reglas de negocio del módulo según la beta.

## 2. Estructura del backend
```text
apps/api/src/modules/<feature>/
  domain/
    <entity>.ts              entidad o agregado con sus invariantes (sin frameworks)
    <feature>.errors.ts      errores tipados (extienden DomainError)
    <feature>.policy.ts      reglas puras (opcional)
  application/
    ports/<entity>-repository.port.ts
    <verb-noun>.use-case.ts  un caso de uso por archivo (usa la skill caso-de-uso)
    dto/
  infrastructure/
    drizzle-<entity>.repository.ts
    <entity>.mapper.ts       fila Drizzle ↔ entidad
  presentation/
    <feature>.routes.ts      rutas Hono bajo /api/v1/<feature>
    <feature>.schemas.ts     esquemas Zod HTTP (reutiliza packages/contracts)
  index.ts                   API pública: tipos, DTO y fachada para otros módulos (nunca infraestructura ni rutas)
  <feature>.module.ts        create<Feature>Module(deps) → { router, api } (solo app.ts lo importa)
```

## 3. Piezas compartidas
- Esquemas y DTO públicos en `packages/contracts/src/<feature>.ts` (lo usa el frontend).
- Tablas Drizzle en `apps/api/src/infrastructure/db/schema/<feature>.ts`, todas con `institution_id`; migración con la skill `migracion-drizzle`.
- En `apps/api/src/app.ts`: `const x = create<Feature>Module({ db, clock, ids, logger, ...apisDeOtrosModulos })` y
  `app.route("/api/v1", x.router)`, en orden de dependencias. Ejemplo real: `modules/system/system.module.ts`.
- Las rutas usan `createRouter()` de `presentation/http/create-router.ts` (nunca `new OpenAPIHono()` suelto).

## 4. Frontend
```text
apps/web/src/features/<feature>/
  api/        hooks de TanStack Query (query keys: ["<feature>", ...])
  components/
  schemas/    reexporta de packages/contracts
  routes/     pantallas (TanStack Router)
```

## 5. Cierre
- Pruebas: dominio y casos de uso (Vitest) y al menos una prueba de integración de permisos por ruta.
- Pide revisión a `arquitecto-clean` y, si hay permisos o datos de alumnos, a `revisor-seguridad`.
- Ejecuta la skill `verificar`.
- Anota en `MEMORY.md` el módulo creado y las decisiones tomadas.
