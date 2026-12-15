import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { DomainError } from "../../../shared/kernel/domain-error";
import { sameName } from "../domain/course";
import { type ImportableRole, parseRoleLabel } from "../domain/import-row";
import type { AcademicDeps } from "./academic.deps";
import type { CreateCourseUseCase } from "./create-course.use-case";
import type { DirectoryUser, ProvisionedCredential } from "./ports/user-directory.port";
import type { SaveCatalogItemUseCase } from "./save-catalog-item.use-case";

export type ImportRequest =
  | { kind: "users"; dryRun: boolean; rows: { username: string; fullName: string; role: string }[] }
  | { kind: "courses"; dryRun: boolean; rows: { subject: string; group: string; teacher: string }[] }
  | { kind: "enrollments"; dryRun: boolean; rows: { username: string; subject: string; group: string }[] };

type Counts = { users: number; groups: number; subjects: number; courses: number; enrollments: number };

export interface ImportResult {
  dryRun: boolean;
  applied: boolean;
  errors: { row: number; message: string }[];
  created: Counts;
  skipped: number;
  credentials: ProvisionedCredential[];
}

type RowError = ImportResult["errors"][number];
type Plan = { errors: RowError[]; skipped: number; apply: () => Promise<Partial<ImportResult>> };

const noneCreated = (): Counts => ({ users: 0, groups: 0, subjects: 0, courses: 0, enrollments: 0 });
/** Primera fila de datos = fila 2 del archivo (la 1 son los encabezados). */
const rowNumber = (index: number) => index + 2;
const messageOf = (e: unknown) => (e instanceof DomainError ? e.message : "Dato no válido.");

/**
 * Importación de la escuela desde CSV (el navegador convierte el archivo en filas).
 * Todo o nada: primero valida todas las filas; si alguna falla no se guarda nada. Con `dryRun` solo valida (vista previa).
 * Volver a importar el mismo archivo no duplica: lo que ya existe se cuenta como omitido.
 * Los casos de uso que reutiliza (alta de usuario, de grupo/materia y de clase) se suman a esta misma transacción.
 */
export class ImportRosterUseCase {
  constructor(
    private readonly d: AcademicDeps,
    private readonly saveCatalog: SaveCatalogItemUseCase,
    private readonly createCourse: CreateCourseUseCase,
  ) {}

