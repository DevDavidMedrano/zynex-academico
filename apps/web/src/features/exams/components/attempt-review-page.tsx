import { getRouteApi, useRouter } from "@tanstack/react-router";
import type { AttemptReview } from "@zynex/contracts";
import { AlarmClock, ArrowLeft, CheckCircle2, Eye, FileEdit, Loader2, Save, Send, Timer } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { Textarea } from "@/components/ui/textarea";
import { DataList, DateTime } from "@/features/coursework/components/shared";
import { formatPoints } from "@/features/grading/lib/format";
import { errorMessage } from "@/lib/api-client";
import { useAttemptReview, useReviewAttempt } from "../api/exams-api";
import { QUESTION_TYPE_LABELS } from "../lib/labels";
import { liveTotal, parseReviewScores } from "../schemas/review-form.schema";
import { AnswerOptions, OpenAnswer } from "./answer-options";

const routeApi = getRouteApi("/_app/examenes/intentos/$attemptId");

type Question = AttemptReview["questions"][number];

const initialScore = (q: Question) => {
  const v = q.score ?? q.suggested;
  return v === null ? "" : String(v);
};

function QuestionReview({
  q,
  index,
  value,
  error,
  onChange,
}: {
  q: Question;
  index: number;
  value: string;
  error?: string;
  onChange: (v: string) => void;
}) {
  const n = index + 1;
  const missing = value.trim() === "";
  return (
    <li className="grid min-w-0 gap-3 rounded-md border border-border bg-card p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-bold break-words whitespace-pre-line">
            {n}. {q.text}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge>{QUESTION_TYPE_LABELS[q.type]}</Badge>
            {missing && (
              <Badge tone="pending">
                <Eye className="size-3" aria-hidden="true" /> Por revisar
              </Badge>
            )}
            {q.suggested !== null && <span>Sugerencia: {formatPoints(q.suggested)} pts</span>}
          </p>
        </div>
        <FormField id={`score-${q.id}`} label={`Puntos (de ${formatPoints(q.points)})`} error={error} className="w-36">
          {(a11y) => (
            <Input
              {...a11y}
              type="number"
              inputMode="decimal"
              min={0}
              max={q.points}
              step={0.5}
              value={value}
              onChange={(e) => onChange(e.target.value)}
            />
          )}
        </FormField>
      </div>
      {q.type === "open" ? (
        <div className="grid gap-2">
          <OpenAnswer answer={q.answer} />
          {q.guide && (
            <p className="text-xs text-muted-foreground">
              <b>Respuesta esperada:</b> {q.guide}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            <b>Palabras clave:</b> {q.keywords.length ? q.keywords.join(", ") : "ninguna (revisión manual)"}
          </p>
        </div>
      ) : (
        <AnswerOptions type={q.type} options={q.options} answer={q.answer} />
      )}
    </li>
  );
}

function ReviewForm({ data }: { data: AttemptReview }) {
  const save = useReviewAttempt(data.attempt.id);
  const [scores, setScores] = useState<Record<string, string>>(() =>
    Object.fromEntries(data.questions.map((q) => [q.id, initialScore(q)])),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState(data.grade?.feedback ?? "");
  const [privateNote, setPrivateNote] = useState(data.grade?.privateNote ?? "");
  const [done, setDone] = useState<string | null>(null);
  const total = liveTotal(scores);
  const pendingCount = data.questions.filter((q) => !(scores[q.id] ?? "").trim()).length;

  const submit = (publish: boolean) => {
    if (save.isPending) return;
    setDone(null);
    const parsed = parseReviewScores(data.questions, scores);
    setErrors(parsed.errors);
    if (Object.keys(parsed.errors).length > 0) return;
    save.mutate(
      { scores: parsed.scores, feedback, privateNote, publish },
      {
        onSuccess: () =>
          setDone(publish ? "Nota publicada: el alumno ya puede verla." : "Revisión guardada como borrador."),
      },
    );
  };

  return (
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
      <section aria-labelledby="respuestas" className="grid min-w-0 gap-3">
        <h2 id="respuestas" className="text-lg font-bold">
          Respuestas
        </h2>
        <p className="text-sm text-muted-foreground">
          El sistema propone el puntaje de las preguntas de opción y de las abiertas con palabras clave; puedes ajustar
          cualquiera.
        </p>
        <ol className="grid gap-3">
          {data.questions.map((q, i) => (
            <QuestionReview
              key={q.id}
              q={q}
              index={i}
              value={scores[q.id] ?? ""}
              error={errors[q.id]}
              onChange={(v) => setScores((prev) => ({ ...prev, [q.id]: v }))}
            />
          ))}
        </ol>
      </section>
      <Card className="grid min-w-0 gap-4 xl:sticky xl:top-4">
        <CardTitle>Calificación</CardTitle>
        <p className="text-sm" aria-live="polite">
          Total: <b className="text-xl tabular-nums">{formatPoints(total)}</b> de {formatPoints(data.maxPoints)} puntos
          {pendingCount > 0 && (
            <span className="block text-xs font-semibold text-pending-strong">
              Faltan {pendingCount} {pendingCount === 1 ? "pregunta" : "preguntas"} por calificar.
            </span>
          )}
        </p>
        <FormField id="r-feedback" label="Retroalimentación" hint="La ve el alumno con su nota.">
          {(a11y) => (
            <Textarea
              {...a11y}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              rows={4}
              maxLength={5000}
            />
          )}
        </FormField>
        <FormField id="r-private" label="Observación privada" hint="Solo la ves tú.">
          {(a11y) => (
            <Textarea
              {...a11y}
              value={privateNote}
              onChange={(e) => setPrivateNote(e.target.value)}
              rows={3}
              maxLength={5000}
            />
          )}
        </FormField>
        {Object.keys(errors).length > 0 && (
          <Notice tone="error">Revisa los puntos marcados: cada pregunta necesita un puntaje válido.</Notice>
        )}
        {save.isError && <Notice tone="error">{errorMessage(save.error)}</Notice>}
        <div aria-live="polite">{done && <Notice tone="success">{done}</Notice>}</div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => submit(false)} disabled={save.isPending}>
            {save.isPending && !save.variables?.publish ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Save aria-hidden="true" />
            )}
            Guardar borrador
          </Button>
          <Button type="button" onClick={() => submit(true)} disabled={save.isPending}>
            {save.isPending && save.variables?.publish ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Send aria-hidden="true" />
            )}
            Publicar nota
          </Button>
        </div>
      </Card>
    </div>
  );
}

