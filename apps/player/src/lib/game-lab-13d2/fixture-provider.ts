import {
  POC_INITIAL_CREDITS_MINOR,
  createSyntheticSession,
  resolveSyntheticDemoRound,
  type PocScenarioMeta,
} from "@/lib/poc-13d1/fixture-service";
import type { EventBookV1 } from "@/lib/presentation/event-book-types";
import type { FortuneDemoSlug } from "./portfolio-registry";

export interface OriginalFortuneDemoSpec {
  readonly slug: FortuneDemoSlug;
  readonly title: string;
  readonly mascotName: string;
  readonly subtitle: string;
  readonly structuralReference: string;
  readonly accentClass: string;
  readonly glowStyle: string;
  readonly jpgSrc: string;
  readonly webpSrc: string;
  readonly avifSrc: string;
  readonly mascotAlt: string;
  readonly rules: readonly string[];
}

export const ORIGINAL_FORTUNE_DEMOS: readonly OriginalFortuneDemoSpec[] = [
  {
    slug: "guardian-lynx",
    title: "Guardião Lince",
    mascotName: "Guardião Lince Esmeralda",
    subtitle: "Família Fortune · Arquétipo Felino 3×3 (5 linhas)",
    structuralReference: "Fortune Tiger (PG Soft) — clean-room estrutural",
    accentClass: "border-[#16b364]/60 text-[#dcfce7] bg-[#0d3823]",
    glowStyle: "radial-gradient(circle at 18% 45%, rgba(22,179,100,0.22), transparent 58%)",
    jpgSrc: "/art/emerald/poc-13d1/mascot-lynx-emerald.jpg",
    webpSrc: "/art/emerald/poc-13d1/mascot-lynx-emerald.webp",
    avifSrc: "/art/emerald/poc-13d1/mascot-lynx-emerald.avif",
    mascotAlt: "Guardião Lince Esmeralda — busto geométrico original CORE_ZERO",
    rules: [
      "Componente compartilhado: SceneCompositor + MascotRenderer + ReelRenderer (SDK 0.2.0).",
      "Acionamento estritamente manual (sem autoplay, sem aposta, sem dinheiro real).",
      "Créditos FCRED sintéticos locais resolvidos por EventBookV1 determinístico.",
    ],
  },
  {
    slug: "obsidian-bull",
    title: "Touro Obsidiana",
    mascotName: "Guardião Touro Obsidiana",
    subtitle: "Família Fortune · Arquétipo Força & Bronze",
    structuralReference: "Fortune Ox (PG Soft) — clean-room estrutural",
    accentClass: "border-[#e5b54d]/65 text-[#fef3c7] bg-[#2a1f0d]",
    glowStyle: "radial-gradient(circle at 18% 45%, rgba(229,181,77,0.24), transparent 58%)",
    jpgSrc: "/art/emerald/game-lab-13d2/mascot-bull-obsidian.jpg",
    webpSrc: "/art/emerald/game-lab-13d2/mascot-bull-obsidian.webp",
    avifSrc: "/art/emerald/game-lab-13d2/mascot-bull-obsidian.avif",
    mascotAlt: "Guardião Touro Obsidiana — busto em obsidiana e bronze original CORE_ZERO",
    rules: [
      "Demonstração experimental original da família Fortune em identidade obsidiana/bronze.",
      "Executa cilindros 3×1 sobre o controlador canônico @core-zero/consumer-lab@0.2.0.",
      "Fixture local sem RNG real, sem ledger e com fallback SVG/texto acessível.",
    ],
  },
  {
    slug: "jade-hare",
    title: "Lebre de Jade",
    mascotName: "Guardião Lebre de Jade",
    subtitle: "Família Fortune · Arquétipo Urbano-Oriental 3-4-3 (10 linhas)",
    structuralReference: "Fortune Rabbit (PG Soft) — clean-room estrutural",
    accentClass: "border-[#34d399]/60 text-[#d1fae5] bg-[#0b2f26]",
    glowStyle: "radial-gradient(circle at 18% 45%, rgba(52,211,153,0.22), transparent 58%)",
    jpgSrc: "/art/emerald/game-lab-13d2/mascot-hare-jade.jpg",
    webpSrc: "/art/emerald/game-lab-13d2/mascot-hare-jade.webp",
    avifSrc: "/art/emerald/game-lab-13d2/mascot-hare-jade.avif",
    mascotAlt: "Guardião Lebre de Jade — busto em jade translúcida e ouro original CORE_ZERO",
    rules: [
      "Demonstração experimental original inspirada na leitura vertical da família Fortune.",
      "Estado de mascote, contador FCRED e diálogo neutro sincronizados em tempo real.",
      "Ambiente LOCAL_ONLY com créditos sintéticos sem cashout ou monetização.",
    ],
  },
];

export function findFortuneDemoSpec(slug: string): OriginalFortuneDemoSpec | null {
  return ORIGINAL_FORTUNE_DEMOS.find((item) => item.slug === slug) ?? null;
}

export interface LabSyntheticSessionResponse {
  readonly session_id: string;
  readonly demo_slug: FortuneDemoSlug;
  readonly demo_title: string;
  readonly data_source: "LOCAL_GAME_LAB_FIXTURES_13D2";
  readonly real_money_enabled: false;
  readonly ledger_connected: false;
  readonly currency: "FCRED";
  readonly initial_credits_minor: number;
  readonly scenarios: readonly PocScenarioMeta[];
}

export interface LabDemoRoundResponse {
  readonly data_source: "LOCAL_GAME_LAB_FIXTURES_13D2";
  readonly demo_slug: FortuneDemoSlug;
  readonly real_money_enabled: false;
  readonly ledger_connected: false;
  readonly scenario_index: number;
  readonly scenario_label: string;
  readonly credits_before_minor: number;
  readonly credits_after_minor: number;
  readonly demo_delta_minor: number;
  readonly event_book: EventBookV1;
}

/** FixtureProvider genérico para as demos experimentais locais da Missão 13D.2. */
export const FixtureProvider = {
  getSession(demoSlug: string): LabSyntheticSessionResponse {
    const spec = findFortuneDemoSpec(demoSlug);
    if (!spec) {
      throw new RangeError("Demonstração experimental desconhecida.");
    }
    const base = createSyntheticSession();
    return {
      session_id: `lab-13d2-${spec.slug}`,
      demo_slug: spec.slug,
      demo_title: spec.title,
      data_source: "LOCAL_GAME_LAB_FIXTURES_13D2",
      real_money_enabled: false,
      ledger_connected: false,
      currency: "FCRED",
      initial_credits_minor: POC_INITIAL_CREDITS_MINOR,
      scenarios: base.scenarios,
    };
  },

  resolveRound(demoSlug: string, scenarioIndex: number, currentCreditsMinor: number): LabDemoRoundResponse {
    const spec = findFortuneDemoSpec(demoSlug);
    if (!spec) {
      throw new RangeError("Demonstração experimental desconhecida.");
    }
    const base = resolveSyntheticDemoRound(scenarioIndex, currentCreditsMinor);
    return {
      data_source: "LOCAL_GAME_LAB_FIXTURES_13D2",
      demo_slug: spec.slug,
      real_money_enabled: false,
      ledger_connected: false,
      scenario_index: base.scenario_index,
      scenario_label: base.scenario_label,
      credits_before_minor: base.credits_before_minor,
      credits_after_minor: base.credits_after_minor,
      demo_delta_minor: base.demo_delta_minor,
      event_book: base.event_book,
    };
  },
};
