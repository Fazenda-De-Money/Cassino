import type { ResponsiveContainerProps } from "@/components/layout/shell-contracts";
import { cn } from "@/lib/cn";

/** Container responsivo centralizado com largura máxima de 1120 px (1072 px úteis em >= 768 px). */
export function ResponsiveContainer({
  as: Tag = "div",
  id,
  tabIndex,
  className,
  children,
}: ResponsiveContainerProps) {
  return (
    <Tag
      id={id}
      tabIndex={tabIndex}
      data-shell-container="responsive"
      className={cn("mx-auto w-full max-w-[1120px] px-4 md:px-6", className)}
    >
      {children}
    </Tag>
  );
}
