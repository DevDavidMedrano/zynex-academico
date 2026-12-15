/**
 * Las capas puras (dominio, aplicación y shared/kernel) no leen la hora del sistema: usan el puerto Clock.
 * dependency-cruiser no puede ver esto y Biome no distingue `Date` como tipo de `Date.now()`, por eso este script.
 * Se ejecuta dentro de `pnpm depcruise`.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOTS = ["apps/api/src/shared/kernel"];
const MODULES = "apps/api/src/modules";
for (const mod of readdirSync(MODULES)) {
  for (const layer of ["domain", "application"]) ROOTS.push(join(MODULES, mod, layer));
}

const FORBIDDEN = [
  { re: /\bnew\s+Date\s*\(\s*\)/, why: "new Date() lee la hora del sistema; usa clock.now()" },
  { re: /\bDate\.now\s*\(/, why: "Date.now() lee la hora del sistema; usa clock.now()" },
];

const files = (dir) => {
  try {
    return readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? files(path) : [path];
    });
  } catch {
    return [];
  }
};

const problems = [];
for (const root of ROOTS) {
  for (const file of files(root).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))) {
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, i) => {
        for (const { re, why } of FORBIDDEN) {
          if (re.test(line)) problems.push(`  ${relative(process.cwd(), file)}:${i + 1} — ${why}`);
        }
      });
  }
}

if (problems.length > 0) {
  console.error(`✘ Capas puras usando la hora del sistema:\n${problems.join("\n")}`);
  process.exit(1);
}
console.log(`✔ Capas puras sin hora del sistema (${ROOTS.length} carpetas revisadas)`);
