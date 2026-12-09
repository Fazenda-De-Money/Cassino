import { ChipPreloader } from "@/components/ui/ChipPreloader";

/** Exibido pelo Next.js apenas enquanto a rota realmente carrega (sem atraso artificial). */
export default function Loading() {
  return <ChipPreloader done={false} />;
}
