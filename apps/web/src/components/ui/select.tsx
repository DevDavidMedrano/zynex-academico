import type * as React from "react";
import { cn } from "@/lib/utils";
import { fieldControlClass } from "./input";

/** `<select>` nativo con el estilo de la marca (accesible y sin dependencias). */
export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return <select className={cn(fieldControlClass, "pr-8", className)} {...props} />;
}
