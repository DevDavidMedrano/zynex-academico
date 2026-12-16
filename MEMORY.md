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
- **2026-12-15 — Fase 2 (decisiones del usuario).** Se aprueba `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`.
  Equipos: **después** (Fase 2 solo «todo el grupo» o «alumnos específicos»). Al solicitar corrección **se conserva la nota
  anterior** (marcada «en corrección») hasta calificar la nueva versión (la beta la borraba).
- **2026-12-15 — Fase 2 (valores por defecto del director).** No se borra ni se cambia de grupo una actividad con entregas;
  publicación programada calculada por hora (sin pg-boss por ahora); 23:59 en la zona de la institución; abrir una entrega no
  cambia su estado (la revisión empieza al calificar, Fase 3); folio por institución y año `ZX-AAAA-NNNNNN`; la penalización
  por tardía se aplica al calificar (Fase 3). Especificación de la beta: informe del experto-dominio (44 casos de prueba).
- **2026-12-15 — Fase 2: archivos.** Subida directa con URL PUT firmada 5 min a una llave temporal
  `<inst>/incoming/<id>`; `confirm` verifica tamaño real y firma del tipo (primeros 512 bytes) y **copia a la llave final**
  `<inst>/<año>/<id>` (la URL vigente ya no puede reemplazar el contenido). Tipo MIME decidido por el servidor por la
  extensión; `Content-Disposition: attachment` va **firmado en el PUT** porque SeaweedFS ignora `response-*` y el REPLACE
  de metadatos al copiar (comprobado). Nombres sin caracteres de control ni bidi. Límites por usuario en PostgreSQL
  (`rate_limits`, `PostgresRateLimiter`): 30 subidas/min, 20 pendientes, 5 envíos/min por actividad. Limpieza horaria de
  subidas sin confirmar (>1 h) con `setInterval` en `index.ts` (pasar a pg-boss).
- **2026-12-15 — Fase 2: entregas.** El envío bloquea la fila de la entrega (`lockOrCreate`, `SELECT … FOR UPDATE`):
  envíos simultáneos e `Idempotency-Key` repetida devuelven el mismo comprobante. Transiciones en el dominio
  (`withNewVersion`, `withoutExemption`). El docente nunca ve borradores (404). No se puede quitar de los destinatarios a
  quien ya entregó; editar puntos/evaluación/clase se bloquea solo con versiones enviadas; borrar, con cualquier entrega.
  La vista del alumno usa una lista explícita de campos (`toStudentAssignmentDto`).
- **Excepción registrada (Fase 2):** las listas de actividades y el roster no están paginados (volumen de una clase);
  revisar al crecer. `GradeCell` usa valores EX/SC/NE en el contrato (el arquitecto sugiere `exempt/ungraded/missing`).
- **Pendientes Fase 2:** limpiar archivos `ready` que nunca se adjuntaron o se quitaron de una actividad; antivirus para
  ZIP/Office; en producción, identidad S3 de la API solo con lectura/escritura/borrado del bucket (hoy `Admin` en dev) y
  almacenamiento en un dominio distinto al de la app.
- **2026-12-15 — Fase 3 (decisiones del usuario).** Penalización por tardía **congelada al calificar** (se guarda el % y
  si la versión calificada fue tardía; cambiar la política después no altera notas). En corrección, la nota anterior
  **sigue contando y el alumno la ve** (etiqueta «en corrección»). Ponderación **por clase para todo el ciclo**, editable
  por el docente, 4 categorías fijas, suma 100. Rúbricas **como la beta** (criterio, descripción, máximo).
- **2026-12-15 — Fase 3 (valores por defecto del director).** Plantillas de rúbrica compartidas por la escuela; niveles
  cualitativos fijos (Excelente 10, Bueno 8.5, Suficiente 7, Insuficiente 5, en base 10 y escalados); no se califica a un
  exento; despublicar se permite y queda en bitácora (valor antes/después); «Todos los periodos» junta las actividades del
  ciclo (como la beta); el aporte por categoría se muestra redistribuido; riesgo solo por promedio hasta la Fase 5
  (asistencia); exportar a Excel/PDF y calendario quedan fuera.
