import { useBlocker } from "@tanstack/react-router";
import type { AttemptReceipt, InProgressAttempt } from "@zynex/contracts";
import { AlertTriangle, CheckCircle2, Clock, Loader2, Send } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";
import { Textarea } from "@/components/ui/textarea";
import { useTimeZone } from "@/features/coursework/components/shared";
import { ApiRequestError, errorMessage, isApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { type Answers, type AnswerValue, saveAnswers, submitAttempt } from "../api/exams-api";
import { clockSpeech, clockText, isAnswered, pointsText } from "../lib/labels";

/** Espera del texto antes de guardar mientras se escribe. */
const TEXT_SAVE_DELAY_MS = 800;
/** Reintento tras un error de red al guardar. */
const RETRY_MS = 5000;
/**
 * Al llegar a 0 se espera a que el servidor envíe el intento (acepta respuestas hasta el fin + 10 s y luego lo envía
 * solo); después se recarga el examen.
 */
const SERVER_CLOSE_WAIT_MS = 12_000;
/** Avisos para lectores de pantalla (segundos restantes). */
const ANNOUNCE_AT = [300, 60];

type SaveStatus =
  { kind: "idle" } | { kind: "saving" } | { kind: "saved"; at: string } | { kind: "error"; message: string };

const isClosedError = (e: unknown) => isApiError(e, 409, "ATTEMPT_CLOSED") || isApiError(e, 404);

/** Tiempo restante según el servidor: fin − (serverNow + tiempo transcurrido desde la respuesta). */
function useServerCountdown(attempt: InProgressAttempt, receivedAt: number) {
  const endsInMs = attempt.endsAt ? Date.parse(attempt.endsAt) - Date.parse(attempt.serverNow) : null;
  const compute = useCallback(
    () => (endsInMs === null ? null : endsInMs - (performance.now() - receivedAt)),
    [endsInMs, receivedAt],
  );
  const [remainingMs, setRemainingMs] = useState(compute);
  useEffect(() => {
    if (endsInMs === null) return;
    const timer = setInterval(() => setRemainingMs(compute()), 250);
    return () => clearInterval(timer);
  }, [compute, endsInMs]);
  return remainingMs;
}

function Timer({ remainingMs }: { remainingMs: number }) {
  const seconds = Math.ceil(Math.max(0, remainingMs) / 1000);
  const lastMinute = seconds <= 60;
  return (
    <div
      role="timer"
      aria-label={`Tiempo restante: ${clockSpeech(seconds)}`}
      className={cn(
        "flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-lg font-extrabold tabular-nums",
        lastMinute ? "animate-pulse bg-destructive text-white motion-reduce:animate-none" : "bg-muted",
      )}
    >
      <Clock className="size-4" aria-hidden="true" />
      {clockText(seconds)}
      {lastMinute && <span className="sr-only"> (último minuto)</span>}
    </div>
  );
}

function QuestionBlock({
  question,
  index,
  value,
  disabled,
  onChoice,
  onText,
}: {
  question: InProgressAttempt["questions"][number];
  index: number;
  value: AnswerValue | undefined;
  disabled: boolean;
  onChoice: (v: AnswerValue) => void;
  onText: (v: string) => void;
}) {
  const n = index + 1;
  const answered = isAnswered(value);
  const legendId = `q-${question.id}-legend`;
  return (
    <fieldset
      aria-labelledby={legendId}
      disabled={disabled}
      className={cn(
        "grid min-w-0 gap-3 rounded-lg border bg-card p-4 shadow-sm",
        answered ? "border-success/50" : "border-border",
      )}
    >
      <div id={legendId} className="flex items-start gap-3">
        <span
          className={cn(
            "grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold",
            answered ? "bg-success-soft text-success-strong" : "bg-muted",
          )}
          aria-hidden="true"
        >
          {n}
        </span>
        <span className="min-w-0 flex-1">
          <span className="sr-only">Pregunta {n}: </span>
          <span className="block font-semibold break-words whitespace-pre-line">{question.text}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {pointsText(question.points)}
            {answered ? (
              <span className="inline-flex items-center gap-1 font-semibold text-success-strong">
                <CheckCircle2 className="size-3" aria-hidden="true" /> Respondida
              </span>
            ) : (
              <span>Sin responder</span>
            )}
          </span>
        </span>
      </div>
      {question.type === "open" ? (
        <div className="grid gap-1.5">
          <Label htmlFor={`a-${question.id}`} className="sr-only">
            Tu respuesta a la pregunta {n}
          </Label>
          <Textarea
            id={`a-${question.id}`}
            rows={4}
            maxLength={10_000}
            placeholder="Escribe tu respuesta…"
            value={typeof value === "string" ? value : ""}
            onChange={(e) => onText(e.target.value)}
          />
        </div>
      ) : (
        <div className="grid gap-2">
          {question.type === "multiple" && (
            <p className="text-xs text-muted-foreground">Selecciona todas las respuestas correctas.</p>
          )}
          {question.options.map((o) => {
            const checked = Array.isArray(value) ? value.includes(o.id) : value === o.id;
            return (
              <label
                key={o.id}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-border px-3 py-2 text-sm has-[:checked]:border-foreground has-[:checked]:bg-primary-soft has-[:disabled]:cursor-not-allowed has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
              >
                <input
                  type={question.type === "single" ? "radio" : "checkbox"}
                  name={`q-${question.id}`}
                  value={o.id}
                  checked={checked}
                  onChange={(e) => {
                    if (question.type === "single") onChoice(o.id);
                    else {
                      const current = Array.isArray(value) ? value : [];
                      onChoice(e.target.checked ? [...current, o.id] : current.filter((id) => id !== o.id));
                    }
                  }}
                  className="size-4 shrink-0 accent-foreground"
                />
                <span className="min-w-0 break-words">{o.text}</span>
              </label>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}

/**
 * Presentar un examen (beta app.js:1471-1546). El servidor es la autoridad: el reloj se calcula con su hora, las
 * respuestas se guardan solas y, si el tiempo se agota, el servidor envía el intento con lo último guardado.
 */
export function ExamRunner({
  title,
  subject,
  attempt,
  receivedAt,
  onSubmitted,
  onClosed,
}: {
  title: string;
  subject: string;
  attempt: InProgressAttempt;
  receivedAt: number;
  onSubmitted: (receipt: AttemptReceipt) => void;
  /** El tiempo terminó o el servidor ya no acepta respuestas: recargar el examen. */
  onClosed: (reason: "timeout" | "closed") => void;
}) {
  const tz = useTimeZone();
  const remainingMs = useServerCountdown(attempt, receivedAt);
  const [answers, setAnswers] = useState<Answers>(attempt.answers);
  const answersRef = useRef<Answers>(attempt.answers);
  const version = useRef(0);
  const savedVersion = useRef(0);
  const inFlight = useRef<Promise<void> | null>(null);
  const textTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [status, setStatus] = useState<SaveStatus>({ kind: "idle" });
  const [phase, setPhase] = useState<"answering" | "submitting" | "closing">("answering");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [announcement, setAnnouncement] = useState("");
  // Solo se anuncian los umbrales que se cruzan mientras se presenta (no los que ya habían pasado al abrir).
  const announced = useRef(
    new Set(remainingMs === null ? [] : ANNOUNCE_AT.filter((mark) => Math.ceil(remainingMs / 1000) <= mark)),
  );
  const closing = useRef(false);

  const total = attempt.questions.length;
  const answeredCount = attempt.questions.filter((q) => isAnswered(answers[q.id])).length;
  const missing = total - answeredCount;

  const close = useCallback(
    (reason: "timeout" | "closed", waitMs: number) => {
      if (closing.current) return;
      closing.current = true;
      setPhase("closing");
      clearTimeout(textTimer.current);
      clearTimeout(retryTimer.current);
      setTimeout(() => onClosed(reason), waitMs);
    },
    [onClosed],
  );

  /** Guarda hasta que no queden cambios pendientes. `false` si no se pudo. */
  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(retryTimer.current);
    while (savedVersion.current < version.current) {
      if (inFlight.current) {
        await inFlight.current.catch(() => undefined);
        continue;
      }
      const v = version.current;
      setStatus({ kind: "saving" });
      const request = saveAnswers(attempt.attemptId, answersRef.current).then((r) => {
        savedVersion.current = Math.max(savedVersion.current, v);
        setStatus({ kind: "saved", at: r.savedAt });
      });
      inFlight.current = request;
      try {
        await request;
      } catch (e) {
        if (isClosedError(e)) {
          setStatus({ kind: "error", message: errorMessage(e) });
          close("closed", 0);
        } else {
          setStatus({ kind: "error", message: `${errorMessage(e)} Reintentaremos en unos segundos.` });
          if (!closing.current) retryTimer.current = setTimeout(() => void flush(), RETRY_MS);
        }
        return false;
      } finally {
        if (inFlight.current === request) inFlight.current = null;
      }
    }
    return true;
  }, [attempt.attemptId, close]);

  const update = (questionId: string, value: AnswerValue, immediate: boolean) => {
    if (phase !== "answering") return;
    const next = { ...answersRef.current, [questionId]: value };
    answersRef.current = next;
    setAnswers(next);
    version.current += 1;
    clearTimeout(textTimer.current);
    if (immediate) void flush();
    else textTimer.current = setTimeout(() => void flush(), TEXT_SAVE_DELAY_MS);
  };

  // Avisos a 5 min y 1 min; al llegar a 0, último guardado y recarga cuando el servidor haya enviado el intento.
  useEffect(() => {
    if (remainingMs === null || closing.current) return;
    const seconds = Math.ceil(remainingMs / 1000);
    for (const mark of ANNOUNCE_AT) {
      if (seconds <= mark && seconds > 0 && !announced.current.has(mark)) {
        announced.current.add(mark);
        setAnnouncement(`Quedan ${mark === 60 ? "1 minuto" : "5 minutos"} para terminar el examen.`);
      }
    }
    if (remainingMs <= 0) {
      setAnnouncement("Se terminó el tiempo. Tu examen se enviará con tus respuestas guardadas.");
      void flush();
      close("timeout", Math.max(0, SERVER_CLOSE_WAIT_MS + remainingMs));
    }
  }, [remainingMs, flush, close]);

  useEffect(
    () => () => {
      clearTimeout(textTimer.current);
      clearTimeout(retryTimer.current);
    },
    [],
  );

  const unsaved = () => savedVersion.current < version.current || inFlight.current !== null;
  useBlocker({
    shouldBlockFn: () => {
      if (!unsaved() || closing.current) return false;
      void flush();
      return !window.confirm("Hay respuestas que todavía no se guardan. ¿Salir de todos modos?");
    },
    enableBeforeUnload: () => unsaved() && !closing.current,
  });

  const submit = async () => {
    if (phase !== "answering") return;
    setPhase("submitting");
    setSubmitError(null);
    clearTimeout(textTimer.current);
    const saved = await flush();
    if (closing.current) return;
    if (!saved) {
      setPhase("answering");
      setSubmitError(
        new ApiRequestError(
          0,
          "SAVE_FAILED",
          "No se pudieron guardar tus últimas respuestas. Revisa tu conexión e intenta de nuevo.",
        ),
      );
      return;
    }
    try {
      const receipt = await submitAttempt(attempt.attemptId);
      closing.current = true;
      setConfirmOpen(false);
      onSubmitted(receipt);
    } catch (e) {
      if (isClosedError(e)) {
        setConfirmOpen(false);
        close("closed", 0);
        return;
      }
      setPhase("answering");
      setSubmitError(e);
    }
  };

  const savedAt = (iso: string) =>
    new Intl.DateTimeFormat("es-MX", { timeZone: tz, hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(
      new Date(iso),
    );
  const locked = phase !== "answering";

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="sticky top-17 z-10 -mx-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-background/95 px-4 py-2.5 backdrop-blur md:-mx-7 md:px-7">
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-extrabold">{title}</h1>
          <p className="truncate text-xs text-muted-foreground">{subject}</p>
        </div>
        <p className="text-sm font-semibold tabular-nums">
          {answeredCount} de {total} respondidas
        </p>
        {remainingMs !== null && <Timer remainingMs={remainingMs} />}
      </div>
      <div aria-live="assertive" className="sr-only">
        {announcement}
      </div>

      {phase === "closing" ? (
        <Notice tone="warning" title="Se terminó el tiempo">
          <span className="flex items-center gap-2">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Enviando tus respuestas guardadas…
          </span>
        </Notice>
      ) : remainingMs === null ? (
        <Notice>Sin límite de tiempo: envíalo antes de la fecha límite. Tus respuestas se guardan solas.</Notice>
      ) : null}

      <form
        noValidate
        className="grid min-w-0 gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!locked) setConfirmOpen(true);
        }}
      >
        <ol className="grid gap-4">
          {attempt.questions.map((q, i) => (
            <li key={q.id}>
              <QuestionBlock
                question={q}
                index={i}
                value={answers[q.id]}
                disabled={locked}
                onChoice={(v) => update(q.id, v, true)}
                onText={(v) => update(q.id, v, false)}
              />
            </li>
          ))}
        </ol>
        <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background/95 px-4 py-3 md:mx-0 md:rounded-md md:border">
          <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            {status.kind === "saving" ? (
              <>
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> Guardando…
              </>
            ) : status.kind === "saved" ? (
              <>
                <CheckCircle2 className="size-3.5 text-success-strong" aria-hidden="true" /> Guardado a las{" "}
                {savedAt(status.at)}
              </>
            ) : status.kind === "error" ? (
              <span role="alert" className="flex items-center gap-1.5 font-semibold text-destructive-strong">
                <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" /> {status.message}
              </span>
            ) : (
              "Tus respuestas se guardan automáticamente."
            )}
          </p>
          <Button type="submit" size="lg" disabled={locked}>
            {phase === "submitting" ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Send aria-hidden="true" />
            )}
            Enviar examen
          </Button>
        </div>
      </form>

      {createPortal(
        <ConfirmDialog
          open={confirmOpen}
          onClose={() => phase !== "submitting" && setConfirmOpen(false)}
          title="Enviar examen"
          confirmLabel="Enviar"
          pending={phase === "submitting"}
          error={submitError}
          onConfirm={() => void submit()}
        >
          {missing > 0 ? (
            <Notice tone="warning">
              Te {missing === 1 ? "falta 1 pregunta" : `faltan ${missing} preguntas`} sin responder.
            </Notice>
          ) : (
            <p>Respondiste las {total} preguntas.</p>
          )}
          <p>¿Enviar el examen? Ya no podrás cambiar tus respuestas.</p>
        </ConfirmDialog>,
        document.body,
      )}
    </div>
  );
}
