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
- **2026-12-15 — R2 resuelto: UnitOfWork** en el kernel; implementación `createDbContext` (infrastructure/db/db-context.ts) con
  AsyncLocalStorage: dentro de `uow.run()` todos los repositorios usan la misma transacción vía `ctx.executor()`.
- **2026-12-15 — Fase 1: acceso.** Better Auth 1.7 + plugin `username` (validador propio: las matrículas llevan guiones).
  Tablas `users/sessions/accounts/verifications` compartidas con Better Auth; correo interno `<matricula>@<institutionId>.zynex.invalid`.
  Matrícula única global, comparada en minúsculas (`displayUsername` conserva la captura). Solo se montan
  `/api/auth/sign-in/username`, `/sign-out` (cuerpo `{}` obligatorio) y `/get-session`: el resto de Better Auth saltaría reglas y bitácora.
  Altas, restablecimiento y cambio de contraseña pasan por nuestros casos de uso (hash con `better-auth/crypto`).
  Contraseña temporal legible (CSPRNG) que se muestra una sola vez; `mustChangePassword` → 403 `PASSWORD_CHANGE_REQUIRED`.
  Desactivar/restablecer cierra sesiones; cuenta inactiva → 403 al iniciar sesión. Siempre queda ≥1 admin activo.
- **2026-12-15 — Límite de intentos (revisión de seguridad).** Dos capas: por IP 60/min en Better Auth (alto: un salón comparte
  IP pública) y **bloqueo por cuenta** en PostgreSQL (`attempt_throttles`, regla `afterFailure`: 5 fallos → 1 min, 10+ → 15 min),
  también en `/me/password`. La IP la pone `sign-in.handler.ts` desde el socket (cabecera interna `x-zynex-client-ip`); nunca se
  confía en `X-Forwarded-For` del cliente. En producción: `TRUSTED_PROXIES` = IP del nginx, que debe **sobrescribir** `X-Real-IP`.
- **2026-12-15 — Endurecimiento HTTP.** `originGuard` propio (toda mutación exige `Origin` = `WEB_ORIGIN`; `hono/csrf` no cubre
  JSON), cuerpo máx. 64 KB (5 MB en `/imports`), `Cache-Control: no-store` en `/api/*`, ids solo UUID (422), unicidad 23505 → 409,
  logs de errores sin mensaje ni parámetros SQL. Cookies `Secure` si `BETTER_AUTH_URL` es https. `rememberMe: false` por defecto
  (computadoras compartidas). Cambiar la contraseña cierra las demás sesiones. Importación de usuarios máx. 500 filas.
- **2026-12-15 — Escala de la institución:** mínimo y umbral en `numeric(6,3)`; `convertThreshold` exacto (65.25 ↔ 6.525),
  sin el redondeo a 2 decimales de la beta. La asistencia (%) no se convierte. Ojo: `grading.convertScale` redondea a 2;
  revisarlo con el ADR R7.
- **2026-12-15 — Estructura académica:** clase = materia × grupo × docente (única por materia y grupo); inscripción por clase es la
  única fuente de permisos del alumno. Docente ve solo sus clases; alumno las suyas sin la lista de compañeros; acceso ajeno → 404.
- **2026-12-15 — Importación CSV** (`POST /api/v1/imports`): el navegador convierte el archivo en filas; el servidor valida todo y
  aplica todo o nada; `dryRun` = vista previa; reimportar no duplica (omitidos). Excel → «Guardar como CSV UTF-8».
- **2026-12-15 — Pruebas de autorización** en `apps/api/src/authorization.int.test.ts` (necesita PostgreSQL con el seed; crea y
  borra una escuela ajena). Se comprobó inyectando un fallo de permisos: la prueba lo detecta.
- **2026-12-15 — Seed** con los datos de la beta: ADMIN-001, DOC-0142 Laura, DOC-0157 Roberto, ZX-2026-0001…0010, clases m1–m4.
  Contraseña de desarrollo en `SEED_PASSWORD` (.env.example).