- **2026-12-15 — Fase 3: reglas consolidadas tras las revisiones.** «Nota atrasada» en un solo lugar
  (`grading/domain isStaleGrade`: versión posterior a la calificada o versión tras un registro manual); bandeja con
  `inboxBucket`; estado de la entrega al calificar con `submissions/domain statusAfterGrading`. Una nota vigente (también
  un cero manual) **bloquea reenviar** salvo corrección (`decideSubmission(..., graded)`). Un **exento nunca muestra ni
  cuenta nota** (aunque la tuviera) y no se publica en lote; quitar el exento con nota restaura «calificada/en revisión».
  La publicación en lote omite notas atrasadas, de exentos o que requieren revisión por cambio de rúbrica. `publishedAt`
  conserva la primera publicación. Las vistas de nota para entregas las calcula `GetGradeViewsUseCase` (stale y exempt).
- **Pendientes de arquitectura (Fase 3, no bloqueantes):** un ayudante único `late<T>()` para las tres referencias tardías
  de `app.ts` (+ ADR breve); `weightings.getMany` y `Map`/`Set` en `GetMyGrades`/concentrado; `forTeacherMany` y
  `setStatusMany` en la publicación en lote; paginación de la bandeja; un solo tipo de categoría (`GradeCategory`) y una sola
  validación de rúbrica (hoy en assignments y grading); `qualitativePointsMilli` con enteros; tipar `gradeScale` como 10|100.
- **2026-12-15 — Fase 4 (decisiones del usuario).** Varios intentos: cuenta **la nota más alta**. El alumno ve las
  respuestas correctas **solo con la nota publicada y después de la fecha límite** (el docente puede ocultarlas siempre).
  Palabras clave por **palabra o frase completa** (sin acentos ni mayúsculas). **No** hay «Solicitar corrección» en exámenes.
- **2026-12-15 — Fase 4 (valores por defecto del director).** Un intento en curso también bloquea editar preguntas; el
  intento es tardío si **empezó** después de la fecha límite; gracia de 10 s para respuestas que llegan tras el fin;
  publicación del examen «al calificar» o «en lote» (visibilidad individual/conjunto); no se borra un examen con intentos;
  puntos exactos en milésimas (selección múltiple sin redondear a centésimas; abiertas por claves al medio punto, como la
  beta); modo manual deja la nota pendiente (fuera del lote). Envío automático con **pg-boss** (aprobado en AGENTS) más
  comprobación al leer o guardar el intento.
- **2026-12-15 — Fase 4: integridad tras las revisiones.** Las correctas se revelan solo cuando el examen **cerró para
  todos** (`examClosesAt`: cierre definitivo, o fecha límite si bloquea tardías) + 10 s de gracia; con tardías permitidas y
  sin cierre nunca se revelan (la revisión de seguridad encontró que, con «tras la fecha límite» literal, un alumno con más
  intentos o un compañero aún presentando podía ver las correctas). Envío automático en `endsAt + 10 s` (trabajo pg-boss,
  barrido ordenado y tolerante a errores, y al leer/guardar/iniciar). El cierre de un intento vencido se confirma en su
  propia transacción antes de responder con error. Iniciar intentos se serializa con un bloqueo consultivo por alumno y
  examen. La nota del examen se liga a la última versión enviada (cuenta el mejor intento) y un intento del alumno no
  publica ni despublica una nota que el docente ya tocó. Solo las rutas de exámenes aceptan actividades de tipo examen.
- **Pendientes Fase 4 (bajos):** con intentos ilimitados y publicación automática, un alumno podría deducir respuestas
  probando (avisar al docente o mostrar la nota hasta el cierre); exigir duración o cierre cuando se permiten tardías;
  carrera entre editar preguntas e iniciar un intento (bloquear `quizzes` FOR UPDATE); `teacherGrades` en lote y
  `recipientIdsMany`; estados del alumno/resultados como funciones de dominio; renombrar `Attempt` → `QuizAttempt`.
