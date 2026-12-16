import { type AttendanceStatus, type RollCall, RollCallBodySchema } from "@zynex/contracts";
import { CheckCheck, Loader2, Save } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { useSaveRollCall } from "../api/attendance-api";
import { ATTENDANCE_META, ATTENDANCE_ORDER } from "../lib/labels";

type Marks = Record<string, AttendanceStatus | null>;

const optionClass =
  "relative flex min-h-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md border border-border bg-card px-1 py-1.5 text-[0.7rem] font-semibold leading-tight text-muted-foreground hover:border-foreground sm:flex-row sm:gap-1.5 sm:text-xs has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60";

/**
 * Pase de lista de un día (beta app.js:1220-1246). Cada alumno necesita un estado explícito: «Todos presentes» solo
 * completa a los que faltan por marcar (no sobrescribe faltas o retardos ya marcados). El servidor vuelve a validar
 * que estén todos y que la fecha no sea futura.
 */
export function RollCallForm({ courseId, data }: { courseId: string; data: RollCall }) {
  const save = useSaveRollCall(courseId);
  const [marks, setMarks] = useState<Marks>(() => Object.fromEntries(data.students.map((s) => [s.id, s.status])));
  const [saved, setSaved] = useState<string | null>(null);
  const missing = data.students.filter((s) => !marks[s.id]).length;

  const mark = (studentId: string, status: AttendanceStatus) => {
    setSaved(null);
    setMarks((prev) => ({ ...prev, [studentId]: status }));
  };

  const markRestPresent = () => {
    setSaved(null);
    setMarks((prev) => Object.fromEntries(Object.entries(prev).map(([id, s]) => [id, s ?? "present"])));
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (save.isPending || missing > 0) return;
    const parsed = RollCallBodySchema.safeParse({
      date: data.date,
      entries: data.students.map((s) => ({ studentId: s.id, status: marks[s.id] })),
    });
    if (!parsed.success) return;
    save.mutate(parsed.data, {
      onSuccess: () => setSaved(data.saved ? "Asistencia actualizada." : "Asistencia guardada."),
    });
  };

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p aria-live="polite" className="text-sm font-semibold">
          {missing === 0 ? (
            <span className="text-success-strong">Todos los alumnos tienen estado.</span>
          ) : (
            <span className="text-pending-strong">
              {missing === 1 ? "Falta 1 alumno por marcar." : `Faltan ${missing} alumnos por marcar.`}
            </span>
          )}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={markRestPresent} disabled={missing === 0}>
          <CheckCheck aria-hidden="true" /> Todos presentes
        </Button>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">
        «Todos presentes» marca como presentes solo a quienes aún no tienen estado; no cambia los que ya marcaste.
      </p>

      <ol className="divide-y divide-border rounded-md border border-border">
        {data.students.map((s, i) => (
          <li key={s.id}>
            <fieldset className="grid min-w-0 gap-2 px-2.5 py-3 sm:px-4 lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-center">
              <legend className="sr-only">
                {s.fullName} ({s.username})
              </legend>
              <span className="flex min-w-0 items-center gap-3" aria-hidden="true">
                <span className="w-6 shrink-0 text-right text-xs text-muted-foreground tabular-nums">{i + 1}</span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{s.fullName}</span>
                  <span className="block font-mono text-xs text-muted-foreground">{s.username}</span>
                </span>
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {ATTENDANCE_ORDER.map((status) => {
                  const meta = ATTENDANCE_META[status];
                  const Icon = meta.icon;
                  return (
                    <label key={status} className={cn(optionClass, meta.checked)}>
                      <input
                        type="radio"
                        name={`att-${s.id}`}
                        value={status}
                        checked={marks[s.id] === status}
                        onChange={() => mark(s.id, status)}
                        disabled={save.isPending}
                        className="sr-only"
                      />
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      {meta.label}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </li>
        ))}
      </ol>

      {save.isError && <Notice tone="error">{errorMessage(save.error)}</Notice>}
      <div aria-live="polite" className="empty:hidden">
        {saved && <Notice tone="success">{saved}</Notice>}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3">
        {missing > 0 && (
          <span id="roll-call-hint" className="text-xs text-muted-foreground">
            Marca a todos los alumnos para guardar.
          </span>
        )}
        <Button
          type="submit"
          disabled={save.isPending || missing > 0}
          aria-describedby={missing > 0 ? "roll-call-hint" : undefined}
        >
          {save.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
          {data.saved ? "Actualizar asistencia" : "Guardar asistencia"}
        </Button>
      </div>
    </form>
  );
}
