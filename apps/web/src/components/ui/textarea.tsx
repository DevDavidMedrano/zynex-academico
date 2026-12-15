import type * as React from "react";
import { cn } from "@/lib/utils";
import { fieldControlClass } from "./input";

export function Textarea({ className, rows = 4, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea rows={rows} className={cn(fieldControlClass, "h-auto py-2 leading-relaxed", className)} {...props} />
  );
}
