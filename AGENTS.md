# AGENTS.md — ZYNEX Académico v1.0

Basado en `C:\Users\David\Desktop\Claude\PlantillaV1.1\AGENTS.md` (estándar Full Stack v1.1).
Las secciones 1–13 son el estándar con la sección 3 reforzada; las secciones 14 en adelante son específicas de este proyecto.
Ante conflicto, manda lo específico del proyecto.

## 1. Propósito

Estas instrucciones aplican a agentes de programación y colaboradores. Construir aplicaciones seguras, mantenibles, accesibles y escalables. Respetar las convenciones existentes del repositorio; no introducir dependencias ni cambiar la arquitectura sin justificación. Ante conflictos, comunicar el problema antes de realizar cambios estructurales.

## 2. Stack tecnológico obligatorio

| Capa                    | Tecnología                              |
| ----------------------- | --------------------------------------- |
| Lenguaje                | TypeScript estricto, frontend y backend |
| Backend                 | Node.js + Hono                          |
| Frontend                | React + Vite                            |
| Formularios             | React Hook Form + Zod                   |
| Estado remoto           | TanStack Query                          |
| Estado local compartido | Zustand                                 |
| Base de datos           | PostgreSQL                              |
| Persistencia            | Drizzle ORM + Drizzle Kit               |
| Autenticación           | Better Auth                             |
| UI                      | shadcn/ui + Tailwind CSS                |
| Infraestructura         | Docker + Docker Compose                 |

Herramientas recomendadas: pnpm, Biome, Vitest, Playwright, OpenAPI y Pino. TanStack Router si se necesita enrutamiento y no existe una solución previa. Redis, almacenamiento S3/MinIO y Turborepo únicamente cuando los requisitos lo justifiquen. Utilizar versiones compatibles y respetar el lockfile.

**Justificadas en este proyecto (ver sección 14):** almacenamiento S3/MinIO (los alumnos suben archivos), TanStack Router, `@hono/zod-openapi` para generar OpenAPI desde los esquemas Zod, `pg-boss` para trabajos programados (usa PostgreSQL; evita agregar Redis) y `dependency-cruiser` para verificar la regla de dependencias. Cualquier otra dependencia requiere aprobación.

## 3. Arquitectura: Clean Architecture (obligatoria)

Monolito modular con Clean Architecture y principios SOLID. Evitar microservicios prematuros y abstracciones innecesarias.

### 3.1 Capas y regla de dependencias

| Capa                    | Contiene                                                                                  | Puede importar                                       | Nunca importa                                                                    |
| ----------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------- |
| **Dominio**             | Entidades, value objects, reglas de negocio puras, errores de dominio, eventos de dominio | Solo dominio (y utilidades puras de `shared/kernel`) | Hono, Drizzle, Better Auth, Zod HTTP, `process.env`, fechas del sistema directas |
| **Aplicación**          | Casos de uso, puertos (interfaces de repositorios y servicios), DTO internos              | Dominio                                              | Infraestructura, presentación, frameworks                                        |
| **Infraestructura**     | Repositorios Drizzle, almacenamiento S3, correo, reloj, colas, mapeadores BD ↔ dominio    | Aplicación y dominio                                 | Presentación                                                                     |
| **Presentación**        | Rutas Hono, middleware, validación HTTP con Zod, mapeo de errores a HTTP                  | Aplicación (casos de uso) y contratos                | Repositorios o Drizzle directamente                                              |
| **Raíz de composición** | `app.ts` / `container.ts`: crea implementaciones e inyecta dependencias                   | Todo                                                 | —                                                                                |

- Las dependencias siempre apuntan hacia el dominio. La regla se verifica en CI con `dependency-cruiser`; una violación rompe el build.
- Las reglas de negocio viven en el dominio (por ejemplo: cálculo de la calificación ponderada, estado de una entrega, calificación automática de un examen). Nunca en rutas, componentes React ni consultas SQL.
- La aplicación define los **puertos**, por ejemplo `SubmissionRepository`, `FileStorage`, `Clock`, `IdGenerator`, `JobScheduler`. La infraestructura los implementa (`DrizzleSubmissionRepository`, `S3FileStorage`, `SystemClock`).
- El tiempo y los identificadores se inyectan (`Clock`, `IdGenerator`) para que las reglas con fechas límite sean probables sin depender de la hora real.

