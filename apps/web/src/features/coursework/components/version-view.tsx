import type { Version } from "@zynex/contracts";
import { AlarmClock, Hash } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DateTime, DownloadList, LinkList } from "./shared";

/** Contenido de una versión enviada: folio, fecha, tardía, texto, enlaces, comentario y archivos. */
export function VersionView({
  version,
  submissionId,
  commentLabel = "Comentario del alumno",
}: {
  version: Version;
  submissionId: string;
  commentLabel?: string;
}) {
  const v = version;
  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="flex items-center gap-1 font-semibold">
          <Hash className="size-4 text-muted-foreground" aria-hidden="true" />
          Folio <span className="font-mono">{v.receiptNumber}</span>
        </span>
        <span className="text-muted-foreground">
          Enviada el <DateTime iso={v.submittedAt} />
        </span>
        {v.late && (
          <Badge tone="pending">
            <AlarmClock className="size-3" aria-hidden="true" /> Entrega tardía
          </Badge>
        )}
      </div>
      {v.text && (
        <div className="grid gap-1">
          <h3 className="text-sm font-bold">Respuesta escrita</h3>
          <p className="whitespace-pre-line break-words rounded-md border border-border bg-background p-3 text-sm">
            {v.text}
          </p>
        </div>
      )}
      {v.files.length > 0 && (
        <div className="grid gap-1">
          <h3 className="text-sm font-bold">Archivos ({v.files.length})</h3>
          <DownloadList
            files={v.files}
            pathFor={(fileId) => `/api/v1/submissions/${submissionId}/files/${fileId}/url`}
          />
        </div>
      )}
      {v.links.length > 0 && (
        <div className="grid gap-1">
          <h3 className="text-sm font-bold">Enlaces</h3>
          <LinkList links={v.links.map((url) => ({ url }))} />
        </div>
      )}
      {v.comment && (
        <div className="grid gap-1">
          <h3 className="text-sm font-bold">{commentLabel}</h3>
          <p className="whitespace-pre-line break-words text-sm">{v.comment}</p>
        </div>
      )}
    </div>
  );
}
