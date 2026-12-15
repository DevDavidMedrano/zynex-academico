import { Loader2, Search, UserPlus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { useUsers } from "@/features/admin-users/api/users-api";
import { errorMessage } from "@/lib/api-client";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { useCourseMutations } from "../api/academic-api";

/** Busca alumnos activos que aún no están en la clase y los inscribe en lote. */
export function EnrollPanel({ courseId, enrolledIds }: { courseId: string; enrolledIds: ReadonlySet<string> }) {
  const [search, setSearch] = useState("");
  const q = useDebouncedValue(search.trim());
  const students = useUsers({ role: "student", status: "active", q: q || undefined, pageSize: 50 });
  const { enroll } = useCourseMutations();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [done, setDone] = useState<number | null>(null);

  const candidates = students.data?.items.filter((s) => !enrolledIds.has(s.id)) ?? [];
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const submit = () => {
    if (selected.size === 0 || enroll.isPending) return;
    const studentIds = [...selected];
    enroll.mutate(
      { id: courseId, studentIds },
      {
        onSuccess: () => {
          setDone(studentIds.length);
          setSelected(new Set());
        },
      },
    );
  };

  return (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <Label htmlFor="enroll-q">Buscar alumnos</Label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id="enroll-q"
            type="search"
            className="pl-9"
            placeholder="Nombre o matrícula"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setDone(null);
            }}
          />
        </div>
      </div>

      {students.isPending ? (
        <LoadingState />
      ) : students.isError ? (
        <ErrorState error={students.error} onRetry={() => void students.refetch()} />
      ) : candidates.length === 0 ? (
        <p className="rounded-md border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          {q ? "Ningún alumno disponible coincide con la búsqueda." : "Todos los alumnos activos ya están inscritos."}
        </p>
      ) : (
        <fieldset className="grid min-w-0 gap-1.5">
          <legend className="sr-only">Alumnos disponibles</legend>
          <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-md border border-border">
            {candidates.map((s) => (
              <li key={s.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted/60">
                  <input
                    type="checkbox"
                    className="size-4 accent-foreground"
                    checked={selected.has(s.id)}
                    onChange={() => toggle(s.id)}
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{s.fullName}</span>
                    <span className="block font-mono text-xs text-muted-foreground">{s.username}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {(students.data?.total ?? 0) > (students.data?.items.length ?? 0) && (
            <p className="text-xs text-muted-foreground">Se muestran los primeros resultados; busca para afinar.</p>
          )}
        </fieldset>
      )}

      {enroll.isError && <Notice tone="error">{errorMessage(enroll.error)}</Notice>}
      {done !== null && (
        <Notice tone="success">Se {done === 1 ? "inscribió 1 alumno" : `inscribieron ${done} alumnos`}.</Notice>
      )}
      <Button onClick={submit} disabled={selected.size === 0 || enroll.isPending} className="justify-self-start">
        {enroll.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <UserPlus aria-hidden="true" />}
        Inscribir {selected.size > 0 ? `(${selected.size})` : ""}
      </Button>
    </div>
  );
}
