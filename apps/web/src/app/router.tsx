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
import { meQueryOptions } from "@/features/auth/api/auth-api";
import { ChangePasswordPage } from "@/features/auth/components/change-password-page";
import { LoginPage } from "@/features/auth/components/login-page";
import { ProfilePage } from "@/features/auth/components/profile-page";
import { HomePage } from "@/features/home/components/home-page";
import { ImportPage } from "@/features/import/components/import-page";
import { SettingsPage } from "@/features/institution/components/settings-page";
import type { Terminology } from "@/features/institution/lib/terminology";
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
    page("/mis-materias", () => "Mis materias", StudentCoursesPage, ["student"]),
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