### 3.2 Convenciones dentro de cada módulo

```text
modules/<feature>/
  domain/          <entity>.ts, <value-object>.ts, <feature>.errors.ts, <feature>.policy.ts
  application/     <verb-noun>.use-case.ts, ports/<name>.port.ts, dto/
  infrastructure/  drizzle-<name>.repository.ts, <name>.mapper.ts
  presentation/    <feature>.routes.ts, <feature>.schemas.ts
  index.ts         API pública: solo dominio y aplicación (tipos, DTO, fachada); NUNCA infraestructura ni rutas
  <feature>.module.ts  create<Feature>Module(deps) → { router, api }: construye adaptadores y casos de uso
```

- Un caso de uso por archivo, con un único método `execute(input)`; recibe sus puertos por constructor.
- Los módulos se comunican por su `index.ts` (casos de uso o eventos de dominio), nunca importando internos de otro módulo.
- **Composición:** cada módulo expone `create<Feature>Module(deps)` en `<feature>.module.ts`; solo `app.ts` lo importa (regla de
  dependency-cruiser) y monta `module.router` en `/api/v1`. Los routers se crean con `createRouter()`
  (`presentation/http/create-router.ts`) para heredar el formato común de errores de validación.
- **Logger:** aplicación y presentación dependen de la interfaz `Logger` de `shared/kernel`, no de pino.
- **Hora del sistema:** prohibida en dominio, aplicación y kernel (`new Date()`, `Date.now()`, `process`); lo revisan
  `check-pure-layers.mjs` y Biome dentro de `pnpm depcruise` / `pnpm lint`.
- **Errores:** el dominio lanza errores tipados (`DeadlinePassedError`, `ForbiddenError`, `NotFoundError`…). La presentación los traduce a HTTP en un único manejador. No usar `throw new Error("texto")` para reglas de negocio.
- **Transacciones:** se coordinan desde la aplicación mediante un puerto `UnitOfWork`. El dominio no sabe de transacciones.
- **Mapeadores:** las filas de Drizzle nunca salen de infraestructura; se convierten a entidades del dominio y a DTO públicos.

### 3.3 Frontend

Organización por funcionalidades (`features/<feature>/` con `components/`, `hooks/`, `api/`, `schemas/`). Los componentes no contienen reglas de negocio: muestran datos y llaman hooks. Las reglas que el usuario necesita ver antes de enviar (por ejemplo, la suma de ponderaciones = 100 %) se validan con el **mismo esquema Zod** de `packages/contracts` y se vuelven a validar en el servidor.

### 3.4 Estructura

```text
apps/
  api/src/
    modules/<feature>/{domain,application,infrastructure,presentation}
    infrastructure/{db,storage,jobs,logger}
    shared/kernel/
    app.ts            raíz de composición
    index.ts
  web/src/
    features/<feature>/
    components/ui/    shadcn/ui
    routes/
    lib/
    stores/           Zustand (solo estado de interfaz)
packages/
  contracts/          esquemas Zod y DTO públicos compartidos
  config/             tsconfig, biome, dependency-cruiser
docs/
  adr/                decisiones de arquitectura
```
Adaptar al tamaño del proyecto. No reorganizar sin autorización.

## 4. TypeScript y calidad

- Activar `strict`; evitar `any`, `@ts-ignore` y conversiones de tipo inseguras. Usar `unknown` y validación cuando corresponda.
- Preferir funciones pequeñas, nombres descriptivos y composición sobre herencia.
- Código e identificadores en inglés; interfaz en español. Usar el glosario de la sección 15. Comentarios para explicar decisiones, no repetir código.
- Evitar duplicación, código muerto, valores mágicos y dependencias circulares.
- No ocultar errores ni desactivar pruebas para conseguir una compilación exitosa.

## 5. Backend y API

