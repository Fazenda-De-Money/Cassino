export type JadeSceneId =
  | "SCENE_SPLASH"
  | "SCENE_MAIN_IDLE"
  | "SCENE_SYMBOL_MOVEMENT"
  | "SCENE_CHARACTER_GESTURE"
  | "SCENE_TRANSFORMATION"
  | "SCENE_ALTERNATIVE_LAYOUT"
  | "SCENE_INFORMATION_OVERLAY"
  | "SCENE_RETURN_TO_MAIN";

export interface JadeSceneSpec {
  readonly id: JadeSceneId;
  readonly label: string;
  readonly description: string;
  readonly recommendedDurationMs: number;
  readonly fallbackReducedMotion: string;
}

export const JADE_SCENE_SPECS: readonly JadeSceneSpec[] = [
  {
    id: "SCENE_SPLASH",
    label: "Tela de Apresentação",
    description: "Capa urbana noturna com Lebre de Jade no hover-skate antes de iniciar.",
    recommendedDurationMs: 0,
    fallbackReducedMotion: "Exibição estática imediata sem transição de zoom.",
  },
  {
    id: "SCENE_MAIN_IDLE",
    label: "Cenário Principal 3-4-3",
    description: "Repouso orgânico com nuvens em parallax, lanternas e orelhas móveis.",
    recommendedDurationMs: 3000,
    fallbackReducedMotion: "Pose estável sem partículas flutuantes.",
  },
  {
    id: "SCENE_SYMBOL_MOVEMENT",
    label: "Movimento dos Símbolos",
    description: "Rolos 3-4-3 com clipping e desaceleração por coluna.",
    recommendedDurationMs: 1800,
    fallbackReducedMotion: "Atualização instantânea para o quadro final.",
  },
  {
    id: "SCENE_CHARACTER_GESTURE",
    label: "Gesto do Personagem",
    description: "Levantamento de braços e sincronia de orelhas durante acionamento.",
    recommendedDurationMs: 1400,
    fallbackReducedMotion: "Pose ilustrativa sem oscilação cíclica.",
  },
  {
    id: "SCENE_TRANSFORMATION",
    label: "Sequência Cinematográfica 14D.5.1",
    description: "Iluminação volumétrica, contornos dourados, pose frontal 24k e contador em cena.",
    recommendedDurationMs: 3600,
    fallbackReducedMotion: "Exibe quadro dourado estático com contador legível.",
  },
  {
    id: "SCENE_ALTERNATIVE_LAYOUT",
    label: "Layout Placas Numéricas",
    description: "Disposição alternativa 3-4-3 destacando placas numéricas demonstrativas.",
    recommendedDurationMs: 2400,
    fallbackReducedMotion: "Grade alternativa estática sem brilho pulsante.",
  },
  {
    id: "SCENE_INFORMATION_OVERLAY",
    label: "Overlay Informativo",
    description: "Guia acessível de 7 símbolos, placa sintética e 10 linhas 3-4-3.",
    recommendedDurationMs: 0,
    fallbackReducedMotion: "Abertura sem transição de escala.",
  },
  {
    id: "SCENE_RETURN_TO_MAIN",
    label: "Retorno ao Palco Principal",
    description: "Transição suave da armadura dourada e iluminação até o estado inicial.",
    recommendedDurationMs: 1600,
    fallbackReducedMotion: "Retorno imediato ao repouso inicial.",
  },
] as const;

export function getJadeSceneSpec(id: JadeSceneId): JadeSceneSpec {
  return JADE_SCENE_SPECS.find((s) => s.id === id) ?? JADE_SCENE_SPECS[1]!;
}
