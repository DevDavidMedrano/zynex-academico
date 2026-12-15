---
name: verificar
description: Ejecuta las comprobaciones del proyecto (lint con Biome, typecheck, regla de dependencias con dependency-cruiser, Vitest y build; E2E solo si existe) y produce el informe final que exige AGENTS.md §11. Úsalo antes de dar por terminada cualquier tarea.
---

# Verificación completa

Ejecuta en este orden con los scripts del repositorio (revisa `package.json`; si un script tiene otro nombre, usa el existente y no inventes uno):

1. `pnpm lint` — Biome.
2. `pnpm typecheck` — `tsc --noEmit` en todos los paquetes.
3. `pnpm depcruise` — regla de dependencias de Clean Architecture.
4. `pnpm test` — Vitest (unitarias e integración; la integración necesita Docker Compose con PostgreSQL y MinIO).
5. `pnpm build`.
6. `pnpm e2e` — solo si el script existe (las pruebas E2E no son obligatorias, ver `AGENTS.md` §10).
7. Comprobación manual en el navegador del flujo afectado (§14.5) cuando haya cambios de interfaz o de reglas.

Reglas:
- Si un paso falla, detente, corrige la causa y vuelve a correr desde ese paso. No desactives reglas ni pruebas.
- Si un paso no puede ejecutarse (por ejemplo, Docker apagado o script inexistente), sigue con los demás e infórmalo.
- Revisa el diff completo antes de cerrar.

## Informe final (en español)
- Resumen de cambios y archivos relevantes.
- Tabla de verificaciones: paso, comando, resultado real (pasa/falla/no ejecutado y por qué).
- Limitaciones y pasos pendientes.
- Actualiza `MEMORY.md` (estado y decisiones con fecha).
