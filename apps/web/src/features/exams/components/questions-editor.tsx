import { ArrowDown, ArrowUp, CheckCircle2, Circle, Copy, Plus, Trash2, X } from "lucide-react";
import { type KeyboardEvent, useId, useState } from "react";
import { createPortal } from "react-dom";
import { Controller, type UseFormReturn, useFieldArray, useWatch } from "react-hook-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatPoints } from "@/features/grading/lib/format";
import { pointsText, QUESTION_TYPE_LABELS } from "../lib/labels";
import {
  duplicateQuestion,
  type ExamFormOutput,
  type ExamFormValues,
  newQuestion,
  questionsTotal,
} from "../schemas/exam-form.schema";

type ExamForm = UseFormReturn<ExamFormValues, unknown, ExamFormOutput>;

const MAX_QUESTIONS = 100;
const MAX_OPTIONS = 10;
const MAX_KEYWORDS = 20;

const ADD_BUTTONS = [
  { kind: "single", label: "Opción única" },
  { kind: "multiple", label: "Selección múltiple" },
  { kind: "true_false", label: "Verdadero / Falso" },
  { kind: "open", label: "Abierta" },
] as const;

/** Palabras clave como etiquetas: Enter o coma agrega; cada una se quita con su botón. */
function KeywordsInput({
  id,
  value,
  onChange,
  describedBy,
}: {
  id: string;
  value: string[];
  onChange: (v: string[]) => void;
  describedBy?: string;
}) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const parts = draft
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    const next = [...value];
    for (const p of parts) {
      if (next.length >= MAX_KEYWORDS) break;
      if (!next.some((k) => k.toLowerCase() === p.toLowerCase())) next.push(p.slice(0, 80));
    }
    onChange(next);
    setDraft("");
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      add();
    } else if (e.key === "Backspace" && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };
  return (
    <div className="grid gap-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Palabras clave agregadas">
          {value.map((k) => (
            <li key={k}>
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft py-0.5 pr-1 pl-2.5 text-xs font-semibold">
                {k}
                <button
                  type="button"
                  onClick={() => onChange(value.filter((x) => x !== k))}
                  className="grid size-5 place-items-center rounded-full hover:bg-primary/40"
                  aria-label={`Quitar la palabra clave «${k}»`}
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <Input
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => draft.trim() && add()}
          maxLength={200}
          placeholder="Ej. hipotenusa, catetos"
          aria-describedby={describedBy}
          disabled={value.length >= MAX_KEYWORDS}
        />
        <Button type="button" variant="outline" onClick={add} disabled={!draft.trim()}>
          <Plus aria-hidden="true" /> Agregar
        </Button>
      </div>
    </div>
  );
}

const markClass =
  "flex shrink-0 items-center gap-1.5 rounded-md border border-border px-2 py-2 text-xs font-semibold has-[:checked]:border-success has-[:checked]:bg-success-soft has-[:checked]:text-success-strong has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring";

/** Texto de la marca «Correcta» (en móvil solo visible cuando está marcada; siempre para lectores de pantalla). */
function MarkText({ correct, n }: { correct: boolean; n: number }) {
  return (
    <>
      <span className={correct ? "" : "sr-only sm:not-sr-only"}>Correcta</span>
      <span className="sr-only"> (opción {n})</span>
    </>
  );
}

function OptionsEditor({ form, index }: { form: ExamForm; index: number }) {
  const baseId = useId();
  const name = `questions.${index}.options` as const;
  const { fields, append, remove } = useFieldArray({ control: form.control, name });
  const type = useWatch({ control: form.control, name: `questions.${index}.type` });
  const options = useWatch({ control: form.control, name }) ?? [];
  const error = form.formState.errors.questions?.[index]?.options;
  const errorId = `${baseId}-error`;
  const single = type === "single";

  const markSingle = (j: number) => {
    for (let k = 0; k < options.length; k++) {
      form.setValue(`questions.${index}.options.${k}.correct`, k === j, { shouldDirty: true });
    }
  };

  return (
    <fieldset className="grid min-w-0 gap-2" aria-describedby={error?.message ? errorId : undefined}>
      <legend className="mb-1 text-sm font-semibold">
        Opciones{" "}
        <span className="font-normal text-muted-foreground">
          — marca {single ? "la respuesta correcta" : "todas las respuestas correctas"}
        </span>
      </legend>
      <ul className="grid gap-2">
        {fields.map((field, j) => {
          const correct = options[j]?.correct ?? false;
          return (
            <li key={field.id} className="flex min-w-0 items-center gap-2">
              {single ? (
                <label className={markClass} title="Respuesta correcta">
                  <input
                    type="radio"
                    name={`${baseId}-correct`}
                    checked={correct}
                    onChange={() => markSingle(j)}
                    className="size-4 accent-success"
                  />
                  <MarkText correct={correct} n={j + 1} />
                </label>
              ) : (
                <label className={markClass} title="Respuesta correcta">
                  <input
                    type="checkbox"
                    {...form.register(`questions.${index}.options.${j}.correct`)}
                    className="size-4 accent-success"
                  />
                  <MarkText correct={correct} n={j + 1} />
                </label>
              )}
              <Input
                {...form.register(`questions.${index}.options.${j}.text`)}
                aria-label={`Texto de la opción ${j + 1} de la pregunta ${index + 1}`}
                placeholder={`Opción ${j + 1}`}
                maxLength={500}
                aria-invalid={Boolean(error?.message) && !options[j]?.text.trim()}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9 shrink-0 text-destructive-strong"
                onClick={() => remove(j)}
                disabled={fields.length <= 2}
                aria-label={`Quitar la opción ${j + 1} de la pregunta ${index + 1}`}
              >
                <X aria-hidden="true" />
              </Button>
            </li>
          );
        })}
      </ul>
      <div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => append({ optionId: "", text: "", correct: false })}
          disabled={fields.length >= MAX_OPTIONS}
        >
          <Plus aria-hidden="true" /> Agregar opción
        </Button>
      </div>
      {error?.message && (
        <p id={errorId} className="text-xs font-semibold text-destructive-strong">
          {error.message}
        </p>
      )}
    </fieldset>
  );
}

