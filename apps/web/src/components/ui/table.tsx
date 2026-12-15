import type * as React from "react";
import { cn } from "@/lib/utils";

/** Tabla con desplazamiento horizontal propio: nunca ensancha la página en móvil. */
export function Table({
  className,
  label,
  wrapperClassName,
  ...props
}: React.ComponentProps<"table"> & { label: string; wrapperClassName?: string }) {
  return (
    <section
      aria-label={label}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: el contenedor desplazable debe recibir foco para moverse con el teclado.
      tabIndex={0}
      className={cn("relative max-w-full overflow-x-auto rounded-md border border-border", wrapperClassName)}
    >
      <table className={cn("w-full border-collapse text-sm", className)} {...props} />
    </section>
  );
}

export function Th({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={cn("whitespace-nowrap border-b border-border bg-muted px-3 py-2.5 text-left font-semibold", className)}
      {...props}
    />
  );
}

export function Td({ className, ...props }: React.ComponentProps<"td">) {
  return <td className={cn("border-b border-border px-3 py-2.5 align-top", className)} {...props} />;
}
