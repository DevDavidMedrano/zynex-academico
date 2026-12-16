# ZYNEX Académico · v1.0

Plataforma de gestión y seguimiento académico (Dashboard Alumno y Dashboard Docente). Versión de producción.

## Punto de partida
- **Beta funcional (referencia de pantallas y reglas):** `../ZynexCalificacionesBeta/` (abrir `index.html`; reglas en su `README.md`).
- **Especificaciones del cliente:** `../inf/` (`ZYNEX_Propuesta_Mejora_Academica.pdf`, sección 07: requisitos de producción).

## Requisitos
- Node.js 22 o superior (probado con 24), pnpm 12 (`npm.cmd install -g pnpm`), Docker Desktop con WSL2, Git.

## Arranque en desarrollo
```bash
cp .env.example .env      # solo la primera vez; valores de desarrollo
pnpm install
pnpm infra:up             # PostgreSQL (127.0.0.1:5433) y almacenamiento S3 (127.0.0.1:8333)
pnpm db:migrate
pnpm db:seed
pnpm dev                  # API http://localhost:3080 · Web http://localhost:5180
```
- Estado de la API: http://localhost:3080/api/v1/health y `/api/v1/ready`.
- Documentación OpenAPI: http://localhost:3080/api/v1/openapi.json.
- Puertos propios (3080/5180) para no chocar con otros proyectos locales que usan 3000/5173/5174.

## Probar en GitHub Codespaces

1. En GitHub: **Code → Codespaces → Create codespace on main**.
2. La primera vez instala dependencias, levanta PostgreSQL y el almacenamiento, aplica migraciones y carga los datos
   ficticios (unos minutos). Después arranca la app sola y abre la pestaña del puerto **5180**.
3. Para compartir el enlace, el puerto 5180 debe ser **público** (el script lo intenta; si no, en la pestaña «Puertos»:
   clic derecho → Visibilidad del puerto → Pública).
4. Usuarios de prueba: `ADMIN-001`, `DOC-0142`, `DOC-0157`, `ZX-2026-0001`…`0010`, contraseña `SEED_PASSWORD` de `.env.example`.

Es solo para demostración: el enlace vive mientras el Codespace está encendido y usa datos ficticios.

## Comandos
| Comando | Qué hace |
|---|---|
| `pnpm dev` | API (tsx watch) y web (Vite) en paralelo |
| `pnpm lint` / `pnpm format` | Biome: revisar / corregir formato y reglas |
| `pnpm typecheck` | TypeScript estricto en todos los paquetes |
| `pnpm depcruise` | Regla de dependencias de Clean Architecture |
| `pnpm test` | Pruebas mínimas (Vitest) |
| `pnpm build` | Build de API (tsup) y web (Vite) |
| `pnpm db:generate` / `db:migrate` / `db:seed` | Migraciones Drizzle y datos de ejemplo |
| `pnpm infra:up` / `infra:down` | Levantar / detener PostgreSQL y almacenamiento |

## Estructura
```text
apps/api            Hono + Drizzle (Clean Architecture: modules/<feature>/{domain,application,infrastructure,presentation})
apps/web            React + Vite + Tailwind + shadcn/ui + TanStack Router/Query
packages/contracts  Esquemas Zod compartidos (API ↔ web)
packages/config     tsconfig base y reglas de dependency-cruiser
docs/adr            Decisiones de arquitectura
```

## Archivos de trabajo
| Archivo | Para qué |
|---|---|
| `AGENTS.md` | Estándar de desarrollo (stack, Clean Architecture, seguridad, pruebas) y reglas del proyecto. |
| `MEMORY.md` | Estado, decisiones con fecha y pendientes. Se actualiza al terminar cada tarea. |
| `CLAUDE.md` | Entrada para Claude Code: importa `AGENTS.md` y `MEMORY.md`; flujo del director. |
| `.claude/agents/` | Subagentes: `arquitecto-clean`, `revisor-seguridad`, `experto-dominio`, `escritor-pruebas`, `disenador-ui`. |
| `.claude/skills/` | Procedimientos: `nuevo-modulo`, `caso-de-uso`, `regla-de-negocio`, `migracion-drizzle`, `verificar`, `nuevo-adr`. |
| `.claude/settings.json` | Permisos: verificaciones permitidas; `.env`, `push` y `drizzle-kit push` bloqueados. |
| `docs/adr/` | 0001 Clean Architecture en monolito modular · 0002 almacenamiento S3 de desarrollo (SeaweedFS). |
