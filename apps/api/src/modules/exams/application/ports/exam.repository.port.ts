import type { Attempt } from "../../domain/attempt";
import type { Question, QuizSettings } from "../../domain/quiz";

export interface Quiz {
  assignmentId: string;
  institutionId: string;
  settings: QuizSettings;
  questions: Question[];
}

export interface QuizRepository {
  find(institutionId: string, assignmentId: string): Promise<Quiz | null>;
  findMany(institutionId: string, assignmentIds: readonly string[]): Promise<Quiz[]>;
  save(quiz: Quiz): Promise<void>;
}

export interface AttemptRepository {
  findById(institutionId: string, id: string): Promise<Attempt | null>;
  /** Bloquea la fila del intento hasta el fin de la transacción (envíos simultáneos: manual, automático y barrido). */
  lockById(institutionId: string, id: string): Promise<Attempt | null>;
  list(institutionId: string, filter: { assignmentIds: readonly string[]; studentId?: string }): Promise<Attempt[]>;
  countForAssignment(institutionId: string, assignmentId: string): Promise<number>;
  /** Serializa iniciar intentos del mismo alumno en el mismo examen (evita dos intentos simultáneos). */
  lockForStudent(assignmentId: string, studentId: string): Promise<void>;
  insert(attempt: Attempt): Promise<void>;
  saveAnswers(institutionId: string, id: string, answers: Attempt["answers"]): Promise<void>;
  saveResult(institutionId: string, attempt: Attempt): Promise<void>;
  /** Intentos sin enviar cuyo fin ya pasó (de cualquier escuela), para el barrido de respaldo. */
  findExpiredOpen(now: Date, limit: number): Promise<{ id: string; institutionId: string }[]>;
}