- Usar Hono para rutas REST, middleware y manejo centralizado de errores. Prefijo de versión: `/api/v1`.
- Validar parámetros, query y body con Zod; nunca confiar en el cliente. Generar OpenAPI desde esos esquemas.
- Separar controladores, casos de uso y repositorios. Usar DTO explícitos.
- Utilizar códigos HTTP apropiados: 200, 201, 204, 400/422, 401, 403, 404, 409, 429 y 500 según corresponda.
- Formato de errores: `{ error: { code, message, details } }`; mensajes en español para el usuario, `code` estable en inglés. No exponer stack traces ni información sensible.
- Implementar paginación, filtros y ordenamiento validados para colecciones grandes.
- Aplicar transacciones e idempotencia donde las operaciones críticas lo requieran (entregas, envío de examen, publicación de notas en lote): aceptar una `Idempotency-Key`.
- Registrar eventos estructurados sin contraseñas, tokens ni datos personales innecesarios.

## 6. Frontend

- Usar componentes funcionales y hooks de React. Mantener componentes pequeños y accesibles.
- Usar React Hook Form para formularios y Zod para esquemas; validar nuevamente en backend.
- TanStack Query es la fuente de estado remoto: query keys consistentes, invalidar después de mutaciones y manejar carga, errores y estados vacíos.
- Zustand es para estado global de interfaz (por ejemplo, el filtro de grupo del docente); no duplicar la caché de TanStack Query ni almacenar credenciales.
- Preferir estado local de React cuando no sea necesario compartirlo.
- Usar shadcn/ui y Tailwind CSS con los tokens de la marca ZYNEX (sección 14.6). Evitar estilos arbitrarios repetidos.
- Diseñar mobile-first; accesibilidad WCAG 2.2 AA: contraste, navegación por teclado, foco visible, etiquetas y estados con texto además de color.
- Mostrar confirmaciones para acciones destructivas y prevenir envíos duplicados.
- No asumir que ocultar un botón equivale a aplicar permisos.

## 7. PostgreSQL y Drizzle

- Definir esquemas, relaciones, claves foráneas, restricciones e índices según consultas reales.
- Utilizar Drizzle ORM y migraciones versionadas mediante Drizzle Kit.
- No modificar migraciones ya aplicadas ni ejecutar `push` sobre producción.
- Usar consultas parametrizadas; evitar concatenar SQL con entradas del usuario.
- Prevenir N+1 y seleccionar únicamente columnas necesarias.
- Fechas: `timestamptz` en UTC para instantes; mostrar en la zona horaria de la institución.
- Calificaciones y puntos: `numeric` con precisión definida (no punto flotante). Ver sección 16.
- Definir políticas de respaldo, restauración y retención.
- Solicitar autorización antes de migraciones destructivas o cambios sobre datos reales.

## 8. Autenticación y seguridad

- Usar Better Auth para autenticación y sesiones; no implementar criptografía ni autenticación casera.
- Verificar sesiones y permisos en el servidor en cada operación protegida. RBAC más autorización a nivel de recurso (ver sección 14.2).
- Multi-institución: verificar la pertenencia a la institución en cada acceso; nunca confiar en un `institutionId` enviado por el cliente (ver sección 14.3).
- Cookies HttpOnly, Secure en producción y SameSite adecuado; CORS restringido; protección CSRF según el flujo.
- Rate limiting en inicio de sesión, recuperación de acceso, subida de archivos y envío de exámenes. HTTPS en producción y mínimo privilegio.
- Validar archivos por tamaño, tipo y contenido real (firma del archivo, no solo la extensión).
- Secretos en variables de entorno o gestor de secretos. Nunca en Git, logs o bundles del frontend.
- Datos de menores: ver sección 17.

## 9. Docker y configuración

- Docker Compose para desarrollo local: `api`, `web`, `postgres` y `minio`.
- Imágenes con versiones fijadas, builds multietapa y usuarios sin privilegios cuando sea viable.
- Health checks (`/health` vivo, `/ready` con base de datos y almacenamiento), volúmenes persistentes y redes internas. No exponer PostgreSQL ni MinIO públicamente en producción.
- Incluir `.dockerignore`, `.env.example` sin secretos y validación de configuración con Zod al iniciar.
- Separar configuración de desarrollo, pruebas y producción. Los seeds usan los datos ficticios de la beta; nunca datos reales.
- Documentar despliegue, migraciones, respaldo y rollback. No ejecutar despliegues reales sin autorización.

