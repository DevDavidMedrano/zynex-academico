# CLAUDE.md — ZYNEX Académico v1.0

Las instrucciones del proyecto viven en `AGENTS.md` (estándar + reglas del proyecto) y el estado en `MEMORY.md`.
Léelos completos antes de cualquier cambio.

@AGENTS.md
@MEMORY.md

## Herramientas de Claude en este proyecto

- Subagentes (`.claude/agents/`):
  - `arquitecto-clean`: revisa la regla de dependencias y los límites entre módulos.
  - `revisor-seguridad`: permisos, multi-institución, integridad de exámenes y datos de menores.
  - `experto-dominio`: contrasta una implementación con la beta y las reglas de negocio.
  - `escritor-pruebas`: escribe pruebas Vitest y Playwright.
  - `disenador-ui`: pantallas con shadcn/ui, marca ZYNEX y accesibilidad.
- Skills (`.claude/skills/`):
  - `nuevo-modulo`: crea un módulo con sus cuatro capas.
  - `caso-de-uso`: crea un caso de uso con sus puertos y pruebas.
  - `regla-de-negocio`: porta una regla de la beta al dominio con pruebas.
  - `migracion-drizzle`: crea migraciones de forma segura.
  - `verificar`: corre todas las comprobaciones y genera el informe.
  - `nuevo-adr`: registra una decisión de arquitectura.
- Al terminar una tarea relevante, actualizar `MEMORY.md` (decisiones con fecha y estado).

## Flujo del director (sesión principal)

La sesión principal es el director: planea, implementa, delega en los subagentes y junta los resultados.
Los subagentes no pueden llamar a otros subagentes.

Para cada funcionalidad:

1. **Entender:** consultar a `experto-dominio` (regla y pantallas de la beta). Si algo es ambiguo, preguntar al usuario.
2. **Planear:** plan breve (módulos, casos de uso, tablas, pantallas). En cambios grandes, mostrarlo al usuario antes de seguir.
3. **Implementar:** con las skills `nuevo-modulo`, `caso-de-uso`, `regla-de-negocio` y `migracion-drizzle`; pantallas con `disenador-ui`
   cuando haya interfaz nueva.
4. **Probar (mínimo):** solo lo que indica `AGENTS.md` §10.
5. **Revisar:** `arquitecto-clean` siempre que se toque backend; `revisor-seguridad` si hay permisos, archivos, exámenes o datos de
   alumnos. Lanzarlos en paralelo y corregir lo bloqueante.
6. **Verificar:** skill `verificar`.
7. **Cerrar:** actualizar `MEMORY.md` e informar al usuario en español (qué se hizo, qué se verificó, qué falta).

Prioridad del usuario: avanzar rápido usando la beta como especificación; pruebas al mínimo necesario.
