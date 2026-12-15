# MEMORY.md — ZYNEX Académico v1.0

Estado y decisiones del proyecto. Léelo junto con `AGENTS.md` antes de tocar nada.
Actualiza este archivo al terminar cada tarea relevante (decisión nueva, cambio de estado o pendiente).

## Origen

- Especificación de pantallas, flujos y reglas: beta funcional en `../ZynexCalificacionesBeta/` (abrir `index.html`;
  reglas resumidas en su `README.md`; lógica de referencia en `js/app.js` y datos de ejemplo en `js/datos.js`).
- Propuestas del cliente: `../inf/Propuesta_modulos_academicos_con_mockups.pdf` y
  `../inf/ZYNEX_Propuesta_Mejora_Academica.pdf` (sección 07 = requisitos de producción).
- Estándar de desarrollo: `C:\Users\David\Desktop\Claude\PlantillaV1.1\AGENTS.md`, adaptado en `AGENTS.md`.
- Requisitos del usuario: todo en español en la interfaz; priorizar rapidez; marca ZYNEX (logo y colores).

## Decisiones

- **2026-12-15 — Stack.** Se adopta el estándar Full Stack v1.1: TypeScript estricto, Hono, React + Vite, React Hook Form + Zod,
  TanStack Query, Zustand, PostgreSQL + Drizzle, Better Auth, shadcn/ui + Tailwind, Docker Compose, pnpm, Biome, Vitest, Playwright.
- **2026-12-15 — Arquitectura.** Clean Architecture en un monolito modular, con regla de dependencias verificada en CI
  (`dependency-cruiser`). Ver `docs/adr/0001-clean-architecture-monolito-modular.md`.
- **2026-12-15 — Dependencias justificadas.** MinIO/S3 (entregas de archivos), `pg-boss` (trabajos programados sin Redis),
  `@hono/zod-openapi` (OpenAPI desde Zod), TanStack Router. Cualquier otra requiere aprobación.
- **2026-12-15 — Exámenes.** El servidor es la única autoridad: reloj del intento, envío automático y calificación.
  Las respuestas correctas nunca viajan al cliente antes de terminar el intento.
- **2026-12-15 — Idioma del código.** Identificadores en inglés con el glosario de `AGENTS.md` §15 (la beta usaba español).
- **2026-12-15 — Pruebas al mínimo (pedido del usuario).** Solo unitarias de reglas críticas y una prueba de autorización por
  módulo; sin E2E obligatorios; flujos comprobados a mano en el navegador. Ver `AGENTS.md` §10.
