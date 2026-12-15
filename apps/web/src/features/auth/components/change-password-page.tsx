import { useNavigate } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { Card } from "@/components/ui/card";
import { useMe } from "../api/auth-api";
import { Brand } from "./brand";
import { ChangePasswordForm } from "./change-password-form";
import { SignOutButton } from "./sign-out-button";

/** Cambio obligatorio de la contraseña temporal (primer ingreso o tras un restablecimiento). Sin menú. */
export function ChangePasswordPage() {
  const navigate = useNavigate();
  const me = useMe();

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between gap-3 bg-sidebar px-4 py-3 text-white md:px-7">
        <Brand />
        <SignOutButton variant="outline" size="sm" className="border-white/20 bg-transparent text-white" />
      </header>
      <main id="contenido" className="mx-auto grid max-w-md gap-5 px-4 py-8">
        <div>
          <h1 className="text-2xl font-extrabold">Cambia tu contraseña</h1>
          <p className="text-muted-foreground">
            {me.data ? `Hola, ${me.data.fullName}. ` : ""}Tu contraseña es temporal: elige una nueva para continuar.
          </p>
        </div>
        <Card className="grid gap-4">
          <p className="flex gap-2 text-sm">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-pending-strong" aria-hidden="true" />
            No la compartas con nadie. Si la olvidas, la dirección de tu escuela puede restablecerla.
          </p>
          <ChangePasswordForm onDone={() => void navigate({ to: "/" })} />
        </Card>
      </main>
    </div>
  );
}
