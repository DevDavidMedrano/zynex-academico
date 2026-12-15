import { and, asc, eq } from "drizzle-orm";
import type { DbContext } from "../../../infrastructure/db/db-context";
import { institutions, terms } from "../../../infrastructure/db/schema";
import type { InstitutionRepository } from "../application/ports/institution.repository.port";
import type { GradeScale, InstitutionSettings } from "../domain/institution-settings";
import type { Term } from "../domain/term";

const toSettings = (r: typeof institutions.$inferSelect): InstitutionSettings => ({
  id: r.id,
  name: r.name,
  educationLevel: r.educationLevel,
  cycleName: r.cycleName,
  currentTermId: r.currentTermId,
  gradeScale: r.gradeScale === 100 ? 100 : (10 satisfies GradeScale),
  passingGrade: Number(r.passingGrade),
  riskThreshold: Number(r.riskThreshold),
  attendanceThreshold: r.attendanceThreshold,
  decimals: r.decimals,
  maxFileMb: r.maxFileMb,
  maxFilesPerSubmission: r.maxFilesPerSubmission,
  allowedFormats: r.allowedFormats,
  timezone: r.timezone,
});

const toTerm = (r: typeof terms.$inferSelect): Term => ({
  id: r.id,
  institutionId: r.institutionId,
  name: r.name,
  position: r.position,
  startsOn: r.startsOn,
  endsOn: r.endsOn,
});

export class DrizzleInstitutionRepository implements InstitutionRepository {
  constructor(private readonly ctx: DbContext) {}

  private get db() {
    return this.ctx.executor();
  }

  async getSettings(institutionId: string) {
    const [row] = await this.db.select().from(institutions).where(eq(institutions.id, institutionId));
    return row ? toSettings(row) : null;
  }

  async saveSettings(s: InstitutionSettings) {
    await this.db
      .update(institutions)
      .set({
        name: s.name,
        educationLevel: s.educationLevel,
        cycleName: s.cycleName,
        currentTermId: s.currentTermId,
        gradeScale: s.gradeScale,
        passingGrade: String(s.passingGrade),
        riskThreshold: String(s.riskThreshold),
        attendanceThreshold: s.attendanceThreshold,
        decimals: s.decimals,
        maxFileMb: s.maxFileMb,
        maxFilesPerSubmission: s.maxFilesPerSubmission,
        allowedFormats: s.allowedFormats,
        timezone: s.timezone,
        updatedAt: new Date(),
      })
      .where(eq(institutions.id, s.id));
  }

  async listTerms(institutionId: string) {
    const rows = await this.db
      .select()
      .from(terms)
      .where(eq(terms.institutionId, institutionId))
      .orderBy(asc(terms.position));
    return rows.map(toTerm);
  }

  async findTerm(institutionId: string, termId: string) {
    const [row] = await this.db
      .select()
      .from(terms)
      .where(and(eq(terms.institutionId, institutionId), eq(terms.id, termId)));
    return row ? toTerm(row) : null;
  }

  async insertTerm(t: Term) {
    await this.db.insert(terms).values(t);
  }

  async updateTerm(t: Term) {
    await this.db
      .update(terms)
      .set({ name: t.name, startsOn: t.startsOn, endsOn: t.endsOn })
      .where(and(eq(terms.institutionId, t.institutionId), eq(terms.id, t.id)));
  }

  async deleteTerm(institutionId: string, termId: string) {
    await this.db.delete(terms).where(and(eq(terms.institutionId, institutionId), eq(terms.id, termId)));
  }
}
