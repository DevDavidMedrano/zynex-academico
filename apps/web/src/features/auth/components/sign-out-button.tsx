import { useNavigate } from "@tanstack/react-router";
import { Loader2, LogOut } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { useSignOut } from "../api/auth-api";

export function SignOutButton(props: Omit<ComponentProps<typeof Button>, "onClick" | "children">) {
  const navigate = useNavigate();
  const signOut = useSignOut();
  return (
    <Button
      {...props}
      disabled={signOut.isPending}
      onClick={() => signOut.mutate(undefined, { onSettled: () => void navigate({ to: "/login" }) })}
    >
      {signOut.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <LogOut aria-hidden="true" />}
      Cerrar sesión
    </Button>
  );
}