## 10. Pruebas y verificación (mínimo necesario — decisión del usuario 2026-12-15)

El usuario pidió pruebas al mínimo posible para avanzar rápido. Solo son obligatorias:

- **Unitarias (Vitest) de las reglas que, si fallan, dan una calificación o un acceso incorrecto:** calificación ponderada,
  conversión de escala, calificación automática de exámenes y política de entregas/fechas límite (sección 16). Pocos casos,
  tomados de la beta.
- **Una prueba de integración de autorización por módulo:** un usuario de otro grupo u otra institución recibe 403/404.
- Sin E2E obligatorios. Los flujos de la sección 14.5 se comprueban a mano en el navegador al terminar cada fase (o con una sola
  prueba de humo de Playwright si se decide más adelante).
- No escribir pruebas para código trivial (mapeadores, rutas sin lógica, componentes de presentación).

Siempre antes de finalizar: lint, typecheck, `dependency-cruiser` y build, más las pruebas existentes. No inventar resultados;
si alguna comprobación no puede ejecutarse, informar cuál y por qué.

## 11. Flujo obligatorio para agentes

1. Leer este archivo, README, manifests, lockfile, configuración y convenciones relevantes.
2. Identificar requisitos, archivos afectados y riesgos; solicitar aclaración si una decisión importante es ambigua.
3. Proponer un plan breve para cambios complejos. Para cambios pequeños, proceder directamente.
4. Implementar el cambio mínimo completo, respetando contratos y compatibilidad existente.
5. Agregar o actualizar pruebas, migraciones y documentación; registrar un ADR si cambia la arquitectura.
6. Ejecutar verificaciones disponibles y revisar el diff.
7. Entregar resumen de cambios, archivos relevantes, pruebas ejecutadas, resultados, limitaciones y pasos pendientes.

## 12. Restricciones operativas

- No sobrescribir cambios ajenos ni revertir archivos no relacionados.
- No instalar dependencias, cambiar versiones mayores o sustituir tecnologías sin necesidad justificada; pedir aprobación para cambios estructurales.
- No ejecutar comandos destructivos, borrar bases de datos, publicar secretos, hacer push o desplegar sin autorización explícita.
- No inventar endpoints, requisitos, resultados de pruebas ni funcionalidades implementadas.
- No dejar mocks o TODO como sustituto silencioso de funcionalidad requerida.
- No introducir servicios de pago o infraestructura adicional sin aprobación.

## 13. Definición de terminado

Una tarea está terminada cuando satisface los requisitos acordados, respeta la arquitectura (incluida la regla de dependencias), valida entradas, protege recursos, contempla estados de interfaz, incluye pruebas pertinentes y documentación actualizada, y supera las verificaciones disponibles. Cualquier excepción debe quedar explícita en el informe final.

---

## 14. Proyecto: ZYNEX Académico

Plataforma de gestión y seguimiento académico con dos experiencias principales (Alumno y Docente), adaptable de primaria a universidad.

**Referencias obligatorias:**

- Beta funcional: `../ZynexCalificacionesBeta/` (abrir `index.html`). Es la especificación de pantallas, flujos y reglas. Su `README.md` resume las reglas de negocio.
- Propuestas: `../inf/Propuesta_modulos_academicos_con_mockups.pdf` y `../inf/ZYNEX_Propuesta_Mejora_Academica.pdf` (la sección 07 lista los requisitos de producción).
- Si la beta y este archivo difieren, preguntar antes de implementar.

### 14.1 Módulos (monolito modular)

`institutions` (configuración, periodos, escala) · `identity` (usuarios, roles; Better Auth) · `academic` (grupos, materias, inscripciones, asignaciones docentes) · `assignments` (actividades, rúbricas, plantillas) · `submissions` (entregas, versiones, folios, borradores) · `exams` (cuestionarios, intentos, respuestas) · `grading` (notas, ponderaciones, publicación, recálculo) · `attendance` · `messaging` (avisos, mensajes, notificaciones) · `reports` · `files` · `audit`.

