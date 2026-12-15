/**
 * Regla de dependencias de Clean Architecture (AGENTS.md §3).
 * Se ejecuta con `pnpm depcruise`; cualquier violación rompe la verificación.
 *
 * Los paquetes se detectan tanto por su ruta resuelta (`node_modules/<pkg>/`) como por el nombre tal cual se importa
 * (`hono/cors`), y `@zynex/contracts` también por su ruta real (`packages/contracts/`).
 * Lo que depcruise no puede ver (process.env, new Date(), Date.now()) lo revisa Biome (overrides en biome.json).
 */
const SRC = "^apps/api/src";
const MOD = `${SRC}/modules/[^/]+`;
/** Coincide con un paquete importado por nombre o resuelto dentro de node_modules. */
const pkg = (names) => `(^|node_modules/)(${names})(/|$)`;
/** Paquetes con scope (@scope/cualquier-paquete). */
const scope = (name) => `(^|node_modules/)${name}/`;

const FRAMEWORKS = [
  pkg("hono|drizzle-orm|drizzle-kit|postgres|pino|better-auth|pg-boss"),
  scope("@hono"),
  scope("@aws-sdk"),
];
const VALIDATION_AND_CONTRACTS = [pkg("zod|@zynex/contracts"), "^packages/contracts/"];
const OUTER_LAYERS = [`${MOD}/(application|infrastructure|presentation)/`, `${SRC}/(infrastructure|presentation)/`];

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "domain-is-pure",
      comment:
        "El dominio solo depende del dominio y de shared/kernel: sin capas externas, frameworks, Zod ni contratos HTTP.",
      severity: "error",
      from: { path: `${MOD}/domain/` },
      to: { path: [...OUTER_LAYERS, ...FRAMEWORKS, ...VALIDATION_AND_CONTRACTS] },
    },
    {
      name: "domain-no-node-builtins",
      comment: "El dominio no usa módulos de Node (fs, crypto, process…): el tiempo y los IDs llegan por puertos.",
      severity: "error",
      from: { path: `${MOD}/domain/` },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "application-no-outer-layers",
      comment:
        "La aplicación orquesta con puertos: sin infraestructura, presentación, frameworks, Zod ni contratos HTTP.",
      severity: "error",
      from: { path: `${MOD}/application/` },
      to: {
        path: [
          `${MOD}/(infrastructure|presentation)/`,
          `${SRC}/(infrastructure|presentation)/`,
          ...FRAMEWORKS,
          ...VALIDATION_AND_CONTRACTS,
        ],
      },
    },
    {
      name: "application-no-node-builtins",
      severity: "error",
      from: { path: `${MOD}/application/` },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "presentation-no-infrastructure",
      comment:
        "Las rutas (de módulo o globales) llaman casos de uso; nunca repositorios, adaptadores ni la base de datos.",
      severity: "error",
      from: { path: [`${SRC}/presentation/`, `${MOD}/presentation/`] },
      to: {
        path: [
          `${MOD}/infrastructure/`,
          `${SRC}/infrastructure/`,
          pkg("drizzle-orm|postgres|pg-boss|pino"),
          scope("@aws-sdk"),
        ],
      },
    },
    {
      name: "infrastructure-no-presentation",
      comment: "Los adaptadores no conocen las rutas HTTP.",
      severity: "error",
      from: { path: [`${SRC}/infrastructure/`, `${MOD}/infrastructure/`] },
      to: { path: [`${SRC}/presentation/`, `${MOD}/presentation/`] },
    },
    {
      name: "modules-only-through-index",
      comment: "Un módulo solo puede importar a otro por su index.ts (API pública).",
      severity: "error",
      from: { path: `${SRC}/modules/([^/]+)/` },
      to: {
        path: `${SRC}/modules/([^/]+)/(domain|application|infrastructure|presentation)/`,
        pathNot: `${SRC}/modules/$1/`,
      },
    },
    {
      name: "index-is-public-api",
      comment:
        "index.ts solo expone dominio y aplicación; si exportara infraestructura o rutas, cualquier capa saltaría las reglas.",
      severity: "error",
      from: { path: `${MOD}/index\\.ts$` },
      to: { path: `${MOD}/(infrastructure|presentation)/` },
    },
    {
      name: "module-composition-only-from-app",
      comment: "Solo la raíz de composición (app.ts) monta módulos con create<X>Module.",
      severity: "error",
      from: { pathNot: `${SRC}/app\\.ts$` },
      to: { path: `${MOD}/[^/]+\\.module\\.ts$` },
    },
    {
      name: "kernel-is-independent",
      comment: "shared/kernel no depende de módulos, infraestructura, presentación, frameworks ni Zod.",
      severity: "error",
      from: { path: `${SRC}/shared/kernel/` },
      to: { path: [`${SRC}/(modules|infrastructure|presentation)/`, ...FRAMEWORKS, ...VALIDATION_AND_CONTRACTS] },
    },
    {
      name: "no-circular",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "not-to-unresolvable",
      comment: "Toda importación debe resolverse; si no, la regla no puede verificarla.",
      severity: "error",
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "\\.test\\.ts$" },
    tsPreCompilationDeps: true,
    combinedDependencies: true,
    enhancedResolveOptions: {
      extensions: [".ts", ".js", ".json"],
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
      mainFields: ["module", "main", "types"],
    },
  },
};