- **Pendientes de seguridad (revisión Fase 1, bajos):** llaves foráneas compuestas `(institution_id, id)` en courses/enrollments y
  ADR de RLS (§14.3); `SELECT … FOR UPDATE` al quitar el último admin (carrera); no enviar el número de empleado del docente al
  alumno; retención de bitácora y limpieza de sesiones vencidas; sesión más corta para alumnos si el cliente lo pide; hashes de la
  importación fuera de la transacción.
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
- Fase 0 en commit cc76c85 (rama `feat/fase-0-base`).

## Estado (2026-12-15) — Fase 1 terminada (rama `feat/fase-1-acceso`, sin commit)

- API: módulos `identity` (Better Auth, usuarios, contraseñas, bloqueo por cuenta), `institutions` (configuración y periodos) y
  `academic` (grupos, materias, clases, inscripciones, importación). Migraciones 0002 (identidad y estructura académica) y 0003
  (`attempt_throttles`). Seed con los datos de la beta.
- Web: inicio de sesión, cambio de contraseña obligatorio, menús por rol, panel admin (usuarios, grupos y materias, clases,
  importación CSV con plantillas y vista previa, configuración y periodos), «Mis grupos» del docente y «Mis materias» del alumno.
  Terminología según el nivel (`features/institution/lib/terminology.ts`). Componentes propios: diálogo nativo, confirmación, tabla.
- Revisiones: arquitecto-clean (sin bloqueantes; aplicadas las recomendaciones 1–8 y 11) y revisor-seguridad (sin críticos;
  aplicados A1, A2, M1, M2, M4, M5, B1, B2, B3, B7, B8; los bajos restantes están en «Pendientes de seguridad»).
- Verificado: lint, typecheck, depcruise (138 módulos), 20 pruebas (unitarias + integración de autorización y seguridad), build;
  API con curl; pantallas en navegador a 360/390/1440 px sin desplazamiento horizontal.
- Sin probar con clic real: importación aplicada, inscribir/dar de baja y cambiar docente desde la web, guardar configuración
  (sí probados por API).
- Siguiente: **Fase 2 — actividades y entregas** (assignments, submissions, archivos en S3). Antes: ADR R7 de decimales.

## Pendientes de decidir (con el cliente)

- ¿Grupo base del alumno (atajo para inscribir en bloque)? ¿Co-docencia (dos docentes en una clase)? Hoy: no.
- Apertura y cierre de periodos con permisos (lo pide la propuesta); hoy solo nombre, fechas sin traslape y periodo actual.
- Logotipo, colores y zona horaria por institución (la zona ya existe en la tabla; falta en la interfaz).

- Modelo de despliegue y proveedor (VPS, nube) y dominio.
- Límites de archivos por institución, retención de datos y aviso de privacidad.
- Formato exacto de la matrícula (para validarla) y del archivo de importación que usará la escuela.

## Trampas conocidas

- Git Bash en Windows manda los acentos de los argumentos de curl en Latin-1: para probar la API con acentos usar
  `--data-binary @archivo.json` escrito con Node.
- Windows: la política de ejecución bloquea los `.ps1`; usar `npm.cmd` / `pnpm` (instalado globalmente).
- Windows: al detener `pnpm dev`, a veces queda vivo un proceso de Vite o de la API ocupando 5180/3080. Revisar con
  `netstat -ano | grep -E ":(3080|5180) .*LISTEN"` y cerrar ese PID antes de volver a levantar.
- `.claude/settings.json` bloquea leer `.env` (también con `sed`). Para cambiar valores: editar `.env.example` y regenerar
  con `cp .env.example .env` (solo en desarrollo; nunca hay secretos reales en ese archivo).
- Las fechas de la beta se generan relativas a "hoy"; en pruebas usar el `Clock` inyectado, nunca la hora real.
- La escala 0–10/0–100 afecta mínimo aprobatorio, umbrales y actividades numéricas: no escribir "0 a 10" fijo.