function QuestionCard({
  form,
  index,
  count,
  onMove,
  onDuplicate,
  onRemove,
}: {
  form: ExamForm;
  index: number;
  count: number;
  onMove: (to: number) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const id = useId();
  const type = useWatch({ control: form.control, name: `questions.${index}.type` });
  const e = form.formState.errors.questions?.[index];
  const n = index + 1;
  return (
    <li className="grid min-w-0 gap-3 rounded-md border border-border bg-card p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold">
          Pregunta {n}
          <Badge>{QUESTION_TYPE_LABELS[type]}</Badge>
        </h3>
        <div className="flex gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={() => onMove(index - 1)}
            disabled={index === 0}
            aria-label={`Subir la pregunta ${n}`}
          >
            <ArrowUp aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={() => onMove(index + 1)}
            disabled={index === count - 1}
            aria-label={`Bajar la pregunta ${n}`}
          >
            <ArrowDown aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={onDuplicate}
            disabled={count >= MAX_QUESTIONS}
            aria-label={`Duplicar la pregunta ${n}`}
          >
            <Copy aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 text-destructive-strong"
            onClick={onRemove}
            aria-label={`Eliminar la pregunta ${n}`}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>
      </div>
      <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_8rem]">
        <FormField id={`${id}-text`} label="Enunciado" error={e?.text?.message}>
          {(a11y) => (
            <Textarea
              {...a11y}
              {...form.register(`questions.${index}.text`)}
              rows={2}
              maxLength={4000}
              placeholder="Escribe la pregunta…"
            />
          )}
        </FormField>
        <FormField id={`${id}-points`} label="Puntos" error={e?.points?.message}>
          {(a11y) => (
            <Input
              {...a11y}
              {...form.register(`questions.${index}.points`, { valueAsNumber: true })}
              type="number"
              inputMode="decimal"
              min={0.5}
              max={1000}
              step={0.5}
            />
          )}
        </FormField>
      </div>
      {type === "open" ? (
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <Controller
            control={form.control}
            name={`questions.${index}.keywords`}
            render={({ field }) => (
              <div className="grid min-w-0 content-start gap-1.5">
                <Label htmlFor={`${id}-kw`}>Palabras clave (para calificar automático)</Label>
                <KeywordsInput
                  id={`${id}-kw`}
                  value={field.value}
                  onChange={field.onChange}
                  describedBy={`${id}-kw-hint`}
                />
                <p id={`${id}-kw-hint`} className="text-xs text-muted-foreground">
                  Se comparan sin acentos ni mayúsculas, como palabra completa; puntaje proporcional a las claves
                  encontradas. Sin claves, la revisas tú.
                </p>
              </div>
            )}
          />
          <FormField
            id={`${id}-guide`}
            label="Respuesta esperada"
            hint="Solo la ves tú (te sirve de guía al revisar)."
            error={e?.guide?.message}
          >
            {(a11y) => <Textarea {...a11y} {...form.register(`questions.${index}.guide`)} rows={3} maxLength={4000} />}
          </FormField>
        </div>
      ) : (
        <OptionsEditor form={form} index={index} />
      )}
    </li>
  );
}