- **2026-12-15 — Fase 5 (decisiones del usuario).** Exportaciones en **CSV** (UTF-8 con BOM, Excel lo abre) + vista
  imprimible para PDF (sin dependencias). Asistencia **por periodo** (fechas del periodo; «todo el ciclo» como opción).
  Pase de lista **sin fechas futuras**, correcciones de días pasados con **bitácora** y cada alumno con estado explícito
  («Todos presentes» solo ayuda a marcar). **Recordatorios 24 h antes** de la fecha límite (notificación en la app) solo a
  quien no ha entregado, por trabajo programado.
- **2026-12-15 — Fase 5 (valores por defecto del director).** Retardo y justificada cuentan como asistencia (beta); el
  umbral compara el % exacto (se muestra redondeado); sin registros = «—», nunca 0; la asistencia no afecta la nota;
  justifica el docente (sin archivo); mensajes solo texto docente ↔ alumno de sus clases (el alumno puede iniciar);
  avisos por clase (docente) e institucionales (admin), el autor puede borrarlos; seguimiento con la misma regla en Inicio y
  Reportes (promedio < umbral, asistencia < umbral, ≥ 2 no entregadas; periodo actual por defecto); notificaciones en la
  app para actividad/examen publicado (también al llegar la hora programada), entrega recibida, examen presentado,
  corrección solicitada, nota publicada (también automática de examen), aviso y mensaje; calendario mes + lista.
  Entrega en dos partes: 5a (asistencia, avisos, mensajes, notificaciones) y 5b (reportes, calendario, exportaciones).
- **2026-12-15 — Fase 5a (revisión de seguridad aplicada).** Cada mensaje guarda el docente de la clase al escribirse
  (`messages.teacher_id`, migración 0011 con relleno): si la clase cambia de docente, **el nuevo no lee conversaciones
  previas** con menores. La lista de hilos del docente omite alumnos dados de baja. Avisos institucionales: límite de 5 por
  hora por escuela (notifican a todos). Recordatorios excluyen exentos; el barrido de avisos tolera errores por actividad.
  Las notificaciones solo aceptan rutas internas como enlace. Migraciones 0009/0010: las actividades existentes no se
  anuncian de golpe (las programadas futuras sí).
- **Pendientes Fase 5 (decidir con el cliente):** retención y borrado de mensajes, avisos y notificaciones (LFPDPPP/ARCO;
  hoy `sender_id`/`author_id` con `restrict` impiden borrar usuarios con mensajes) + purga de notificaciones leídas;
  ¿el administrador modera avisos de clase?; fecha mínima del pase de lista (periodos cerrados); notificar al docente cuando
  un alumno presenta un examen (hoy solo lo ve en Resultados).
- **Pendientes de seguridad (revisión Fase 1, bajos):** llaves foráneas compuestas `(institution_id, id)` en courses/enrollments y
  ADR de RLS (§14.3); `SELECT … FOR UPDATE` al quitar el último admin (carrera); no enviar el número de empleado del docente al
  alumno; retención de bitácora y limpieza de sesiones vencidas; sesión más corta para alumnos si el cliente lo pide; hashes de la
  importación fuera de la transacción.
- **2026-12-15 — R7 resuelto: ADR 0003** (`docs/adr/0003-representacion-de-calificaciones.md`). Se guardan los puntos de la
  actividad en `numeric(7,3)`, nunca la nota convertida; en el dominio, milésimas enteras (`shared/kernel/decimal.ts`:
  `toMilli`, `fromMilli`, `milliToDecimalString`); derivados (normalizar, promedios) sin redondeo intermedio y sin guardarse;
  un único `roundForDisplay` al mostrar. `grading.convertScale`/`normalizeScore` ya no redondean.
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
- Fase 1 en commit 5b51f52 (rama `feat/fase-1-acceso`).