### 14.2 Roles y permisos (verificados en el servidor)

| Rol                                                                                       | Alcance                                                                                                                                             |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `student`                                                                                 | Solo sus datos: actividades de sus grupos, sus entregas, sus notas publicadas, su asistencia. Nunca ve notas en borrador ni observaciones privadas. |
| `teacher`                                                                                 | Solo los grupos que tiene asignados: crear y calificar, asistencia, reportes.                                                                       |
| `institution_admin`                                                                       | Usuarios, grupos, periodos y configuración de su institución.                                                                                       |
| `platform_admin`                                                                          | Alta de instituciones y soporte; sin acceso a contenido académico salvo autorización registrada.                                                    |
| Tutor o padre de familia: fuera del alcance de v1.0 (la propuesta lo deja como opcional). |

### 14.3 Multi-institución

- Toda tabla de negocio lleva `institution_id`. Los repositorios filtran siempre por la institución de la sesión, no por la enviada por el cliente.
- Pruebas de integración obligatorias que intenten leer y modificar datos de otra institución y de otro grupo, y esperen 403/404.
- Evaluar Row-Level Security de PostgreSQL como segunda barrera (registrar la decisión en un ADR).

### 14.4 Archivos

- MinIO en desarrollo y almacenamiento compatible con S3 en producción. Buckets privados.
- Subida con URL prefirmada y de corta duración; la entrega solo se confirma cuando el servidor verifica que el archivo existe y es válido.
- Validar tipo real, tamaño y cantidad según la configuración de la institución. Descarga solo con URL temporal tras verificar permisos.
- La base de datos guarda metadatos y referencias, no el archivo.

### 14.5 Flujos críticos (se comprueban a mano en el navegador; ver §10)

1. Docente crea y publica una actividad; el alumno la ve, guarda borrador, entrega y recibe folio.
2. Docente califica con rúbrica, guarda borrador, publica en lote; el alumno recibe notificación y ve la nota.
3. Docente solicita corrección con nuevo plazo; el alumno envía la versión 2 y se conserva la 1.
4. Docente crea un examen; el alumno lo presenta, se agota el tiempo y el servidor lo envía; la calificación automática coincide con la regla.
5. Cambio de escala 0–10 ↔ 0–100 sin pérdida de precisión.
6. Un docente no puede ver ni modificar grupos ajenos; un alumno no puede ver datos de otro alumno.

### 14.6 Marca e interfaz

- Logo: `C:\Users\David\Desktop\Proyectos\ZYNEX\LogoZynex.jpeg`. Colores: menú `#1C1D21`, acciones `#F7B924`, fondo `#F7F7F5`, éxito `#16A34A`, pendiente `#EA7A0B`. Tipografía Inter.
- La terminología y la escala dependen de la institución (Grupo/Sección, Parcial/Bimestre, 0–10/0–100). Nunca escribir "0 a 10" fijo en la interfaz.

## 15. Glosario (lenguaje ubicuo)

| Interfaz (es)                                                | Código (en)                                                    |
| ------------------------------------------------------------ | -------------------------------------------------------------- |
| Institución                                                  | `Institution`                                                  |
| Periodo (parcial, bimestre…)                                 | `Term`                                                         |
| Grupo / Sección                                              | `Group`                                                        |
| Materia                                                      | `Subject`                                                      |
| Docente · Alumno                                             | `Teacher` · `Student`                                          |
| Actividad (tarea, práctica, proyecto, examen, participación) | `Assignment` (`kind`)                                          |
| Entrega · Versión · Borrador · Folio                         | `Submission` · `SubmissionVersion` · `Draft` · `ReceiptNumber` |
| Examen en línea · Pregunta · Opción · Intento                | `Quiz` · `Question` · `Option` · `QuizAttempt`                 |
| Rúbrica · Criterio · Plantilla                               | `Rubric` · `Criterion` · `RubricTemplate`                      |
| Calificación · Ponderación · Categoría                       | `Grade` · `Weighting` · `GradeCategory`                        |
| Retroalimentación · Observación privada                      | `Feedback` · `PrivateNote`                                     |
| Corrección solicitada                                        | `RevisionRequest`                                              |
| Exento · No entregado · Sin calificar                        | `Exempt` · `Missing` · `Ungraded`                              |
| Asistencia (presente, retardo, falta, justificada)           | `Attendance` (`present`, `late`, `absent`, `excused`)          |
| Aviso · Mensaje · Notificación                               | `Announcement` · `Message` · `Notification`                    |
| Bitácora                                                     | `AuditLog`                                                     |

