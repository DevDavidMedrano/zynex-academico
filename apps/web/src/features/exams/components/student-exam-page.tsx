import { getRouteApi, Link } from "@tanstack/react-router";
import type { AttemptReceipt, StudentExam } from "@zynex/contracts";
import {
  AlarmClock,
  ArrowLeft,
  CheckCircle2,
  Eye,
  Info,
  Loader2,
  PlayCircle,
  Printer,
  Receipt as ReceiptIcon,
  Star,
  Timer,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { useMe } from "@/features/auth/api/auth-api";
import { DataList, DateTime } from "@/features/coursework/components/shared";
import { formatRelative } from "@/features/coursework/lib/datetime";
import { KIND_LABELS, latePolicyText } from "@/features/coursework/lib/labels";
import { formatPoints, useGradeFormat } from "@/features/grading/lib/format";
import { errorMessage } from "@/lib/api-client";
import { useInvalidateMyExam, useMyExam, useStartAttempt } from "../api/exams-api";
import { attemptsText, durationText, pointsText } from "../lib/labels";
import { AnswerOptions, OpenAnswer } from "./answer-options";
import { ExamRunner } from "./exam-runner";

const routeApi = getRouteApi("/_app/mis-examenes/$examId");

interface ReceiptView {
  receiptNumber: string;
  number: number;
  submittedAt: string;
  autoSubmitted: boolean;
  late: boolean;
}

/** Comprobante del intento con folio; se puede imprimir o guardar como PDF. */
function ExamReceiptDialog({
  receipt,
  title,
  subject,
  onClose,
}: {
  receipt: ReceiptView | null;
  title: string;
  subject: string;
  onClose: () => void;
}) {
  const me = useMe().data;
  return (
    <Dialog open={receipt !== null} onClose={onClose} title="Examen enviado">
      {receipt && (
        <div className="grid gap-4">
          <div className="grid gap-3" data-print-area>
            <h2 className="hidden text-lg font-bold print:block">ZYNEX Académico · Comprobante de examen</h2>
            <div className="grid justify-items-center gap-1 text-center">
              <CheckCircle2 className="size-10 text-success print:hidden" aria-hidden="true" />
              <p className="text-sm text-muted-foreground">Guarda tu folio como comprobante.</p>
              <p className="rounded-md bg-primary-soft px-4 py-2 font-mono text-xl font-extrabold tracking-wide">
                <span className="sr-only">Folio: </span>
                {receipt.receiptNumber}
              </p>
            </div>
            {receipt.autoSubmitted && (
              <Notice tone="warning">Se envió por tiempo, con tus últimas respuestas guardadas.</Notice>
            )}
            {receipt.late && <Notice tone="warning">Se registró como intento tardío.</Notice>}
            <DataList
              items={[
                ["Alumno", me?.fullName ?? "—"],
                ["Examen", `${title} · ${subject}`],
                ["Fecha y hora", <DateTime key="d" iso={receipt.submittedAt} />],
                ["Intento", String(receipt.number)],
              ]}
            />
          </div>
          <div className="flex flex-wrap justify-end gap-2 print:hidden">
            <Button variant="outline" onClick={() => window.print()}>
              <Printer aria-hidden="true" /> Imprimir o guardar PDF
            </Button>
            <Button onClick={onClose}>Listo</Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

/** «Antes de comenzar» (beta app.js:715-738): reglas del examen y botón para iniciar o un nuevo intento. */
function BeforeStart({ exam, examId }: { exam: StudentExam; examId: string }) {
  const start = useStartAttempt(examId);
  const a = exam.assignment;
  const d = exam.decision;
  if (!d.allowed) {
    if (exam.attempts.length > 0 || exam.grade) return null;
    return <Notice title="No puedes presentar el examen">{d.message}</Notice>;
  }
  return (
    <Card className="grid min-w-0 gap-4">
      <CardTitle>{exam.attemptsUsed > 0 ? "Nuevo intento" : "Antes de comenzar"}</CardTitle>
      <ul className="grid list-disc gap-1.5 pl-5 text-sm">
        <li>
          {exam.questions} {exam.questions === 1 ? "pregunta" : "preguntas"} · {pointsText(exam.maxPoints)} en total.
        </li>
        <li>
          {exam.settings.durationMinutes ? (
            <>
              Tienes <b>{exam.settings.durationMinutes} minutos</b> desde que presionas «Comenzar». Al terminar el
              tiempo, el examen se envía solo.
            </>
          ) : (
            "Sin límite de tiempo; envíalo antes de la fecha límite."
          )}
        </li>
        <li>
          Fecha límite:{" "}
          <b>
            <DateTime iso={a.dueAt} />
          </b>{" "}
          ({formatRelative(a.dueAt)}).
        </li>
        <li>
          Intentos usados: <b>{attemptsText(exam.attemptsUsed, a.maxAttempts)}</b>
          {a.maxAttempts !== 1 && " (cuenta la nota más alta)"}.
        </li>
        <li>Tus respuestas se guardan automáticamente mientras contestas.</li>
      </ul>
      {d.late && (
        <Notice tone="warning">
          La fecha límite ya pasó: se registrará como intento tardío
          {a.latePolicy === "penalize" ? ` con ${a.latePenaltyPct} % de penalización` : ""}.
        </Notice>
      )}
      {start.isError && <Notice tone="error">{errorMessage(start.error)}</Notice>}
      <div>
        <Button size="lg" onClick={() => !start.isPending && start.mutate()} disabled={start.isPending}>
          {start.isPending ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <PlayCircle aria-hidden="true" />
          )}
          {exam.attemptsUsed > 0 ? "Presentar nuevo intento" : "Comenzar examen"}
        </Button>
      </div>
    </Card>
  );
}

/** Nota, intentos y comprobantes (beta app.js:1552-1575). */
function ExamOutcome({ exam, onReceipt }: { exam: StudentExam; onReceipt: (r: ReceiptView) => void }) {
  const fmt = useGradeFormat();
  if (exam.attempts.length === 0) return null;
  const attempts = [...exam.attempts].sort((x, y) => y.number - x.number);
  const pending = !exam.grade;
  return (
    <Card className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>Resultado</CardTitle>
        {exam.grade ? (
          <Badge tone={fmt.isFailing(exam.grade.value) ? "danger" : "success"}>
            <Star className="size-3" aria-hidden="true" /> Calificado
          </Badge>
        ) : (
          <Badge>
            <Eye className="size-3" aria-hidden="true" /> En revisión
          </Badge>
        )}
      </div>
      {exam.grade ? (
        <div className="grid gap-1 rounded-md bg-success-soft px-4 py-3">
          <p className="text-sm text-muted-foreground">Tu calificación</p>
          <p className="text-3xl font-extrabold tabular-nums">{fmt.withScale(exam.grade.value)}</p>
          {exam.grade.penaltyPct > 0 && (
            <p className="text-xs">Incluye {exam.grade.penaltyPct} % de penalización por intento tardío.</p>
          )}
          {exam.grade.feedback && (
            <p className="mt-2 text-sm whitespace-pre-line">
              <b>Retroalimentación:</b> {exam.grade.feedback}
            </p>
          )}
        </div>
      ) : (
        <Notice>
          {pending && exam.attempts.some((x) => x.pending)
            ? "Tu examen fue enviado. Tu docente revisará las preguntas abiertas y publicará la calificación."
            : "Tu examen fue enviado. La calificación se publicará pronto."}
        </Notice>
      )}
      <div className="grid gap-2">
        <h3 className="text-sm font-bold">Intentos ({attempts.length})</h3>
        <ul className="grid gap-1.5">
          {attempts.map((t) => (
            <li
              key={t.number}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm"
            >
              <span className="min-w-0">
                <span className="block font-semibold">
                  Intento {t.number}
                  {t.value !== null ? ` · ${fmt.withScale(t.value)}` : t.pending ? " · en revisión" : ""}
                </span>
                <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                  <DateTime iso={t.submittedAt} />
                  {t.receiptNumber && (
                    <>
                      · Folio <span className="font-mono">{t.receiptNumber}</span>
                    </>
                  )}
                  {t.autoSubmitted && (
                    <span className="inline-flex items-center gap-1">
                      · <Timer className="size-3" aria-hidden="true" /> enviado por tiempo
                    </span>
                  )}
                  {t.late && (
                    <span className="inline-flex items-center gap-1 font-semibold text-pending-strong">
                      · <AlarmClock className="size-3" aria-hidden="true" /> tardío
                    </span>
                  )}
                </span>
              </span>
              {t.receiptNumber && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    onReceipt({
                      receiptNumber: t.receiptNumber ?? "",
                      number: t.number,
                      submittedAt: t.submittedAt,
                      autoSubmitted: t.autoSubmitted,
                      late: t.late,
                    })
                  }
                >
                  <ReceiptIcon aria-hidden="true" /> Comprobante <span className="sr-only">del intento {t.number}</span>
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

/** Respuestas correctas: solo si el servidor las envía (nota publicada y examen cerrado para todos). */
function AnswersReview({ exam }: { exam: StudentExam }) {
  if (exam.attempts.length === 0) return null;
  if (!exam.review) {
    return exam.reviewNote ? (
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {exam.reviewNote}
      </p>
    ) : null;
  }
  return (
    <Card className="grid min-w-0 gap-3">
      <CardTitle>Tus respuestas</CardTitle>
      <ol className="grid gap-3">
        {exam.review.map((q, i) => (
          <li key={q.questionId} className="grid min-w-0 gap-2 rounded-md border border-border p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="min-w-0 flex-1 font-semibold break-words whitespace-pre-line">
                {i + 1}. {q.text}
              </p>
              <span className="shrink-0 text-sm font-bold tabular-nums">
                {formatPoints(q.earned)} / {formatPoints(q.points)}
                <span className="sr-only"> puntos</span>
              </span>
            </div>
            {q.type === "open" ? (
              <OpenAnswer answer={q.answer} />
            ) : (
              <AnswerOptions type={q.type} options={q.options} answer={q.answer} />
            )}
          </li>
        ))}
      </ol>
    </Card>
  );
}

/** Examen del alumno: antes de comenzar, presentar (con reloj del servidor) y resultado. */
export function StudentExamPage() {
  const { examId } = routeApi.useParams();
  const exam = useMyExam(examId);
  const invalidate = useInvalidateMyExam(examId);
  const [receipt, setReceipt] = useState<ReceiptView | null>(null);
  const [closedNotice, setClosedNotice] = useState<string | null>(null);

  const back = (
    <Button asChild variant="ghost" size="sm" className="justify-self-start">
      <Link to="/mis-examenes">
        <ArrowLeft aria-hidden="true" /> Exámenes
      </Link>
    </Button>
  );
  if (exam.isPending) {
    return (
      <div className="grid gap-6">
        {back}
        <LoadingState />
      </div>
    );
  }
  if (exam.isError) {
    return (
      <div className="grid gap-6">
        {back}
        <ErrorState error={exam.error} onRetry={() => void exam.refetch()} />
      </div>
    );
  }
  const data = exam.data;
  const a = data.assignment;

  if (data.inProgress) {
    return (
      <ExamRunner
        // Al recargar (por ejemplo, tras agotarse el tiempo) se vuelve a montar con la hora del servidor.
        key={`${data.inProgress.attemptId}-${data.receivedAt}`}
        title={a.title}
        subject={a.course.subject}
        attempt={data.inProgress}
        receivedAt={data.receivedAt}
        onSubmitted={(r: AttemptReceipt) => {
          setClosedNotice(null);
          setReceipt({ ...r, number: r.versionNumber });
          void invalidate();
        }}
        onClosed={(reason) => {
          setClosedNotice(
            reason === "timeout"
              ? "Se terminó el tiempo: tu examen se envió con tus últimas respuestas guardadas."
              : "El examen ya no acepta respuestas: se envió con tus últimas respuestas guardadas.",
          );
          void invalidate();
        }}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      {back}
      <PageHeader title={a.title} description={`${KIND_LABELS[a.kind]} en línea · ${a.course.subject}`} />
      <div aria-live="polite">
        {closedNotice && (
          <Notice tone="warning" title="Se envió por tiempo">
            {closedNotice}
          </Notice>
        )}
      </div>
      <div className="grid min-w-0 gap-6 lg:grid-cols-2 lg:items-start">
        <Card className="grid min-w-0 gap-4">
          <CardTitle>Detalles</CardTitle>
          <DataList
            items={[
              ["Disponible desde", <DateTime key="f" iso={a.availableFrom} />],
              ["Fecha límite", <DateTime key="d" iso={a.dueAt} />],
              ...(a.closesAt
                ? [["Cierre definitivo", <DateTime key="c" iso={a.closesAt} />] as [string, ReactNode]]
                : []),
              ["Preguntas", `${data.questions} · ${pointsText(data.maxPoints)}`],
              ["Duración", durationText(data.settings.durationMinutes)],
              ["Intentos", attemptsText(data.attemptsUsed, a.maxAttempts)],
              ["Después de la fecha límite", latePolicyText(a.latePolicy, a.latePenaltyPct)],
            ]}
          />
          <div className="grid gap-1">
            <h2 className="text-sm font-bold">Instrucciones</h2>
            <p className="text-sm break-words whitespace-pre-line">
              {a.instructions || "Sin instrucciones adicionales."}
            </p>
          </div>
        </Card>
        <div className="grid min-w-0 gap-4">
          <BeforeStart exam={data} examId={examId} />
          <ExamOutcome exam={data} onReceipt={setReceipt} />
          <AnswersReview exam={data} />
        </div>
      </div>
      <ExamReceiptDialog
        receipt={receipt}
        title={a.title}
        subject={a.course.subject}
        onClose={() => setReceipt(null)}
      />
    </div>
  );
}
