import { createRootRoute, createRoute, createRouter, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { SystemStatusPage } from "@/features/system/components/system-status-page";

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

const rootRoute = createRootRoute({ component: AppShell, notFoundComponent: NotFound });

const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: "/", component: SystemStatusPage });

const routeTree = rootRoute.addChildren([indexRoute]);

export const router = createRouter({ routeTree, defaultPreload: "intent" });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