  async execute(actor: Actor, req: ImportRequest): Promise<ImportResult> {
    assertRole(actor, "institution_admin");
    return this.d.uow.run(async () => {
      const plan =
        req.kind === "users"
          ? await this.planUsers(actor, req.rows)
          : req.kind === "courses"
            ? await this.planCourses(actor, req.rows)
            : await this.planEnrollments(actor, req.rows);
      const result: ImportResult = {
        dryRun: req.dryRun,
        applied: false,
        errors: plan.errors,
        created: noneCreated(),
        skipped: plan.skipped,
        credentials: [],
      };
      if (req.dryRun || plan.errors.length > 0) return result;
      const applied = await plan.apply();
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: `import.${req.kind}`,
        entityType: "import",
        details: { rows: req.rows.length, created: applied.created, skipped: plan.skipped },
      });
      return { ...result, ...applied, applied: true };
    });
  }

  /** Normaliza las matrículas de todas las filas; las inválidas quedan como error de su fila. */
  private normalizeAll(values: readonly string[], errors: RowError[]): (string | null)[] {
    return values.map((raw, i) => {
      try {
        return this.d.directory.normalizeUsername(raw);
      } catch (e) {
        errors.push({ row: rowNumber(i), message: messageOf(e) });
        return null;
      }
    });
  }

  /** Usuarios de la escuela indexados por matrícula normalizada (una sola consulta). */
  private async usersByUsername(actor: Actor, usernames: (string | null)[]): Promise<Map<string, DirectoryUser>> {
    const unique = [...new Set(usernames.filter((u): u is string => u !== null))];
    const found = await this.d.directory.findByUsernames(actor.institutionId, unique);
    return new Map(found.map((u) => [u.username, u]));
  }

  private async planUsers(actor: Actor, rows: Extract<ImportRequest, { kind: "users" }>["rows"]): Promise<Plan> {
    const errors: RowError[] = [];
    const usernames = this.normalizeAll(
      rows.map((r) => r.username),
      errors,
    );
    const own = await this.usersByUsername(actor, usernames);
    const taken = await this.d.directory.takenUsernames(usernames.filter((u): u is string => u !== null));
    const toCreate: { username: string; fullName: string; role: ImportableRole }[] = [];
    const seen = new Set<string>();
    let skipped = 0;
    for (const [i, r] of rows.entries()) {
      const username = usernames[i];
      if (!username) continue;
      const fail = (message: string) => errors.push({ row: rowNumber(i), message });
      const role = parseRoleLabel(r.role);
      if (!role) {
        fail(`Rol «${r.role}» no reconocido (usa alumno, docente o administrador).`);
      } else if (r.fullName.trim().length < 3) {
        fail("Falta el nombre completo.");
      } else if (seen.has(username)) {
        fail(`La matrícula «${r.username}» está repetida en el archivo.`);
      } else if (own.has(username)) {
        seen.add(username);
        skipped++;
      } else if (taken.has(username)) {
        fail(`La matrícula «${r.username}» no está disponible.`);
      } else {
        seen.add(username);
        toCreate.push({ username: r.username.trim(), fullName: r.fullName.trim(), role });
      }
    }
    return {
      errors,
      skipped,
      apply: async () => {
        const credentials: ProvisionedCredential[] = [];
        for (const u of toCreate) credentials.push(await this.d.directory.provision(actor, u));
        return { credentials, created: { ...noneCreated(), users: credentials.length } };
      },
    };
  }

  private async planCourses(actor: Actor, rows: Extract<ImportRequest, { kind: "courses" }>["rows"]): Promise<Plan> {
    const errors: RowError[] = [];
    const [subjects, groups, courses] = await Promise.all([
      this.d.catalog.list("subject", actor.institutionId),
      this.d.catalog.list("group", actor.institutionId),
      this.d.courses.listAll(actor.institutionId),
    ]);
    const teacherUsernames = this.normalizeAll(
      rows.map((r) => r.teacher),
      errors,
    );
    const people = await this.usersByUsername(actor, teacherUsernames);
    const toCreate: { subject: string; group: string; teacherId: string }[] = [];
    const seen = new Set<string>();
    let skipped = 0;
    for (const [i, r] of rows.entries()) {
      const teacherUsername = teacherUsernames[i];
      if (!teacherUsername) continue;
      const fail = (message: string) => errors.push({ row: rowNumber(i), message });
      if (!r.subject || !r.group) {
        fail("Faltan datos: materia, grupo y docente son obligatorios.");
        continue;
      }
      const key = `${r.subject.toLocaleLowerCase("es")}|${r.group.toLocaleLowerCase("es")}`;
      if (seen.has(key)) {
        fail(`${r.subject} · ${r.group} está repetida en el archivo.`);
        continue;
      }
      seen.add(key);
      const teacher = people.get(teacherUsername);
      if (teacher?.role !== "teacher" || !teacher.active) {
        fail(`No hay un docente activo con el número «${r.teacher}».`);
        continue;
      }
      const subject = subjects.find((s) => sameName(s.name, r.subject));
      const group = groups.find((g) => sameName(g.name, r.group));
      const existing = subject && group && courses.find((c) => c.subjectId === subject.id && c.groupId === group.id);
      if (existing) {
        if (existing.teacherId === teacher.id) skipped++;
        else fail(`${r.subject} · ${r.group} ya existe con otro docente. Cámbialo desde la pantalla de clases.`);
        continue;
      }
      toCreate.push({ subject: r.subject, group: r.group, teacherId: teacher.id });
    }
    return {
      errors,
      skipped,
      apply: async () => {
        const created = noneCreated();
        const resolve = async (kind: "group" | "subject", name: string, list: { id: string; name: string }[]) => {
          const found = list.find((x) => sameName(x.name, name));
          if (found) return found.id;
          const item = await this.saveCatalog.execute(actor, kind, name);
          list.push(item);
          created[kind === "group" ? "groups" : "subjects"]++;
          return item.id;
        };
        for (const c of toCreate) {
          const subjectId = await resolve("subject", c.subject, subjects);
          const groupId = await resolve("group", c.group, groups);
          await this.createCourse.execute(actor, { subjectId, groupId, teacherId: c.teacherId });
          created.courses++;
        }
        return { created };
      },
    };
  }

  private async planEnrollments(
    actor: Actor,
    rows: Extract<ImportRequest, { kind: "enrollments" }>["rows"],
  ): Promise<Plan> {
    const errors: RowError[] = [];
    const [subjects, groups, courses] = await Promise.all([
      this.d.catalog.list("subject", actor.institutionId),
      this.d.catalog.list("group", actor.institutionId),
      this.d.courses.listAll(actor.institutionId),
    ]);
    const usernames = this.normalizeAll(
      rows.map((r) => r.username),
      errors,
    );
    const people = await this.usersByUsername(actor, usernames);
    const existing = await this.d.courses.listEnrollmentKeys(
      actor.institutionId,
      courses.map((c) => c.id),
    );
    const byCourse = new Map<string, Set<string>>();
    let skipped = 0;
    for (const [i, r] of rows.entries()) {
      const username = usernames[i];
      if (!username) continue;
      const fail = (message: string) => errors.push({ row: rowNumber(i), message });
      const subject = subjects.find((s) => sameName(s.name, r.subject));
      const group = groups.find((g) => sameName(g.name, r.group));
      const course = subject && group && courses.find((c) => c.subjectId === subject.id && c.groupId === group.id);
      if (!course) {
        fail(`No existe la clase ${r.subject} · ${r.group}. Impórtala antes en «Clases».`);
        continue;
      }
      const student = people.get(username);
      if (student?.role !== "student" || !student.active) {
        fail(`No hay un alumno activo con la matrícula «${r.username}».`);
        continue;
      }
      const set = byCourse.get(course.id) ?? new Set<string>();
      if (set.has(student.id) || existing.has(`${course.id}|${student.id}`)) {
        skipped++;
        continue;
      }
      set.add(student.id);
      byCourse.set(course.id, set);
    }
    return {
      errors,
      skipped,
      apply: async () => {
        let enrollments = 0;
        for (const [courseId, ids] of byCourse) {
          enrollments += await this.d.courses.enroll(actor.institutionId, courseId, [...ids]);
        }
        return { created: { ...noneCreated(), enrollments } };
      },
    };
  }
}
