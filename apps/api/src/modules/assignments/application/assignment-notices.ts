import { type Assignment, isInPersonOnly, isVisible } from "../domain/assignment";
import type { AssignmentAccess } from "./assignment-access";
import type { AssignmentsDeps } from "./assignments.deps";

const REMINDER_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Avisos de actividades (servicio de aplicación): «nueva actividad/examen» cuando la actividad se vuelve visible
 * (al publicarla o al llegar su hora programada) y recordatorio 24 h antes de la fecha límite a quien no ha entregado
 * (ni está exento). Idempotente: marcas en la actividad y llaves de deduplicación en las notificaciones.
 */
export class AssignmentNotices {
  constructor(
    private readonly d: AssignmentsDeps,
    private readonly access: AssignmentAccess,
  ) {}

  private async label(a: Assignment) {
    const [course] = await this.d.courses.courses(a.institutionId, { courseIds: [a.courseId] });
    return course ? `${course.subject} · ${course.group}` : "";
  }

  /** Notifica a los destinatarios si la actividad ya es visible y aún no se anunció. */
  async announceIfVisible(a: Assignment, now: Date): Promise<void> {
    if (!isVisible(a, now)) return;
    const recipients = await this.access.recipientIds(a.institutionId, a);
    const what = a.evaluation === "quiz" ? "Nuevo examen" : "Nueva actividad";
    await this.d.notifier.notify(a.institutionId, {
      userIds: recipients,
      text: `${what}: ${a.title} (${await this.label(a)}).`,
      link: `/mis-actividades/${a.id}`,
      dedupeKey: `assignment-visible:${a.id}`,
    });
    await this.d.assignments.markAnnounced(a.institutionId, a.id, now);
  }

  private async remind(a: Assignment, now: Date): Promise<void> {
    if (!isInPersonOnly(a)) {
      const recipients = await this.access.recipientIds(a.institutionId, a);
      const skip = new Set([
        ...(await this.d.activity.studentsWithVersions(a.institutionId, a.id)),
        ...(await this.d.activity.exemptStudents(a.institutionId, a.id)),
      ]);
      await this.d.notifier.notify(a.institutionId, {
        userIds: recipients.filter((s) => !skip.has(s)),
        text: `Vence en menos de 24 horas: ${a.title} (${await this.label(a)}).`,
        link: `/mis-actividades/${a.id}`,
        dedupeKey: `assignment-reminder:${a.id}`,
      });
    }
    await this.d.assignments.markReminded(a.institutionId, a.id, now);
  }

  /**
   * Trabajo programado: anuncia las programadas que ya llegaron y envía recordatorios de 24 h. Cada actividad va en su
   * propia transacción y un error no detiene a las demás (de todas las escuelas).
   */
  async sweep(now: Date): Promise<{ announced: number; reminded: number; failed: number }> {
    const counts = { announced: 0, reminded: 0, failed: 0 };
    const each = async (refs: { id: string; institutionId: string }[], work: (a: Assignment) => Promise<void>) => {
      let done = 0;
      for (const ref of refs) {
        try {
          const a = await this.d.assignments.findById(ref.institutionId, ref.id);
          if (!a) continue;
          await this.d.uow.run(() => work(a));
          done++;
        } catch {
          counts.failed++;
        }
      }
      return done;
    };
    counts.announced = await each(await this.d.assignments.findToAnnounce(now, 100), (a) =>
      this.announceIfVisible(a, now),
    );
    const until = new Date(now.getTime() + REMINDER_WINDOW_MS);
    counts.reminded = await each(await this.d.assignments.findDueSoon(now, until, 100), (a) => this.remind(a, now));
    return counts;
  }
}
