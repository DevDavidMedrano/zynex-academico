import { cn } from "@/lib/utils";

/** Logo y nombre de ZYNEX Académico. `tone="dark"` para fondos oscuros. */
export function Brand({ tone = "dark", className }: { tone?: "dark" | "light"; className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <img src="/logo-zynex.jpeg" alt="" className="size-10 rounded-md object-cover" />
      <span className="leading-tight">
        <span className="block text-lg font-extrabold tracking-[0.12em]">
          ZYNE<span className="text-primary">X</span>
        </span>
        <span
          className={cn(
            "block text-[0.7rem] tracking-[0.14em]",
            tone === "dark" ? "text-sidebar-foreground/70" : "text-muted-foreground",
          )}
        >
          ACADÉMICO · v1.0
        </span>
      </span>
    </span>
  );
}
