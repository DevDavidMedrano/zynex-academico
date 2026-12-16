import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { useMe } from "@/features/auth/api/auth-api";
import { useThreads } from "../api/messaging-api";
import { AnnouncementsPanel } from "./announcements-panel";
import { ThreadsPanel } from "./threads-panel";

const routeApi = getRouteApi("/_app/avisos");
type Tab = "avisos" | "mensajes";

function MessagesTabLabel() {
  const threads = useThreads();
  const unread = threads.data?.reduce((sum, t) => sum + t.unread, 0) ?? 0;
  return (
    <>
      Mensajes
      {unread > 0 && (
        <span className="ml-1.5 rounded-full bg-pending-soft px-1.5 py-0.5 text-xs text-pending-strong">
          {unread}
          <span className="sr-only"> sin leer</span>
        </span>
      )}
    </>
  );
}

/** «Avisos y mensajes» de docente y alumno; el administrador solo ve y publica avisos institucionales. */
export function CommunicationPage() {
  const me = useMe().data;
  const search = routeApi.useSearch();
  const navigate = useNavigate({ from: "/avisos" });
  if (!me) return null;

  if (me.role === "institution_admin") {
    return (
      <div className="grid grid-cols-1 gap-6">
        <PageHeader title="Avisos" description="Avisos institucionales para toda la escuela." />
        <AnnouncementsPanel role={me.role} />
      </div>
    );
  }

  const tab: Tab = search.tab ?? "avisos";
  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader
        title="Avisos y mensajes"
        description={
          me.role === "teacher"
            ? "Comunicación con tus clases y alumnos."
            : "Avisos de la escuela y mensajes con tus docentes."
        }
      />
      <Tabs<Tab>
        label="Avisos y mensajes"
        value={tab}
        onChange={(value) => void navigate({ search: { tab: value }, replace: true })}
        items={[
          { value: "avisos", label: "Avisos" },
          { value: "mensajes", label: <MessagesTabLabel /> },
        ]}
      >
        {tab === "avisos" ? <AnnouncementsPanel role={me.role} /> : <ThreadsPanel role={me.role} />}
      </Tabs>
    </div>
  );
}
