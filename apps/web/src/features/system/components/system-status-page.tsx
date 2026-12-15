import { CheckCircle2, Database, HardDrive, RefreshCw, Server, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { useHealth, useReadiness } from "../api/use-system-status";

const PHASES = [
  ["0", "Base técnica", "Estructura, base de datos, almacenamiento y marca"],
  ["1", "Acceso y escuela", "Matrícula y contraseña, roles, configuración y panel de administración"],
  ["2", "Actividades y entregas", "Rúbricas, entregas con folio, versiones y correcciones"],
  ["3", "Calificación", "Revisión, borradores, ponderaciones y concentrado"],
  ["4", "Exámenes", "Creador, reloj en el servidor y calificación automática"],
  ["5", "Seguimiento", "Asistencia, calendario, avisos, reportes y guía"],
] as const;

function StatusRow({
  icon,
  name,
  ok,
  detail,
}: {
  icon: ReactNode;
  name: string;
  ok: boolean | undefined;
  detail: string;
}) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-md border border-border bg-card px-4 py-3">
      <span className="flex items-center gap-3">
        <span className="grid size-9 place-items-center rounded-md bg-primary-soft" aria-hidden="true">
          {icon}
        </span>
        <span>
          <span className="block font-semibold">{name}</span>
          <span className="block text-xs text-muted-foreground">{detail}</span>
        </span>
      </span>
      {ok === undefined ? (
        <Badge>Comprobando…</Badge>
      ) : ok ? (
        <Badge tone="success">
          <CheckCircle2 className="size-3.5" aria-hidden="true" /> En línea
        </Badge>
      ) : (
        <Badge tone="danger">
          <XCircle className="size-3.5" aria-hidden="true" /> Sin respuesta
        </Badge>
      )}
    </li>
  );
}

export function SystemStatusPage() {
  const health = useHealth();
  const readiness = useReadiness();
  const checks = readiness.data?.checks;
  const apiDown = health.isError;

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">Estado del sistema</h1>
          <p className="text-muted-foreground">Fase 0 · base técnica de ZYNEX Académico v1.0</p>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            void health.refetch();
            void readiness.refetch();
          }}
          disabled={readiness.isFetching}
        >
          <RefreshCw className={readiness.isFetching ? "animate-spin" : undefined} aria-hidden="true" />
          Volver a comprobar
        </Button>
      </header>

      {apiDown && (
        <div role="alert" className="rounded-md border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm">
          <strong>No se pudo contactar la API.</strong> Revisa que esté corriendo con <code>pnpm dev</code> y que Docker
          esté encendido (<code>pnpm infra:up</code>).
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardTitle>Servicios</CardTitle>
          <CardDescription className="mb-4">Se actualiza cada 15 segundos.</CardDescription>
          <ul className="space-y-3" aria-live="polite">
            <StatusRow
              icon={<Server className="size-5" />}
              name="API"
              ok={health.isPending ? undefined : !apiDown}
              detail={health.data ? `Versión ${health.data.version}` : "Hono + Node.js"}
            />
            <StatusRow
              icon={<Database className="size-5" />}
              name="Base de datos"
              ok={apiDown ? false : checks?.database?.ok}
              detail={checks?.database ? `PostgreSQL · ${checks.database.latencyMs} ms` : "PostgreSQL"}
            />
            <StatusRow
              icon={<HardDrive className="size-5" />}
              name="Almacenamiento de archivos"
              ok={apiDown ? false : checks?.storage?.ok}
              detail={checks?.storage ? `Compatible con S3 · ${checks.storage.latencyMs} ms` : "Compatible con S3"}
            />
          </ul>
        </Card>

        <Card>
          <CardTitle>Plan de trabajo</CardTitle>
          <CardDescription className="mb-4">La beta define cada pantalla y regla.</CardDescription>
          <ol className="space-y-3">
            {PHASES.map(([n, name, detail]) => (
              <li key={n} className="flex gap-3">
                <span
                  className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-extrabold ${n === "0" ? "bg-primary text-primary-foreground" : "bg-foreground text-primary"}`}
                >
                  {n}
                </span>
                <span>
                  <span className="block font-semibold">
                    {name} {n === "0" && <Badge tone="success">Actual</Badge>}
                  </span>
                  <span className="block text-sm text-muted-foreground">{detail}</span>
                </span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}
