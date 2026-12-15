import type * as React from "react";
import { cn } from "@/lib/utils";

export function Label({ className, ...props }: React.ComponentProps<"label">) {
  // biome-ignore lint/a11y/noLabelWithoutControl: el control se asocia con htmlFor desde quien lo usa.
  return <label className={cn("text-sm font-semibold", className)} {...props} />;
}
