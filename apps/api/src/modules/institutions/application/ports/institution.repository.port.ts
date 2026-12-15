import type { InstitutionSettings } from "../../domain/institution-settings";
import type { Term } from "../../domain/term";

export interface InstitutionRepository {
  getSettings(institutionId: string): Promise<InstitutionSettings | null>;
  saveSettings(settings: InstitutionSettings): Promise<void>;
  listTerms(institutionId: string): Promise<Term[]>;
  findTerm(institutionId: string, termId: string): Promise<Term | null>;
  insertTerm(term: Term): Promise<void>;
  updateTerm(term: Term): Promise<void>;
  deleteTerm(institutionId: string, termId: string): Promise<void>;
}
