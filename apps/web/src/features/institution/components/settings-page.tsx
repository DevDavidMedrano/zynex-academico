import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { useInstitution, useTerms } from "../api/institution-api";
import { useTerminology } from "../lib/use-terminology";
import { SettingsForm } from "./settings-form";
import { TermsManager } from "./terms-manager";

export function SettingsPage() {
  const t = useTerminology();
  const institution = useInstitution();
  const terms = useTerms();

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader
        title="Configuración"
        description="Datos de la escuela, escala de calificación, archivos y periodos."
      />
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr] xl:items-start">
        <Card>
          <CardTitle className="mb-4">Configuración de la escuela</CardTitle>
          {institution.isPending || terms.isPending ? (
            <LoadingState />
          ) : institution.isError ? (
            <ErrorState error={institution.error} onRetry={() => void institution.refetch()} />
          ) : (
            <SettingsForm settings={institution.data} terms={terms.data ?? []} />
          )}
        </Card>
        <Card>
          <CardTitle>{t.terms}</CardTitle>
          <CardDescription className="mb-4">Alta, edición y borrado de {t.terms.toLowerCase()}.</CardDescription>
          <TermsManager currentTermId={institution.data?.currentTermId ?? null} />
        </Card>
      </div>
    </div>
  );
}
