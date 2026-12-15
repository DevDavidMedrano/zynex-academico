import { zodResolver } from "@hookform/resolvers/zod";
import { CreateCourseBodySchema } from "@zynex/contracts";
import { Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Notice } from "@/components/ui/notice";
import { Select } from "@/components/ui/select";
import { useUsers } from "@/features/admin-users/api/users-api";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { errorMessage } from "@/lib/api-client";
import { useCatalog, useCourseMutations } from "../api/academic-api";

type CourseForm = z.infer<typeof CreateCourseBodySchema>;

export function CourseFormDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTerminology();
  const subjects = useCatalog("subjects");
  const groups = useCatalog("groups");
  const teachers = useUsers({ role: "teacher", status: "active", pageSize: 100 }, { enabled: open });
  const { create } = useCourseMutations();
  const form = useForm<CourseForm>({
    resolver: zodResolver(CreateCourseBodySchema),
    defaultValues: { subjectId: "", groupId: "", teacherId: "" },
  });
  const { errors } = form.formState;
  const loading = subjects.isPending || groups.isPending || teachers.isPending;
  const loadError = subjects.error ?? groups.error ?? teachers.error;
  const required = (label: string) => ({ message: `Elige ${label}.` });

  const close = () => {
    create.reset();
    form.reset();
    onClose();
  };
  const onSubmit = form.handleSubmit((body) => {
    if (create.isPending) return;
    create.mutate(body, { onSuccess: close });
  });

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Nueva clase"
      description={`Une una materia, ${t.groupLower === "sección" ? "una" : "un"} ${t.groupLower} y un docente.`}
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        {loadError && <Notice tone="error">{errorMessage(loadError)}</Notice>}
        <FormField id="course-subject" label="Materia" error={errors.subjectId && required("una materia").message}>
          {(a11y) => (
            <Select {...a11y} {...form.register("subjectId")} disabled={loading}>
              <option value="">{loading ? "Cargando…" : "Elige una materia"}</option>
              {subjects.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField
          id="course-group"
          label={t.group}
          error={errors.groupId && required(`${t.groupLower === "sección" ? "una" : "un"} ${t.groupLower}`).message}
        >
          {(a11y) => (
            <Select {...a11y} {...form.register("groupId")} disabled={loading}>
              <option value="">
                {loading ? "Cargando…" : `Elige ${t.groupLower === "sección" ? "una" : "un"} ${t.groupLower}`}
              </option>
              {groups.data?.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField id="course-teacher" label="Docente" error={errors.teacherId && required("un docente").message}>
          {(a11y) => (
            <Select {...a11y} {...form.register("teacherId")} disabled={loading}>
              <option value="">{loading ? "Cargando…" : "Elige un docente"}</option>
              {teachers.data?.items.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.username})
                </option>
              ))}
            </Select>
          )}
        </FormField>
        {create.isError && <Notice tone="error">{errorMessage(create.error)}</Notice>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={close} disabled={create.isPending}>
            Cancelar
          </Button>
          <Button type="submit" disabled={create.isPending || loading}>
            {create.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
            Crear clase
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