## Estado (2026-12-15) — Fase 2 terminada (rama `feat/fase-2-actividades`, sin commit)

- API: módulos `files` (subida firmada, verificación, descarga temporal, limpieza), `assignments` (crear, editar,
  programar, borrador, destinatarios, material de apoyo) y `submissions` (borrador, envío con folio, versiones, intentos,
  tardías, corrección con nuevo plazo, exentos). Migraciones 0004 (coursework) y 0005 (rate_limits). ADR 0003 aplicado.
- Web (`features/coursework`): docente `/actividades` (lista, creador/editor, detalle con tabla por alumno, revisión
  `/entregas/$id` con solicitud de corrección); alumno `/mis-actividades` (pestañas por estado, detalle con entrega,
  comprobante imprimible); «Próximas fechas límite» en Inicio. Fechas en la zona de la institución.
- Revisiones: arquitecto (sin bloqueantes; aplicados 1–5 y 7) y seguridad (sin críticos; aplicados los dos altos, los
  medios y los bajos 5, 6, 7, 9). Verificado: lint, typecheck, depcruise (201 módulos), 56 pruebas, build; subida real
  desde el navegador (CORS + cabeceras firmadas) y pantallas a 390/1440 px sin desplazamiento horizontal.
- Datos de prueba que quedan: actividad «PRUEBA UI entrega» (Matemáticas A, 2 versiones de ZX-2026-0001; no se puede borrar).
- Sin probar en navegador: impresión del comprobante, flujo completo de revisión/corrección con clic (sí por API).
- Fase 2 en commit cb3e691 (rama `feat/fase-2-actividades`).

## Estado (2026-12-15) — Fase 3 terminada (rama `feat/fase-3-calificacion`, sin commit)

- API: módulo `grading` (calificar numérica/cualitativa/rúbrica, registro manual y cero explícito, borrador/publicada,
  publicación en lote, recálculo por cambio de rúbrica, plantillas de la escuela, ponderación por clase, concentrado,
  bandeja, calificaciones del alumno, vistas de nota para entregas). Rúbrica en la actividad. Migración 0006.
- Web: `/evaluaciones` (bandeja con cola anterior/siguiente en Zustand), panel de calificar en `/entregas/$id`,
  `/calificaciones` (concentrado con ponderación editable), `/mis-calificaciones` (alumno), editor de rúbrica con plantillas,
  registro manual desde el detalle de la actividad, nota en el detalle del alumno y en «Mis materias».
- Revisiones: arquitecto (sin bloqueantes) y seguridad (sin críticos; aplicados A1, M1–M3, B1, B2, B5 y sus pruebas).
- Verificado: lint, typecheck, depcruise (226 módulos), 81 pruebas, build; pantallas en navegador a 1440/390/360 px.
- Datos de prueba: «PRUEBA UI rúbrica», «PRUEBA UI cualitativa» (Matemáticas A), plantilla «PRUEBA UI plantilla», notas de
  Juan/María y una entrega de María (folio ZX-2026-000049).
- Fase 3 en commit 4412bdc. Por decidir con el usuario (se conserva el comportamiento de la beta mientras tanto): ¿el rojo
  «reprobado» compara el valor redondeado que se ve (5.96 → «6.0» aprobado) o el exacto? ¿El final del concentrado del
  docente incluye borradores o solo publicadas?
## Estado (2026-12-15) — Fase 4 terminada (rama `feat/fase-4-examenes`, sin commit)

- API: módulo `exams` (cuestionario con única/múltiple/abierta, intentos con reloj del servidor, autoguardado, envío
  manual y automático con pg-boss + barrido + comprobación al leer, calificación automática, revisión manual, resultados).
  Actividad `evaluation = quiz` solo desde exámenes. Notas `pending`. Migración 0007. pg-boss crea sus colas en el esquema
  `pgboss` al arrancar la API.