## 16. Reglas de negocio (dominio; con pruebas unitarias)

- **Entrega:** el borrador no cuenta; se confirma solo si se guardó; cada envío crea una versión con folio; entregas tardías según la política (permitir, bloquear o penalizar con %); cierre definitivo; intentos máximos; la corrección abre un nuevo plazo y conserva las versiones.
- **Estados:** pendiente, entregada, tardía, en revisión, en corrección, calificada, vencida, exenta (más borrador, programada y presencial para actividades).
- **Calificación final:** promedio por categoría × peso; los pesos suman 100; las categorías sin notas no cuentan y su peso se redistribuye. Sin calificar, no entregado y exento **no** se convierten en cero; el cero es explícito.
- **Escala:** la institución elige 0–10 o 0–100; las notas se guardan normalizadas con `numeric` y se convierten al mostrar; el mínimo aprobatorio y los umbrales se convierten con la escala.
- **Rúbricas:** el puntaje máximo es la suma de los criterios; al editar una rúbrica con notas, se recalculan; los criterios nuevos dejan la nota en borrador.
- **Exámenes:** opción única todo o nada; selección múltiple `max(0, (aciertos − errores) / correctas) × puntos`; abiertas por palabras clave (normalizando acentos y mayúsculas) o revisión manual; con exámenes presentados, las preguntas quedan bloqueadas.
- **Fechas límite:** obligatorias; no pueden estar en el pasado al crear; se evalúan en el servidor con el `Clock` inyectado.

## 17. Integridad de exámenes y datos de menores

- **Exámenes:** el servidor es la única autoridad. El reloj del intento corre en el servidor (`startedAt` + duración); el envío automático al agotarse el tiempo lo hace un trabajo programado (`pg-boss`), no el navegador. Las respuestas correctas, palabras clave y respuestas esperadas **nunca** se envían al cliente antes de que el intento termine y el docente permita verlas. La calificación automática solo se calcula en el servidor.
- **Trabajos programados (`pg-boss`):** publicación programada, cierre de exámenes, recordatorios de fechas límite. Deben ser idempotentes.
- **Bitácora:** registrar quién hizo qué y cuándo en notas, publicaciones, correcciones, exentos, cambios de rúbrica y de configuración. Solo inserción; nunca se edita.
- **Datos de menores:** recopilar lo mínimo; cuentas creadas por la institución; mensajes solo entre docente y alumno de sus grupos; aviso de privacidad conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (México); definir retención y eliminación; exportación de datos a solicitud. No usar datos de alumnos para entrenar modelos ni enviarlos a terceros sin autorización.

## 18. Operación y calidad continua

- **Git:** rama `main` protegida; ramas `feat/…`, `fix/…`; Conventional Commits en español o inglés de forma consistente.
- **CI (GitHub Actions):** lint (Biome), typecheck, `dependency-cruiser`, Vitest y build en cada pull request.
- **ADR:** toda decisión de arquitectura se registra en `docs/adr/NNNN-titulo.md` (contexto, decisión, consecuencias).
- **Observabilidad:** logs JSON con Pino y `requestId` por petición; sin datos personales en los logs.
- **Entorno Windows:** usar `npm.cmd`/`pnpm` vía Corepack (la política de ejecución bloquea los `.ps1`); Docker Desktop con WSL2.
- **Rendimiento:** paginación en todas las listas; objetivo p95 < 300 ms en endpoints de lectura con datos de un grupo típico.
