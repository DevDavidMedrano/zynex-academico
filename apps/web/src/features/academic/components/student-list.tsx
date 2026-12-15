import type { CourseDetail } from "@zynex/contracts";
import { CircleSlash, UserMinus, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

type Student = CourseDetail["students"][number];

/** Alumnos inscritos en una clase. `onRemove` solo lo pasa el administrador. */
export function StudentList({ students, onRemove }: { students: Student[]; onRemove?: (s: Student) => void }) {
  if (students.length === 0) {
    return (
      <EmptyState
        icon={<Users className="size-6" aria-hidden="true" />}
        title="No hay alumnos inscritos"
        description={
          onRemove ? "Inscribe alumnos con el panel «Inscribir alumnos»." : "La dirección de la escuela los inscribe."
        }
      />
    );
  }
  return (
    <ol className="divide-y divide-border rounded-md border border-border">
      {students.map((s, i) => (
        <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
          <span className="flex min-w-0 items-center gap-3">
            <span className="w-6 shrink-0 text-right text-xs text-muted-foreground tabular-nums" aria-hidden="true">
              {i + 1}
            </span>
            <span className="min-w-0">
              <span className="block font-semibold">{s.fullName}</span>
              <span className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
                <span className="font-mono">{s.username}</span>
                {!s.active && (
                  <Badge tone="danger">
                    <CircleSlash className="size-3" aria-hidden="true" /> Cuenta inactiva
                  </Badge>
                )}
              </span>
            </span>
          </span>
          {onRemove && (
            <Button size="sm" variant="outline" onClick={() => onRemove(s)}>
              <UserMinus aria-hidden="true" /> Dar de baja <span className="sr-only">a {s.fullName}</span>
            </Button>
          )}
        </li>
      ))}
    </ol>
  );
}
