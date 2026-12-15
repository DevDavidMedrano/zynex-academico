---
name: migracion-drizzle
description: Crea y aplica migraciones de PostgreSQL con Drizzle Kit de forma segura (tablas con institution_id, índices, restricciones, numeric para calificaciones, timestamptz). Úsalo cuando cambie el esquema de base de datos.
---

# Migraciones con Drizzle

## Reglas
- Nunca editar una migración ya aplicada; crear una nueva.
- Nunca `drizzle-kit push` contra producción. `push` solo en una base local desechable, si acaso.
- Pedir autorización antes de migraciones destructivas (DROP, cambio de tipo con pérdida, borrar datos) o sobre datos reales.

## Pasos
1. Editar el esquema en `apps/api/src/infrastructure/db/schema/<feature>.ts`:
   - `institution_id` (FK, `not null`) en toda tabla de negocio, más un índice compuesto que empiece por `institution_id`
     según las consultas reales.
   - Claves foráneas con `on delete` explícito; `unique` donde la regla lo exija (por ejemplo, una entrega por alumno/actividad/versión).
   - Calificaciones y puntos con `numeric(precision, scale)`; instantes con `timestamp({ withTimezone: true })` en UTC.
   - Tablas de bitácora solo de inserción.
2. Generar: `pnpm --filter api db:generate` (o el script equivalente del repositorio). Revisar el SQL generado línea por línea.
3. Aplicar en local: `pnpm --filter api db:migrate` con Docker Compose arriba.
4. Actualizar seeds si hace falta (solo datos ficticios, basados en `../ZynexCalificacionesBeta/js/datos.js`).
5. Ejecutar las pruebas de integración de los módulos afectados.
6. Si la migración cambia datos existentes, documentar el rollback en el PR o en un ADR.
