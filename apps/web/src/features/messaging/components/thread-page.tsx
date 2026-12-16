import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { MessageBodySchema, type Thread } from "@zynex/contracts";
import { ArrowLeft, Loader2, MessageSquare, Send } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef } from "react";
import { useForm, useWatch } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/features/auth/api/auth-api";
import { useTimeZone } from "@/features/coursework/components/shared";
import { formatDateTime } from "@/features/coursework/lib/datetime";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { messagingKeys, useSendMessage, useThread } from "../api/messaging-api";

const routeApi = getRouteApi("/_app/mensajes/$courseId/$studentId");
const MAX_LENGTH = 2000;

type MessageForm = z.input<typeof MessageBodySchema>;

function Messages({ thread }: { thread: Thread }) {
  const tz = useTimeZone();
  const boxRef = useRef<HTMLElement>(null);
  const lastId = thread.messages.at(-1)?.id;

  // Al llegar un mensaje nuevo (propio o del otro), se muestra el final de la conversación.
  useEffect(() => {
    const box = boxRef.current;
    if (lastId && box) box.scrollTop = box.scrollHeight;
  }, [lastId]);

  if (thread.messages.length === 0) {
    return (
      <p className="grid place-items-center gap-2 py-10 text-center text-sm text-muted-foreground">
        <MessageSquare className="size-6" aria-hidden="true" />
        Aún no hay mensajes. Escribe el primero.
      </p>
    );
  }
  return (
    <section
      ref={boxRef}
      aria-label="Mensajes de la conversación"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: el contenedor desplazable debe recibir foco para moverse con el teclado.
      tabIndex={0}
      className="max-h-[60dvh] overflow-y-auto rounded-md pr-1"
    >
      <ol role="log" aria-live="polite" className="grid gap-3">
        {thread.messages.map((m) => (
          <li key={m.id} className={cn("flex", m.fromMe ? "justify-end" : "justify-start")}>
            <div
              className={cn(
                "grid max-w-[85%] gap-1 rounded-lg px-3.5 py-2.5 text-sm sm:max-w-[70%]",
                m.fromMe ? "rounded-br-sm bg-primary-soft" : "rounded-bl-sm border border-border bg-card",
              )}
            >
              <span className="text-xs font-semibold text-muted-foreground">{m.fromMe ? "Tú" : m.senderName}</span>
              <p className="whitespace-pre-line break-words">{m.body}</p>
              <time dateTime={m.createdAt} className="text-right text-[0.7rem] text-muted-foreground">
                {formatDateTime(m.createdAt, tz)}
              </time>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Composer({ courseId, studentId }: { courseId: string; studentId: string }) {
  const send = useSendMessage(courseId, studentId);
  const form = useForm<MessageForm>({ resolver: zodResolver(MessageBodySchema), defaultValues: { body: "" } });
  const body = useWatch({ control: form.control, name: "body" }) ?? "";
  const error = form.formState.errors.body?.message;

  const onSubmit = form.handleSubmit((values) => {
    if (send.isPending) return;
    send.mutate(values, { onSuccess: () => form.reset({ body: "" }) });
  });

  // Ctrl/⌘ + Enter envía; Enter solo agrega una línea.
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void onSubmit();
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-2 border-t border-border pt-4">
      <label htmlFor="msg-body" className="text-sm font-semibold">
        Mensaje
      </label>
      <Textarea
        id="msg-body"
        rows={3}
        maxLength={MAX_LENGTH}
        aria-invalid={Boolean(error)}
        aria-describedby={`msg-count${error ? " msg-error" : ""}`}
        onKeyDown={onKeyDown}
        readOnly={send.isPending}
        {...form.register("body")}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span id="msg-count" className="text-xs text-muted-foreground">
          {body.length} / {MAX_LENGTH} caracteres · Ctrl + Enter para enviar
        </span>
        <Button type="submit" disabled={send.isPending}>
          {send.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />}
          Enviar
        </Button>
      </div>
      {error && (
        <p id="msg-error" className="text-xs font-semibold text-destructive-strong">
          {error}
        </p>
      )}
      {send.isError && <Notice tone="error">{errorMessage(send.error)}</Notice>}
    </form>
  );
}

/** Conversación de una clase entre su docente y un alumno (solo texto). */
export function ThreadPage() {
  const { courseId, studentId } = routeApi.useParams();
  const t = useTerminology();
  const role = useMe().data?.role;
  const queryClient = useQueryClient();
  const thread = useThread(courseId, studentId);

  // Abrir el hilo lo marca como leído en el servidor: la lista de conversaciones queda desactualizada.
  const updatedAt = thread.dataUpdatedAt;
  useEffect(() => {
    if (updatedAt) void queryClient.invalidateQueries({ queryKey: messagingKeys.threads });
  }, [updatedAt, queryClient]);

  const data = thread.data;
  const title = data ? (role === "teacher" ? data.student.fullName : data.course.subject) : "Conversación";
  const description = data
    ? role === "teacher"
      ? `${data.course.subject} · ${t.group} ${data.course.group} · ${data.student.username}`
      : `${data.teacher.fullName} · ${t.group} ${data.course.group}`
    : undefined;

  return (
    <div className="grid grid-cols-1 gap-6">
      <Button asChild variant="ghost" size="sm" className="justify-self-start">
        <Link to="/avisos" search={{ tab: "mensajes" }}>
          <ArrowLeft aria-hidden="true" /> Volver a mensajes
        </Link>
      </Button>
      {thread.isPending ? (
        <LoadingState />
      ) : thread.isError ? (
        <ErrorState error={thread.error} onRetry={() => void thread.refetch()} />
      ) : (
        <>
          <PageHeader title={title} description={description} />
          <Card className="grid min-w-0 gap-4">
            <Messages thread={thread.data} />
            <Composer courseId={courseId} studentId={studentId} />
          </Card>
          <p className="text-xs text-muted-foreground">
            Los mensajes son solo entre el docente de la clase y el alumno. La conversación se actualiza cada 30
            segundos.
          </p>
        </>
      )}
    </div>
  );
}
