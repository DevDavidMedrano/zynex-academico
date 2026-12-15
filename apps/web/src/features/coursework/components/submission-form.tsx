import {
  type FileInfo,
  type InstitutionSettings,
  type Receipt,
  type StudentAssignment,
  SubmissionContentSchema,
} from "@zynex/contracts";
import { Loader2, Save, Send } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { Notice } from "@/components/ui/notice";
import { Textarea } from "@/components/ui/textarea";
import { ApiRequestError, errorMessage } from "@/lib/api-client";
import { useSubmissionMutations } from "../api/coursework-api";
import { FileUploader } from "./file-uploader";
import { LinksEditor } from "./links-editor";

const MAX_LINKS = 10;

type Allowed = Extract<StudentAssignment["decision"], { allowed: true }>;

/**
 * Formulario de entrega (beta app.js:818-850): archivos, texto y enlaces según las formas permitidas.
 * «Guardar borrador» no cuenta como entrega; «Enviar entrega» pide confirmación y usa una `Idempotency-Key`
 * que se reutiliza si el usuario reintenta tras un error (no se duplica la versión).
 */
export function SubmissionForm({
  data,
  decision,
  institution,
  onSubmitted,
  onCancel,
}: {
  data: StudentAssignment;
  decision: Allowed;
  institution: InstitutionSettings;
  onSubmitted: (receipt: Receipt) => void;
  onCancel?: () => void;
}) {
  const id = useId();
  const a = data.assignment;
  const draft = data.submission?.draft;
  const modes = a.submissionModes;
  const { saveDraft, submit } = useSubmissionMutations(a.id);
  const [text, setText] = useState(draft?.text ?? "");
  const [links, setLinks] = useState<{ url: string }[]>((draft?.links ?? []).map((url) => ({ url })));
  const [comment, setComment] = useState(draft?.comment ?? "");
  const [files, setFiles] = useState<FileInfo[]>(draft?.files ?? []);
  const [uploading, setUploading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const idempotencyKey = useRef<string | null>(null);
  const busy = uploading || saveDraft.isPending || submit.isPending;

  const content = () => ({
    text: modes.includes("text") ? text : "",
    links: modes.includes("links") ? links.map((l) => l.url) : [],
    comment,
    fileIds: modes.includes("files") ? files.map((f) => f.id) : [],
  });
  /** Valida la forma con el contrato; las reglas de la entrega (contenido mínimo, plazos) las aplica el servidor. */
  const validContent = () => {
    const parsed = SubmissionContentSchema.safeParse(content());
    if (!parsed.success) {
      setProblem("Revisa tu entrega: algún dato no es válido.");
      return null;
    }
    setProblem(null);
    return parsed.data;
  };

  const onSaveDraft = () => {
    if (busy) return;
    const body = validContent();
    if (body) saveDraft.mutate(body);
  };
  const openConfirm = () => {
    if (busy || !validContent()) return;
    submit.reset();
    // Una clave por intento de envío: se conserva si hay que reintentar tras un error de red.
    idempotencyKey.current ??= crypto.randomUUID();
    setConfirming(true);
  };
  const onConfirm = () => {
    const body = validContent();
    if (!body || submit.isPending || !idempotencyKey.current) return;
    submit.mutate(
      { content: body, idempotencyKey: idempotencyKey.current },
      {
        onSuccess: (receipt) => {
          idempotencyKey.current = null;
          setConfirming(false);
          onSubmitted(receipt);
        },
        // Si el servidor respondió (rechazo, plazo…), el envío no se registró: el siguiente intento usa otra clave.
        // Ante un error de red se conserva, porque el envío pudo haber llegado.
        onError: (error) => {
          if (!(error instanceof ApiRequestError && error.status === 0)) idempotencyKey.current = null;
        },
      },
    );
  };

  const title = decision.revision
    ? "Enviar corrección"
    : data.submission?.versions.length
      ? "Nueva versión"
      : "Entregar actividad";

  return (
    <Card className="grid min-w-0 gap-4">
      <div>
        <CardTitle>{title}</CardTitle>
        <CardDescription>
          El borrador no cuenta como entrega. Al enviar recibirás un comprobante con folio.
        </CardDescription>
      </div>
      {decision.late && (
        <Notice tone="warning">
          El plazo venció: se registrará como <b>entrega tardía</b>
          {a.latePolicy === "penalize" ? ` con ${a.latePenaltyPct} % de penalización al calificar` : ""}.
        </Notice>
      )}
      {decision.revision && data.submission?.revision && (
        <Notice tone="warning" title="Corrección solicitada">
          <p className="whitespace-pre-line">{data.submission.revision.instructions}</p>
        </Notice>
      )}

      {modes.includes("files") && (
        <FileUploader
          label="Archivos"
          value={files}
          onChange={setFiles}
          limits={institution}
          maxFiles={institution.maxFilesPerSubmission}
          disabled={submit.isPending}
          onBusyChange={setUploading}
        />
      )}
      {modes.includes("text") && (
        <FormField id={`${id}-text`} label="Respuesta escrita">
          {(a11y) => (
            <Textarea
              {...a11y}
              rows={7}
              maxLength={20_000}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Escribe tu respuesta…"
              disabled={submit.isPending}
            />
          )}
        </FormField>
      )}
      {modes.includes("links") && (
        <LinksEditor
          label="Enlaces a documentos o videos"
          value={links}
          onChange={setLinks}
          make={(url) => ({ url })}
          max={MAX_LINKS}
          disabled={submit.isPending}
        />
      )}
      <FormField id={`${id}-comment`} label="Comentario para el docente" hint="Opcional.">
        {(a11y) => (
          <Textarea
            {...a11y}
            rows={2}
            maxLength={2000}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            disabled={submit.isPending}
          />
        )}
      </FormField>

      <div aria-live="polite" className="grid gap-2 empty:hidden">
        {problem && <Notice tone="error">{problem}</Notice>}
        {saveDraft.isSuccess && !saveDraft.isPending && (
          <Notice tone="success">Borrador guardado. Aún no cuenta como entrega.</Notice>
        )}
        {saveDraft.isError && <Notice tone="error">{errorMessage(saveDraft.error)}</Notice>}
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
            Cancelar
          </Button>
        )}
        <Button type="button" variant="outline" onClick={onSaveDraft} disabled={busy}>
          {saveDraft.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
          Guardar borrador
        </Button>
        <Button type="button" onClick={openConfirm} disabled={busy}>
          <Send aria-hidden="true" />
          {uploading ? "Esperando archivos…" : decision.revision ? "Enviar corrección" : "Enviar entrega"}
        </Button>
      </div>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={decision.revision ? "¿Enviar corrección?" : "¿Enviar entrega?"}
        confirmLabel="Enviar"
        pending={submit.isPending}
        error={submit.error}
        onConfirm={onConfirm}
      >
        <p>
          Se enviará una nueva versión de <b>{a.title}</b>
          {decision.late ? " como entrega tardía" : ""}. Las versiones anteriores se conservan.
        </p>
        <p className="text-muted-foreground">
          {files.length} {files.length === 1 ? "archivo" : "archivos"}
          {links.length ? ` · ${links.length} ${links.length === 1 ? "enlace" : "enlaces"}` : ""}
          {text.trim() ? " · respuesta escrita" : ""}
        </p>
      </ConfirmDialog>
    </Card>
  );
}