/** Revisar un intento (beta app.js:1102-1143 y 1577-1588): puntos por pregunta, retroalimentación y publicación. */
export function AttemptReviewPage() {
  const { attemptId } = routeApi.useParams();
  const router = useRouter();
  const review = useAttemptReview(attemptId);

  const back = (
    <Button
      variant="ghost"
      size="sm"
      className="justify-self-start"
      onClick={() => (window.history.length > 1 ? router.history.back() : void router.navigate({ to: "/examenes" }))}
    >
      <ArrowLeft aria-hidden="true" /> Volver
    </Button>
  );
  if (review.isPending) {
    return (
      <div className="grid gap-6">
        {back}
        <LoadingState />
      </div>
    );
  }
  if (review.isError) {
    return (
      <div className="grid gap-6">
        {back}
        <ErrorState error={review.error} onRetry={() => void review.refetch()} />
      </div>
    );
  }
  const { attempt, grade } = review.data;
  return (
    <div className="grid grid-cols-1 gap-6">
      {back}
      <PageHeader
        title={attempt.student.fullName}
        description={
          <>
            Intento {attempt.number} · <span className="font-mono">{attempt.student.username}</span>
          </>
        }
      />
      <Card className="grid gap-3">
        <div className="flex flex-wrap gap-2">
          {grade?.published ? (
            <Badge tone="success">
              <CheckCircle2 className="size-3" aria-hidden="true" /> Nota publicada
            </Badge>
          ) : attempt.pending ? (
            <Badge tone="pending">
              <Eye className="size-3" aria-hidden="true" /> Pendiente de revisión
            </Badge>
          ) : (
            <Badge>
              <FileEdit className="size-3" aria-hidden="true" /> Nota en borrador
            </Badge>
          )}
          {attempt.autoSubmitted && (
            <Badge>
              <Timer className="size-3" aria-hidden="true" /> Enviado al terminar el tiempo
            </Badge>
          )}
          {attempt.late && (
            <Badge tone="pending">
              <AlarmClock className="size-3" aria-hidden="true" /> Tardío
            </Badge>
          )}
        </div>
        <DataList
          items={[
            ["Comenzó", <DateTime key="s" iso={attempt.startedAt} />],
            ["Envió", attempt.submittedAt ? <DateTime key="e" iso={attempt.submittedAt} /> : "En curso"],
            [
              "Puntaje guardado",
              attempt.total === null
                ? "—"
                : `${formatPoints(attempt.total)} de ${formatPoints(review.data.maxPoints)} puntos`,
            ],
          ]}
        />
      </Card>
      {attempt.submittedAt ? (
        <ReviewForm key={attempt.id} data={review.data} />
      ) : (
        <Notice>El alumno todavía está presentando este intento; podrás revisarlo cuando lo envíe.</Notice>
      )}
    </div>
  );
}
