import type { Metadata } from "next";
import { AviadorEsmeraldaGame } from "@/components/aviador-esmeralda/AviadorEsmeraldaGame";

export const metadata: Metadata = {
  title: "Aviador Esmeralda",
  description: "Crash com cash-out ao vivo: sorteio e relógio do voo no Game Engine, saldo FCRED no Financial Core.",
};

export default function AviadorEsmeraldaPage() {
  return <AviadorEsmeraldaGame />;
}
