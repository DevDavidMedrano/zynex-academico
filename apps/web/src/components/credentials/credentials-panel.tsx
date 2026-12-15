import type { Credential } from "@zynex/contracts";
import { AlertTriangle, Check, Copy, Printer } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Table, Td, Th } from "@/components/ui/table";

function credentialsText(items: readonly Credential[]) {
  return [
    "Nombre\tMatrícula\tContraseña temporal",
    ...items.map((c) => `${c.fullName}\t${c.username}\t${c.temporaryPassword}`),
  ].join("\n");
}

/**
 * Contraseñas temporales recién creadas. El servidor no las vuelve a entregar:
 * se avisa al administrador y se ofrecen Imprimir y Copiar. Solo esta área sale en la impresión.
 */
export function CredentialsPanel({ items }: { items: readonly Credential[] }) {
  const [copied, setCopied] = useState<"ok" | "error" | null>(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(credentialsText(items));
      setCopied("ok");
    } catch {
      setCopied("error");
    }
  };

  return (
    <div className="grid gap-3" data-print-area>
      <p className="flex gap-2 rounded-md border border-pending/40 bg-pending-soft px-3.5 py-3 text-sm print:hidden">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-pending-strong" aria-hidden="true" />
        <span>
          <strong>Estas contraseñas no se volverán a mostrar.</strong> Imprímelas o cópialas ahora y entrégalas a cada
          persona. Al entrar por primera vez se les pedirá cambiarla.
        </span>
      </p>
      <h3 className="hidden text-lg font-bold print:block">ZYNEX Académico · Datos de acceso</h3>
      <ul className="grid gap-2 sm:hidden print:hidden">
        {items.map((c) => (
          <li key={c.username} className="rounded-md border border-border px-3 py-2.5">
            <p className="font-semibold">{c.fullName}</p>
            <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
              <dt className="text-muted-foreground">Matrícula</dt>
              <dd className="font-mono break-all">{c.username}</dd>
              <dt className="text-muted-foreground">Contraseña</dt>
              <dd className="font-mono text-base font-bold tracking-wide break-all">{c.temporaryPassword}</dd>
            </dl>
          </li>
        ))}
      </ul>
      <Table label="Credenciales de acceso" wrapperClassName="hidden sm:block print:block">
        <thead>
          <tr>
            <Th>Nombre</Th>
            <Th>Matrícula</Th>
            <Th>Contraseña temporal</Th>
          </tr>
        </thead>
        <tbody>
          {items.map((c) => (
            <tr key={c.username}>
              <Td>{c.fullName}</Td>
              <Td className="font-mono">{c.username}</Td>
              <Td className="font-mono text-base font-bold tracking-wide">{c.temporaryPassword}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
      <div className="flex flex-wrap gap-2 print:hidden">
        <Button type="button" variant="dark" onClick={() => window.print()}>
          <Printer aria-hidden="true" /> Imprimir
        </Button>
        <Button type="button" variant="outline" onClick={() => void copy()}>
          {copied === "ok" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copied === "ok" ? "Copiado" : "Copiar"}
        </Button>
        <span role="status" className="self-center text-sm text-muted-foreground">
          {copied === "ok"
            ? "Se copiaron al portapapeles."
            : copied === "error"
              ? "No se pudo copiar; usa Imprimir."
              : ""}
        </span>
      </div>
    </div>
  );
}

/** Diálogo que no se cierra con Escape: hay que confirmar que ya se guardaron las contraseñas. */
export function CredentialsDialog({
  items,
  title = "Contraseña temporal",
  onClose,
}: {
  items: readonly Credential[] | null;
  title?: string;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={items !== null}
      onClose={onClose}
      dismissible={false}
      title={title}
      className="max-w-2xl"
      footer={<Button onClick={onClose}>Ya las guardé, cerrar</Button>}
    >
      {items && <CredentialsPanel items={items} />}
    </Dialog>
  );
}