/** Vista de solo lectura cuando el examen ya tiene intentos. */
function LockedQuestions({ questions }: { questions: ExamFormValues["questions"] }) {
  return (
    <ol className="grid gap-3">
      {questions.map((q, i) => (
        <li key={q.questionId || i} className="grid gap-2 rounded-md border border-border bg-card p-3 text-sm">
          <p className="flex flex-wrap items-center gap-2 font-bold">
            {i + 1}. <span className="min-w-0 break-words whitespace-pre-line">{q.text}</span>
            <Badge>{QUESTION_TYPE_LABELS[q.type]}</Badge>
            <span className="text-xs font-normal text-muted-foreground">{pointsText(q.points)}</span>
          </p>
          {q.type === "open" ? (
            <p className="text-xs text-muted-foreground">
              Palabras clave: {q.keywords.length ? q.keywords.join(", ") : "ninguna (revisión manual)"}
              {q.guide && <> · Respuesta esperada: {q.guide}</>}
            </p>
          ) : (
            <ul className="grid gap-1">
              {q.options.map((o, j) => (
                <li key={o.optionId || j} className="flex items-start gap-2">
                  {o.correct ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success-strong" aria-hidden="true" />
                  ) : (
                    <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  )}
                  <span className="min-w-0 break-words">
                    {o.text}
                    {o.correct && <b className="text-success-strong"> (correcta)</b>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Editor de preguntas (beta app.js:1960-2017): agregar por tipo, ordenar, duplicar, eliminar y total en vivo. */
export function QuestionsEditor({ form, locked }: { form: ExamForm; locked: boolean }) {
  const { fields, append, remove, move, insert } = useFieldArray({ control: form.control, name: "questions" });
  const values = useWatch({ control: form.control, name: "questions" }) ?? [];
  const [toRemove, setToRemove] = useState<number | null>(null);
  const total = questionsTotal(values);
  const error = form.formState.errors.questions;

  const summary = (
    <p className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-success-soft px-3 py-2 text-sm font-semibold text-success-strong">
      <span>
        {values.length} {values.length === 1 ? "pregunta" : "preguntas"}
      </span>
      <span aria-live="polite">
        Puntaje total: <span className="tabular-nums">{formatPoints(total)}</span>
      </span>
    </p>
  );

  if (locked) {
    return (
      <div className="grid min-w-0 gap-3">
        <LockedQuestions questions={values} />
        {summary}
      </div>
    );
  }

  const add = (kind: (typeof ADD_BUTTONS)[number]["kind"]) => {
    append(newQuestion(kind), { shouldFocus: false });
    // Lleva el foco al enunciado de la pregunta nueva.
    requestAnimationFrame(() => form.setFocus(`questions.${fields.length}.text`));
  };

  return (
    <div className="grid min-w-0 gap-4">
      {fields.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aún no hay preguntas. Agrega la primera:</p>
      ) : (
        <ol className="grid gap-3">
          {fields.map((field, i) => (
            <QuestionCard
              key={field.id}
              form={form}
              index={i}
              count={fields.length}
              onMove={(to) => move(i, to)}
              onDuplicate={() => {
                const q = values[i];
                if (q) insert(i + 1, duplicateQuestion(q));
              }}
              onRemove={() => setToRemove(i)}
            />
          ))}
        </ol>
      )}
      {error?.message && <p className="text-xs font-semibold text-destructive-strong">{error.message}</p>}
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-semibold">Agregar pregunta</legend>
        <div className="flex flex-wrap gap-2">
          {ADD_BUTTONS.map((b) => (
            <Button
              key={b.kind}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => add(b.kind)}
              disabled={fields.length >= MAX_QUESTIONS}
            >
              <Plus aria-hidden="true" /> {b.label}
            </Button>
          ))}
        </div>
      </fieldset>
      {summary}
      {/* Fuera del <form>: los botones del diálogo no deben enviar el examen. */}
      {createPortal(
        <ConfirmDialog
          open={toRemove !== null}
          onClose={() => setToRemove(null)}
          title="Eliminar pregunta"
          confirmLabel="Eliminar"
          destructive
          onConfirm={() => {
            if (toRemove !== null) remove(toRemove);
            setToRemove(null);
          }}
        >
          <p>
            {`Se quitará la pregunta ${toRemove !== null ? toRemove + 1 : ""}${
              toRemove !== null && values[toRemove]?.text.trim()
                ? ` («${values[toRemove]?.text.trim().slice(0, 80)}»)`
                : ""
            }. El cambio se aplica al guardar el examen.`}
          </p>
        </ConfirmDialog>,
        document.body,
      )}
    </div>
  );
}
