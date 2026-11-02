import { cn } from "@/lib/cn";

export function Skeleton({ className, label = "Carregando conteúdo" }: { className?: string; label?: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className={cn("h-4 w-full rounded-md bg-[var(--muted)] animate-pulse motion-reduce:animate-none", className)}
    />
  );
}