- Web (`features/exams`): docente `/examenes` (lista, creador/editor con preguntas, resultados con exentar, revisión de
  intento); alumno `/mis-examenes` (lista y presentar con temporizador del servidor, autoguardado, comprobante y revisión).
  La bandeja «Evaluaciones» enlaza los exámenes a sus resultados.
- Revisiones: arquitecto (2 bloqueantes corregidos: edición con intentos y envío deshecho) y seguridad (1 crítico corregido:
  revelar correctas solo con el examen cerrado para todos; medios corregidos). Verificado: lint, typecheck, depcruise (265),
  100 pruebas, build; flujo completo en navegador a 1280/390/360 px, incluido el envío por tiempo.
- Datos de prueba: examen «PRUEBA UI Examen fracciones» (Matemáticas A) con intentos de ZX-2026-0001 y 0002.
- Sin probar en navegador: revisión de correctas del alumno tras el cierre, publicación programada, modo manual desde la UI.
- Fase 4 en commit c5c3324.
- **2026-12-15 — `main`** = v1.0 completa (fases 0–5, avance rápido a ebcc888). Las ramas `feat/fase-*` se conservan (también en GitHub). Remoto: `origin` = github.com/DevDavidMedrano/zynex-academico (privado).

## Estado (2026-12-15) — Fase 5 terminada: v1.0 completa (rama `feat/fase-5-seguimiento`, commit 16bef7f)

- API: módulos `attendance` (pase de lista sin fechas futuras con bitácora, % por periodo, vista del alumno),
  `messaging` (avisos de clase e institucionales, mensajes docente ↔ alumno con privacidad por docente, notificaciones y
  `Notifier` del kernel), `reports` (seguimiento con motivos, indicadores del docente, CSV). Notificaciones en actividades
  (al publicar y por trabajo cada 5 min: programadas y recordatorios de 24 h), entregas, correcciones y notas publicadas.
  Exportaciones CSV: concentrado, seguimiento y resultados de examen. Migraciones 0008–0011.
- Web: `/asistencia`, `/mi-asistencia`, `/avisos` (avisos y mensajes), `/mensajes/$courseId/$studentId`, campana de
  notificaciones, `/reportes` (CSV e impresión), `/calendario` (mes y lista, docente y alumno), tarjetas de seguimiento en el
  Inicio del docente, exportar en concentrado y resultados de examen.
- Revisiones: seguridad 5a (sin críticos/altos; aplicados privacidad de hilos, límites, recordatorios y enlaces) y
  arquitectura (sin bloqueantes; aplicados periodo coherente, paralelismo, regla única de asistencia, registro de fallos).
- Verificado: lint, typecheck, depcruise (312 módulos), 122 pruebas, build; pantallas en navegador a 360/390/1280–1440 px.
- Datos de prueba: avisos «PRUEBA UI …», mensajes «PRUEBA UI …» en el hilo de Juan Pérez (Matemáticas A), asistencia del
  15/12/2026 en Informática B.
- Pendientes menores: el calendario no marca días con ≥ 3 entregas ni guarda la vista en la URL; la impresión del concentrado
  con muchas actividades no gira la hoja; el título de `/avisos` del administrador dice «Avisos y mensajes».
- Siguiente (fuera de v1.0): despliegue (proveedor, dominio, HTTPS, respaldos), decisiones pendientes con el cliente (arriba),
  equipos en actividades, análisis por pregunta de exámenes, panel de plataforma para varias escuelas.

- **2026-12-15 — Codespaces (demostración).** `.devcontainer/` (Node 24 + Docker): `setup.sh` una vez (pnpm, infra,
  migraciones, seed) y `start.sh` al abrir (`pnpm dev`, puerto 5180 público). `.env` se genera con la URL del Codespace
  y un secreto propio. Nueva variable opcional `S3_PUBLIC_URL` (`/s3`): las URL firmadas se firman con `S3_ENDPOINT` y
  el navegador las usa por el proxy `/s3` de Vite (mismo origen). Probado localmente con `/s3`; en Codespaces lo prueba el usuario.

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
