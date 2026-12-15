import { Link, type LinkProps } from "@tanstack/react-router";
import {
  ArrowRight,
  BookOpen,
  CalendarRange,
  ClipboardCheck,
  FileUp,
  GraduationCap,
  Presentation,
  School,
  Settings,
  Star,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { useCourses } from "@/features/academic/api/academic-api";
import { useMe } from "@/features/auth/api/auth-api";
import {
  StudentUpcomingDeadlines,
  TeacherUpcomingDeadlines,
} from "@/features/coursework/components/upcoming-deadlines";
import { useInstitution, useTerms } from "@/features/institution/api/institution-api";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { ROLE_LABELS } from "@/lib/labels";

interface QuickLink {
  to: LinkProps["to"];
  label: string;
  description: string;
  icon: ReactNode;
}

function QuickLinks({ links }: { links: QuickLink[] }) {
  return (
    <section aria-labelledby="accesos" className="grid gap-3">
      <h2 id="accesos" className="text-lg font-bold">
        Accesos rápidos
      </h2>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {links.map((l) => (
          <li key={l.label}>
            <Link to={l.to} className="group block h-full rounded-lg">
              <Card className="flex h-full items-center gap-3 transition-colors group-hover:border-foreground">
                <span
                  className="grid size-10 shrink-0 place-items-center rounded-md bg-primary-soft"
                  aria-hidden="true"
                >
                  {l.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{l.label}</span>
                  <span className="block text-sm text-muted-foreground">{l.description}</span>
                </span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CoursesCount({ singular, plural }: { singular: string; plural: string }) {
  const courses = useCourses();
  if (courses.isPending) return <>Cargando…</>;
  if (courses.isError) return <>No disponible</>;
  const n = courses.data.length;
  return <>{`${n} ${n === 1 ? singular : plural}`}</>;
}

export function HomePage() {
  const me = useMe().data;
  const institution = useInstitution();
  const terms = useTerms();
  const t = useTerminology();
  const currentTerm = terms.data?.find((term) => term.id === institution.data?.currentTermId);
  if (!me) return null;

  const firstName = me.fullName.split(" ")[0];
  const links: QuickLink[] =
    me.role === "institution_admin"
      ? [
          {
            to: "/usuarios",
            label: "Usuarios",
            description: "Altas, roles y contraseñas",
            icon: <Users className="size-5" />,
          },
          {
            to: "/clases",
            label: "Clases",
            description: "Materias, docentes e inscripciones",
            icon: <Presentation className="size-5" />,
          },
          {
            to: "/importar",
            label: "Importar",
            description: "Carga masiva desde CSV",
            icon: <FileUp className="size-5" />,
          },
          {
            to: "/configuracion",
            label: "Configuración",
            description: `Escala, ${t.terms.toLowerCase()} y archivos`,
            icon: <Settings className="size-5" />,
          },
        ]
      : me.role === "teacher"
        ? [
            {
              to: "/mis-grupos",
              label: `Mis ${t.groups.toLowerCase()}`,
              description: "Tus clases y listas de alumnos",
              icon: <Users className="size-5" />,
            },
            {
              to: "/actividades",
              label: "Actividades",
              description: "Crear actividades y revisar entregas",
              icon: <BookOpen className="size-5" />,
            },
            {
              to: "/examenes",
              label: "Exámenes",
              description: "Exámenes en línea y sus resultados",
              icon: <GraduationCap className="size-5" />,
            },
            {
              to: "/evaluaciones",
              label: "Evaluaciones",
              description: "Calificar entregas y publicar notas",
              icon: <ClipboardCheck className="size-5" />,
            },
            {
              to: "/calificaciones",
              label: "Calificaciones",
              description: "Concentrado y ponderación",
              icon: <Star className="size-5" />,
            },
          ]
        : me.role === "student"
          ? [
              {
                to: "/mis-materias",
                label: "Mis materias",
                description: "Tus materias y docentes",
                icon: <BookOpen className="size-5" />,
              },
              {
                to: "/mis-actividades",
                label: "Actividades",
                description: "Tus tareas y entregas",
                icon: <ClipboardCheck className="size-5" />,
              },
              {
                to: "/mis-examenes",
                label: "Exámenes",
                description: "Tus exámenes en línea",
                icon: <GraduationCap className="size-5" />,
              },
              {
                to: "/mis-calificaciones",
                label: "Calificaciones",
                description: "Tus notas publicadas por materia",
                icon: <Star className="size-5" />,
              },
            ]
          : [];

  return (
    <div className="grid grid-cols-1 gap-6">
      <header>
        <p className="text-sm font-semibold text-muted-foreground">{ROLE_LABELS[me.role]}</p>
        <h1 className="text-2xl font-extrabold">Hola, {firstName}</h1>
      </header>

      <Card className="grid gap-4 bg-sidebar text-white sm:grid-cols-3">
        <div className="flex items-center gap-3">
          <School className="size-5 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs text-sidebar-foreground">Escuela</p>
            <p className="font-bold">
              {institution.data?.name ?? (institution.isError ? "No disponible" : "Cargando…")}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <CalendarRange className="size-5 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs text-sidebar-foreground">Ciclo · {t.termLower} actual</p>
            <p className="font-bold">
              {institution.data?.cycleName ?? "—"} · {currentTerm?.name ?? `Sin ${t.termLower} actual`}
            </p>
          </div>
        </div>
        {(me.role === "teacher" || me.role === "student") && (
          <div className="flex items-center gap-3">
            <BookOpen className="size-5 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs text-sidebar-foreground">
                {me.role === "teacher" ? "Clases asignadas" : "Materias inscritas"}
              </p>
              <p className="font-bold">
                <CoursesCount
                  singular={me.role === "teacher" ? "clase" : "materia"}
                  plural={me.role === "teacher" ? "clases" : "materias"}
                />
              </p>
            </div>
          </div>
        )}
      </Card>

      {me.role === "teacher" && <TeacherUpcomingDeadlines />}
      {me.role === "student" && <StudentUpcomingDeadlines />}
      {links.length > 0 && <QuickLinks links={links} />}
      {me.role !== "institution_admin" && (
        <p className="text-sm text-muted-foreground">La asistencia estará disponible en una próxima versión.</p>
      )}
    </div>
  );
}
