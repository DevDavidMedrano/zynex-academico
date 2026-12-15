import type { Receipt } from "@zynex/contracts";
import { CheckCircle2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/notice";
import { DataList, DateTime } from "./shared";

/** Comprobante de entrega con folio (beta app.js:913-927). Se puede imprimir o guardar como PDF. */
export function ReceiptDialog({
  receipt,
  subject,
  onClose,
}: {
  receipt: Receipt | null;
  subject?: string;
  onClose: () => void;
}) {
  return (
    <Dialog open={receipt !== null} onClose={onClose} title="Entrega registrada">
      {receipt && (
        <div className="grid gap-4">
          <div className="grid gap-3" data-print-area>
            <h2 className="hidden text-lg font-bold print:block">ZYNEX Académico · Comprobante de entrega</h2>
            <div className="grid justify-items-center gap-1 text-center">
              <CheckCircle2 className="size-10 text-success print:hidden" aria-hidden="true" />
              <p className="text-sm text-muted-foreground">Guarda tu folio como comprobante.</p>
              <p className="rounded-md bg-primary-soft px-4 py-2 font-mono text-xl font-extrabold tracking-wide">
                <span className="sr-only">Folio: </span>
                {receipt.receiptNumber}
              </p>
            </div>
            {receipt.late && (
              <Notice tone="warning">Se registró como entrega tardía, según la política de la actividad.</Notice>
            )}
            <DataList
              items={[
                ["Alumno", receipt.studentName],
                ["Actividad", subject ? `${receipt.assignmentTitle} · ${subject}` : receipt.assignmentTitle],
                ["Fecha y hora", <DateTime key="d" iso={receipt.submittedAt} />],
                ["Versión", `${receipt.versionNumber}${receipt.late ? " (tardía)" : ""}`],
                ["Archivos", receipt.files.length ? receipt.files.map((f) => f.name).join(", ") : "—"],
                [
                  "Enlaces",
                  receipt.links.length ? (
                    <span key="l" className="break-all">
                      {receipt.links.join(", ")}
                    </span>
                  ) : (
                    "—"
                  ),
                ],
                ["Respuesta escrita", receipt.hasText ? "Sí" : "No"],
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
