import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { useInstitution } from "@/features/institution/api/institution-api";
import { ROLE_LABELS } from "@/lib/labels";
import { useMe } from "../api/auth-api";
import { ChangePasswordForm } from "./change-password-form";

export function ProfilePage() {
  const me = useMe().data;
  const institution = useInstitution().data;
  if (!me) return null;

  const rows: [string, string][] = [
    ["Nombre", me.fullName],
    ["Matrícula o número de empleado", me.username],
    ["Rol", ROLE_LABELS[me.role]],
    ["Escuela", institution?.name ?? "—"],
  ];

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader title="Mi perfil" />
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Card>
          <CardTitle className="mb-3">Mis datos</CardTitle>
          <dl className="grid gap-3">
            {rows.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="font-semibold break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-xs text-muted-foreground">
            Para corregir tus datos, acude a la dirección de tu escuela.
          </p>
        </Card>
        <Card>
          <CardTitle>Cambiar contraseña</CardTitle>
          <CardDescription className="mb-4">Al cambiarla se cierran tus sesiones en otros equipos.</CardDescription>
          <ChangePasswordForm />
        </Card>
      </div>
    </div>
  );
}
