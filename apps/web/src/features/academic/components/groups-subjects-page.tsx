import { PageHeader } from "@/components/ui/page-header";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { CatalogCard } from "./catalog-card";

export function GroupsSubjectsPage() {
  const t = useTerminology();
  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader
        title={`${t.groups} y materias`}
        description={`Catálogos de la escuela. Una clase une una materia, ${t.groupLower === "sección" ? "una" : "un"} ${t.groupLower} y un docente.`}
      />
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <CatalogCard kind="groups" title={t.groups} noun={t.groupLower} feminine={t.groupLower === "sección"} />
        <CatalogCard kind="subjects" title="Materias" noun="materia" feminine />
      </div>
    </div>
  );
}
