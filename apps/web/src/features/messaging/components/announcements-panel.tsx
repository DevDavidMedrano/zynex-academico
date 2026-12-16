import { zodResolver } from "@hookform/resolvers/zod";
import { type Announcement, AnnouncementBodySchema, type Course, type Role } from "@zynex/contracts";
import { Building2, Loader2, Megaphone, Send, Trash2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { Select } from "@/components/ui/select";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { Textarea } from "@/components/ui/textarea";
import { useCourses } from "@/features/academic/api/academic-api";
import { DateTime } from "@/features/coursework/components/shared";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { errorMessage } from "@/lib/api-client";
import { useAnnouncementMutations, useAnnouncements } from "../api/messaging-api";

type AnnouncementForm = z.input<typeof AnnouncementBodySchema>;

/** Nuevo aviso: el docente elige una de sus clases; el administrador publica avisos institucionales. */
function AnnouncementFormCard({ courses }: { courses: Course[] | null }) {
  const t = useTerminology();
  const institutional = courses === null;
  const { create } = useAnnouncementMutations();
  const [done, setDone] = useState(false);
  const form = useForm<AnnouncementForm>({
    resolver: zodResolver(AnnouncementBodySchema),
    defaultValues: { courseId: courses?.[0]?.id ?? null, title: "", body: "" },
  });
  const errors = form.formState.errors;

  const onSubmit = form.handleSubmit((body) => {
    if (create.isPending) return;
    setDone(false);
    create.mutate(
      { courseId: body.courseId ?? null, title: body.title, body: body.body },
      {
        onSuccess: () => {
          setDone(true);
          form.reset({ courseId: body.courseId ?? null, title: "", body: "" });
        },
      },
    );
  });

  return (
    <Card className="grid gap-4">
      <div>
        <CardTitle>Nuevo aviso</CardTitle>
        <CardDescription>
          {institutional
            ? "Aviso institucional: lo ven todos los docentes y alumnos de la escuela."
            : "Lo ven los alumnos de la clase que elijas."}
        </CardDescription>
      </div>
      <form onSubmit={onSubmit} noValidate className="grid gap-3">
        {!institutional && (
          <FormField id="an-course" label="Clase" error={errors.courseId?.message}>
            {(p) => (
              <Select {...p} {...form.register("courseId")}>
                {courses?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.subject.name} · {t.group} {c.group.name}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        )}
        <FormField id="an-title" label="Título" error={errors.title?.message}>
          {(p) => <Input {...p} maxLength={160} {...form.register("title", { onChange: () => setDone(false) })} />}
        </FormField>
        <FormField id="an-body" label="Mensaje" error={errors.body?.message}>
          {(p) => <Textarea {...p} rows={4} maxLength={5000} {...form.register("body")} />}
        </FormField>
        {create.isError && <Notice tone="error">{errorMessage(create.error)}</Notice>}
        <div aria-live="polite" className="empty:hidden">
          {done && <Notice tone="success">Aviso publicado.</Notice>}
        </div>
        <Button type="submit" className="justify-self-start" disabled={create.isPending}>
          {create.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />}
          Publicar aviso
        </Button>
      </form>
    </Card>
  );
}

/** El docente publica en sus clases: el formulario espera la lista para elegir la primera por defecto. */
function TeacherAnnouncementForm() {
  const courses = useCourses();
  if (courses.isPending) return <LoadingState />;
  if (courses.isError) return <ErrorState error={courses.error} onRetry={() => void courses.refetch()} />;
  if (courses.data.length === 0) return null;
  return <AnnouncementFormCard courses={courses.data} />;
}

function AnnouncementItem({ a, onDelete }: { a: Announcement; onDelete: (a: Announcement) => void }) {
  const t = useTerminology();
  return (
    <li>
      <Card className="grid gap-2 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="min-w-0 break-words font-bold">{a.title}</h3>
          <span className="text-xs text-muted-foreground">
            <DateTime iso={a.createdAt} />
          </span>
        </div>
        <p className="whitespace-pre-line break-words text-sm">{a.body}</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {a.course ? (
              <Badge>
                {a.course.subject} · {t.group} {a.course.group}
              </Badge>
            ) : (
              <Badge tone="pending">
                <Building2 className="size-3" aria-hidden="true" /> Dirección
              </Badge>
            )}
            {a.course && <span>{a.author.fullName}</span>}
          </span>
          {a.canDelete && (
            <Button variant="ghost" size="sm" onClick={() => onDelete(a)}>
              <Trash2 aria-hidden="true" /> Borrar<span className="sr-only"> el aviso «{a.title}»</span>
            </Button>
          )}
        </div>
      </Card>
    </li>
  );
}

/** Avisos institucionales y de clase (beta app.js:675-689 y 1288-1312). */
export function AnnouncementsPanel({ role }: { role: Role }) {
  const announcements = useAnnouncements();
  const { remove } = useAnnouncementMutations();
  const [toDelete, setToDelete] = useState<Announcement | null>(null);

  const list = announcements.isPending ? (
    <LoadingState />
  ) : announcements.isError ? (
    <ErrorState error={announcements.error} onRetry={() => void announcements.refetch()} />
  ) : announcements.data.length === 0 ? (
    <EmptyState icon={<Megaphone className="size-6" aria-hidden="true" />} title="Sin avisos" />
  ) : (
    <ul className="grid gap-3">
      {announcements.data.map((a) => (
        <AnnouncementItem
          key={a.id}
          a={a}
          onDelete={(item) => {
            remove.reset();
            setToDelete(item);
          }}
        />
      ))}
    </ul>
  );

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <section aria-labelledby="an-list" className="grid min-w-0 gap-3 lg:order-1">
        <h2 id="an-list" className="text-lg font-bold">
          Avisos
        </h2>
        {list}
      </section>
      {role === "institution_admin" && (
        <div className="lg:order-2">
          <AnnouncementFormCard courses={null} />
        </div>
      )}
      {role === "teacher" && (
        <div className="lg:order-2">
          <TeacherAnnouncementForm />
        </div>
      )}
      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={() => {
          if (!toDelete || remove.isPending) return;
          remove.mutate(toDelete.id, { onSuccess: () => setToDelete(null) });
        }}
        title="¿Borrar el aviso?"
        confirmLabel="Borrar aviso"
        destructive
        pending={remove.isPending}
        error={remove.error}
      >
        <p>
          Se borrará «{toDelete?.title}» y dejará de verse para todos sus destinatarios. Esta acción no se puede
          deshacer.
        </p>
      </ConfirmDialog>
    </div>
  );
}
