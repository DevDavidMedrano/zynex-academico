import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  type ErrorComponentProps,
  Link,
  Outlet,
  redirect,
} from "@tanstack/react-router";
import type { Me, Role } from "@zynex/contracts";
import type { ReactNode } from "react";
import { z } from "zod";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";
import { CourseDetailPage } from "@/features/academic/components/course-detail-page";
import { CoursesPage } from "@/features/academic/components/courses-page";
import { GroupsSubjectsPage } from "@/features/academic/components/groups-subjects-page";
import { StudentCoursesPage } from "@/features/academic/components/student-courses-page";
import { TeacherCoursePage } from "@/features/academic/components/teacher-course-page";
import { TeacherCoursesPage } from "@/features/academic/components/teacher-courses-page";
import { UsersPage } from "@/features/admin-users/components/users-page";
import { MyAttendancePage } from "@/features/attendance/components/my-attendance-page";
import { TeacherAttendancePage } from "@/features/attendance/components/teacher-attendance-page";
import { meQueryOptions } from "@/features/auth/api/auth-api";
import { ChangePasswordPage } from "@/features/auth/components/change-password-page";
import { LoginPage } from "@/features/auth/components/login-page";
import { ProfilePage } from "@/features/auth/components/profile-page";
import { CalendarPage } from "@/features/calendar/components/calendar-page";
import { EditAssignmentPage, NewAssignmentPage } from "@/features/coursework/components/assignment-form-page";
import { StudentAssignmentPage } from "@/features/coursework/components/student-assignment-page";
import { StudentAssignmentsPage } from "@/features/coursework/components/student-assignments-page";
import { SubmissionReviewPage } from "@/features/coursework/components/submission-review-page";
import { TeacherAssignmentPage } from "@/features/coursework/components/teacher-assignment-page";
import { TeacherAssignmentsPage } from "@/features/coursework/components/teacher-assignments-page";
import { AttemptReviewPage } from "@/features/exams/components/attempt-review-page";
import { EditExamPage, NewExamPage } from "@/features/exams/components/exam-form-page";
import { ExamResultsPage } from "@/features/exams/components/exam-results-page";
import { StudentExamPage } from "@/features/exams/components/student-exam-page";
import { StudentExamsPage } from "@/features/exams/components/student-exams-page";
import { TeacherExamsPage } from "@/features/exams/components/teacher-exams-page";
import { GradebookPage } from "@/features/grading/components/gradebook-page";
import { GradingInboxPage } from "@/features/grading/components/grading-inbox-page";
import { MyGradesPage } from "@/features/grading/components/my-grades-page";
import { HomePage } from "@/features/home/components/home-page";
import { ImportPage } from "@/features/import/components/import-page";
import { SettingsPage } from "@/features/institution/components/settings-page";
import type { Terminology } from "@/features/institution/lib/terminology";
import { CommunicationPage } from "@/features/messaging/components/communication-page";
import { ThreadPage } from "@/features/messaging/components/thread-page";
import { ReportsPage } from "@/features/reports/components/reports-page";
import { SystemStatusPage } from "@/features/system/components/system-status-page";
import { isApiError } from "@/lib/api-client";

export interface RouterContext {
  queryClient: QueryClient;
}

/** Sesión actual o `null` si no hay (401). Otros errores se propagan a la pantalla de error. */
async function loadMe(queryClient: QueryClient): Promise<Me | null> {
  try {
    return await queryClient.ensureQueryData(meQueryOptions);
  } catch (error) {
    if (isApiError(error, 401)) return null;
    throw error;
  }
}

function NotFound() {
  return (
    <div className="grid place-items-center gap-4 py-20 text-center">
      <h1 className="text-2xl font-extrabold">Página no encontrada</h1>
      <p className="text-muted-foreground">La dirección no existe o todavía no está disponible.</p>
      <Button asChild>
        <Link to="/">Ir al inicio</Link>
      </Button>
    </div>
  );
}

function RouteError({ error, reset }: ErrorComponentProps) {
  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <ErrorState error={error} onRetry={reset} />
    </div>
  );
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: Outlet,
  notFoundComponent: NotFound,
  errorComponent: RouteError,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  staticData: { title: () => "Iniciar sesión" },
  beforeLoad: async ({ context }) => {
    if (await loadMe(context.queryClient)) throw redirect({ to: "/" });
  },
  component: LoginPage,
});

const changePasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/cambiar-contrasena",
  beforeLoad: async ({ context }) => {
    const me = await loadMe(context.queryClient);
    if (!me) throw redirect({ to: "/login" });
    if (!me.mustChangePassword) throw redirect({ to: "/perfil" });
  },
  component: ChangePasswordPage,
});

/** Layout protegido: exige sesión y contraseña definitiva. Los permisos reales los verifica el servidor. */
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "_app",
  beforeLoad: async ({ context }) => {
    const me = await loadMe(context.queryClient);
    if (!me) throw redirect({ to: "/login" });
    if (me.mustChangePassword) throw redirect({ to: "/cambiar-contrasena" });
    return { me };
  },
  component: AppShell,
});

/** Oculta pantallas de otro rol (comodidad de navegación; no sustituye la autorización del servidor). */
const requireRole =
  (...roles: Role[]) =>
  ({ context }: { context: { me: Me } }) => {
    if (!roles.includes(context.me.role)) throw redirect({ to: "/" });
  };

type Title = (t: Terminology) => string;
const page = <TPath extends string>(path: TPath, title: Title, component: () => ReactNode, roles?: Role[]) =>
  createRoute({
    getParentRoute: () => appRoute,
    path,
    staticData: { title },
    beforeLoad: roles ? requireRole(...roles) : undefined,
    component,
  });

const ADMIN: Role[] = ["institution_admin"];
const TEACHER: Role[] = ["teacher"];
const STUDENT: Role[] = ["student"];

/** Filtros de la lista de actividades del docente en la URL (se pueden compartir y sobreviven a recargar). */
const AssignmentsSearchSchema = z.object({
  courseId: z.string().optional().catch(undefined),
  publication: z.enum(["draft", "scheduled", "published"]).optional().catch(undefined),
});

const assignmentsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/actividades",
  staticData: { title: () => "Actividades" },
  beforeLoad: requireRole(...TEACHER),
  validateSearch: AssignmentsSearchSchema,
  component: TeacherAssignmentsPage,
});

const newAssignmentRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/actividades/nueva",
  staticData: { title: () => "Nueva actividad" },
  beforeLoad: requireRole(...TEACHER),
  validateSearch: z.object({ courseId: z.string().optional().catch(undefined) }),
  component: NewAssignmentPage,
});

/** Filtros de la bandeja «Evaluaciones» en la URL. */
const inboxRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/evaluaciones",
  staticData: { title: () => "Evaluaciones" },
  beforeLoad: requireRole(...TEACHER),
  validateSearch: z.object({
    courseId: z.string().optional().catch(undefined),
    assignmentId: z.string().optional().catch(undefined),
    termId: z.string().optional().catch(undefined),
    status: z.enum(["to_grade", "draft", "revision", "graded", "all"]).optional().catch(undefined),
    q: z.string().max(60).optional().catch(undefined),
    order: z.enum(["oldest", "newest"]).optional().catch(undefined),
  }),
  component: GradingInboxPage,
});

/** Clase y periodo del concentrado («all» = todo el ciclo; sin valor = periodo actual). */
const gradebookRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/calificaciones",
  staticData: { title: () => "Calificaciones" },
  beforeLoad: requireRole(...TEACHER),
  validateSearch: z.object({
    courseId: z.string().optional().catch(undefined),
    termId: z.string().optional().catch(undefined),
  }),
  component: GradebookPage,
});

const myGradesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/mis-calificaciones",
  staticData: { title: () => "Calificaciones" },
  beforeLoad: requireRole(...STUDENT),
  validateSearch: z.object({ termId: z.string().optional().catch(undefined) }),
  component: MyGradesPage,
});

/** Exámenes del docente filtrados por clase (en la URL). */
const examsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/examenes",
  staticData: { title: () => "Exámenes" },
  beforeLoad: requireRole(...TEACHER),
  validateSearch: z.object({ courseId: z.string().optional().catch(undefined) }),
  component: TeacherExamsPage,
});

const newExamRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/examenes/nuevo",
  staticData: { title: () => "Nuevo examen" },
  beforeLoad: requireRole(...TEACHER),
  validateSearch: z.object({ courseId: z.string().optional().catch(undefined) }),
  component: NewExamPage,
});

/** Clase, día del pase de lista y periodo del resumen («all» = todo el ciclo). */
const attendanceRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/asistencia",
  staticData: { title: () => "Asistencia" },
  beforeLoad: requireRole(...TEACHER),
  validateSearch: z.object({
    courseId: z.string().optional().catch(undefined),
    date: z.iso.date().optional().catch(undefined),
    termId: z.string().optional().catch(undefined),
  }),
  component: TeacherAttendancePage,
});

const myAttendanceRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/mi-asistencia",
  staticData: { title: () => "Asistencia" },
  beforeLoad: requireRole(...STUDENT),
  validateSearch: z.object({ termId: z.string().optional().catch(undefined) }),
  component: MyAttendancePage,
});

/** Docente y alumno: pestañas Avisos | Mensajes. Administrador: solo avisos institucionales. */
const communicationRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/avisos",
  staticData: { title: () => "Avisos y mensajes" },
  beforeLoad: requireRole("teacher", "student", "institution_admin"),
  validateSearch: z.object({ tab: z.enum(["avisos", "mensajes"]).optional().catch(undefined) }),
  component: CommunicationPage,
});

/** Filtros del reporte de seguimiento («all» = todo el ciclo; sin periodo = el actual). */
const reportsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/reportes",
  staticData: { title: () => "Reportes" },
  beforeLoad: requireRole(...TEACHER),
  validateSearch: z.object({
    courseId: z.string().optional().catch(undefined),
    termId: z.string().optional().catch(undefined),
    onlyAtRisk: z.boolean().optional().catch(undefined),
  }),
  component: ReportsPage,
});

const routeTree = rootRoute.addChildren([
  loginRoute,
  changePasswordRoute,
  appRoute.addChildren([
    page("/", () => "Inicio", HomePage),
    page("/perfil", () => "Mi perfil", ProfilePage),
    page("/usuarios", () => "Usuarios", UsersPage, ADMIN),
    page("/grupos-materias", (t) => `${t.groups} y materias`, GroupsSubjectsPage, ADMIN),
    page("/clases", () => "Clases", CoursesPage, ADMIN),
    page("/clases/$courseId", () => "Clase", CourseDetailPage, ADMIN),
    page("/importar", () => "Importar", ImportPage, ADMIN),
    page("/configuracion", () => "Configuración", SettingsPage, ADMIN),
    page("/sistema", () => "Estado del sistema", SystemStatusPage, ADMIN),
    page("/mis-grupos", (t) => `Mis ${t.groups.toLowerCase()}`, TeacherCoursesPage, ["teacher"]),
    page("/mis-grupos/$courseId", (t) => `Mis ${t.groups.toLowerCase()}`, TeacherCoursePage, ["teacher"]),
    page("/mis-materias", () => "Mis materias", StudentCoursesPage, STUDENT),
    assignmentsRoute,
    newAssignmentRoute,
    page("/actividades/$assignmentId", () => "Actividad", TeacherAssignmentPage, TEACHER),
    page("/actividades/$assignmentId/editar", () => "Editar actividad", EditAssignmentPage, TEACHER),
    page("/entregas/$submissionId", () => "Revisar entrega", SubmissionReviewPage, TEACHER),
    inboxRoute,
    gradebookRoute,
    myGradesRoute,
    page("/mis-actividades", () => "Actividades", StudentAssignmentsPage, STUDENT),
    page("/mis-actividades/$assignmentId", () => "Actividad", StudentAssignmentPage, STUDENT),
    examsRoute,
    newExamRoute,
    page("/examenes/$examId/editar", () => "Editar examen", EditExamPage, TEACHER),
    page("/examenes/$examId/resultados", () => "Resultados del examen", ExamResultsPage, TEACHER),
    page("/examenes/intentos/$attemptId", () => "Revisar examen", AttemptReviewPage, TEACHER),
    page("/mis-examenes", () => "Exámenes", StudentExamsPage, STUDENT),
    page("/mis-examenes/$examId", () => "Examen", StudentExamPage, STUDENT),
    attendanceRoute,
    myAttendanceRoute,
    communicationRoute,
    reportsRoute,
    page("/calendario", () => "Calendario", CalendarPage, ["teacher", "student"]),
    page("/mensajes/$courseId/$studentId", () => "Mensajes", ThreadPage, ["teacher", "student"]),
  ]),
]);

export const router = createRouter({
  routeTree,
  context: { queryClient: undefined as unknown as QueryClient },
  defaultPreload: "intent",
  defaultPendingMinMs: 0,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
  interface StaticDataRouteOption {
    /** Título de la pantalla (cabecera y pestaña); depende de la terminología de la institución. */
    title?: (t: Terminology) => string;
  }
}