- **2026-12-15 — Carpeta.** El proyecto v1.0 vive en `ZynexCalificacines\` (nombre conservado por el usuario).
- **2026-12-15 — Director.** La sesión principal orquesta; flujo en `CLAUDE.md` («Flujo del director»).
- **2026-12-15 — Escuelas.** v1.0 arranca con **una escuela**, pero todo lleva `institution_id` desde el inicio para crecer a varias.
  El panel para dar de alta escuelas (rol `platform_admin`) queda para después.
- **2026-12-15 — Acceso.** Alumnos y docentes entran con **matrícula (o número de empleado) y contraseña** (plugin `username` de
  Better Auth). Sin correo obligatorio. La contraseña la restablece el administrador de la escuela; al primer ingreso se obliga a
  cambiarla.
- **2026-12-15 — Administración.** **Panel admin propio y sencillo** (rol `institution_admin`): alta manual e importación CSV/Excel
  de alumnos, docentes, grupos, materias e inscripciones.
- **2026-12-15 — pnpm.** Se instala con `npm.cmd install -g pnpm` (sin permisos de administrador).

- **2026-12-15 — Almacenamiento de desarrollo: SeaweedFS** en lugar de MinIO (sus imágenes ya no se descargan).
  Ver `docs/adr/0002-almacenamiento-s3-desarrollo.md`. El código usará solo la API S3.
- **2026-12-15 — TypeScript.** Paquetes con TS 7.0.2 (nativo). La raíz usa TS 6.0.3 únicamente para dependency-cruiser,
  que no soporta la API de TS 7.0 (sí la de 7.1, aún en RC). Al salir TS 7.1 estable, subir la raíz y quitar esta excepción.
- **2026-12-15 — Puertos propios.** API 3080, web 5180 (preview 5181), PostgreSQL 5433, S3 8333; todos en 127.0.0.1.
  Otros proyectos del usuario ocupan 3000/5173/5174.
- **2026-12-15 — Build de la API con tsup**, que empaqueta `@zynex/contracts` (TypeScript fuente sin compilar).
- **2026-12-15 — Revisión de arquitectura (subagente) aplicada.** La regla de dependencias dejaba pasar violaciones reales
  (subrutas como `hono/cors`, Zod y contratos en el dominio, presentación global, infraestructura→presentación, saltos vía
  `index.ts`). Se corrigió y se comprobó inyectando cada violación: todas se detectan. Convención de módulos:
  `<feature>.module.ts` con `create<Feature>Module` (solo `app.ts` lo importa), `createRouter()` para todos los routers,
  interfaz `Logger` en el kernel, errores 401/429 en el kernel, niveles educativos guardados en inglés (migración 0001).
- **Pendiente R2 (Fase 1):** puerto `UnitOfWork` + `DrizzleUnitOfWork` antes del primer caso de uso con escritura.
- **Pendiente R7 (antes del módulo de calificación):** ADR sobre la representación exacta de notas (centésimas enteras o
  decimal) para no acumular redondeos en coma flotante; convertir solo al mostrar.
- **2026-12-15 — Permisos de instalación (pnpm 12).** Solo `esbuild` puede ejecutar scripts (`allowBuilds`); se rechazó la
  instalación de «skills» que pedía `@tanstack/react-router`.

## Estado (2026-12-15) — Fase 0 terminada

- Monorepo pnpm: `apps/api`, `apps/web`, `packages/contracts`, `packages/config`. Repositorio git local (rama `main`), sin commits.
- Infra: `docker-compose.yml` con PostgreSQL 17.6 y SeaweedFS 3.97 (credenciales desde `.env` con `configs.content`).
- API: Hono + `@hono/zod-openapi` + Drizzle + Pino. Módulos `system` (health/ready con sondas a BD y S3; ejemplo de `system.module.ts`) y `grading`
  (regla `normalizeScore` / `convertScale` con 4 pruebas). Errores tipados → formato común; requestId, cabeceras seguras, CORS,
  OpenAPI en `/api/v1/openapi.json`. Migraciones 0000 (tabla `institutions`) y 0001 (niveles en inglés); seed «Colegio Demo Zynex».
- Web: React 19 + Vite 8 + Tailwind 4 con tokens ZYNEX, componentes estilo shadcn (Button, Card, Badge), TanStack Router y Query,
  menú del docente (secciones marcadas con su fase) y pantalla «Estado del sistema».
- Verificado: lint, typecheck, depcruise (y una violación de prueba detectada), 4 pruebas, build, endpoints con curl,
  estado degradado al apagar el almacenamiento, navegador a 1440 px y 390 px sin desplazamiento horizontal.
- Siguiente: **Fase 1 — acceso y escuela** (Better Auth con matrícula, roles, configuración institucional, panel admin con
  importación CSV). Las tablas de la Fase 1 llevan `institution_id`.

## Pendientes de decidir (con el cliente)

- Modelo de despliegue y proveedor (VPS, nube) y dominio.
- Límites de archivos por institución, retención de datos y aviso de privacidad.
- Formato exacto de la matrícula (para validarla) y del archivo de importación que usará la escuela.

## Trampas conocidas

- Windows: la política de ejecución bloquea los `.ps1`; usar `npm.cmd` / `pnpm` (instalado globalmente).
- Windows: al detener `pnpm dev`, a veces queda vivo un proceso de Vite o de la API ocupando 5180/3080. Revisar con
  `netstat -ano | grep -E ":(3080|5180) .*LISTEN"` y cerrar ese PID antes de volver a levantar.
- `.claude/settings.json` bloquea leer `.env` (también con `sed`). Para cambiar valores: editar `.env.example` y regenerar
  con `cp .env.example .env` (solo en desarrollo; nunca hay secretos reales en ese archivo).
- Las fechas de la beta se generan relativas a "hoy"; en pruebas usar el `Clock` inyectado, nunca la hora real.
- La escala 0–10/0–100 afecta mínimo aprobatorio, umbrales y actividades numéricas: no escribir "0 a 10" fijo.
