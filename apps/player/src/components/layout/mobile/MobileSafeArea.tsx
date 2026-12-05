import { cn } from "@/lib/cn";
import type { MobileSafeAreaProps } from "./types";

/** Reusable safe-area container applying env(safe-area-inset-*) and optional 100dvh. */
export function MobileSafeArea({
  as: Tag = "div",
  top = false,
  bottom = false,
  horizontal = true,
  fullViewport = false,
  id,
  className,
  children,
}: MobileSafeAreaProps) {
  return (
    <Tag
      id={id}
      className={cn(
        "cz-mobile-surface",
        top && "cz-pt-safe",
        bottom && "cz-pb-safe",
        horizontal && "cz-px-safe",
        fullViewport && "cz-min-h-dvh",
        className,
      )}
    >
      {children}
    </Tag>
  );
}
