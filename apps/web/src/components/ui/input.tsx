import type * as React from "react";
import { cn } from "@/lib/utils";

export const fieldControlClass =
  "h-10 w-full min-w-0 rounded-md border border-input bg-card px-3 text-sm placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-destructive";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(fieldControlClass, className)} {...props} />;
}
