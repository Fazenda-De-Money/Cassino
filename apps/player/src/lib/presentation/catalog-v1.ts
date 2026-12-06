import type { PresentationModelId } from "./event-book-types";

export interface CatalogModelSpec {
  model_id: PresentationModelId;
  title: string;
  subtitle: string;
  spec_digest: string;
  math_version: string;
  stakeMinMinor: number;
  stakeMaxMinor: number;
  stakeStepMinor: number;
  allowedModes: readonly string[];
  modeLabels: Record<string, string>;
  distributionSummary: string;
  atomProbability: string;
  rtpLabel: string;
  rulesBulletPoints: readonly string[];
  requiresTargetInt?: { field: "number" | "target"; min: number; max: number; forModes: readonly string[] };
  requiresChoice?: readonly ["CARA", "COROA"];
}

export const CATALOG_V1_MODELS: Record<PresentationModelId, CatalogModelSpec> = {
  roulette_eu: {
    model_id: "roulette_eu",
    title: "Roleta Europeia",
    subtitle: "37 casas (0..36) · Ordem europeia oficial",
    spec_digest: "6c78a05cff7d36a7104742beaf7c3e4b7d952c53c75ded1dc84ecc5dbd972779",
    math_version: "1.0.0",
    stakeMinMinor: 100,
    stakeMaxMinor: 100000,
    stakeStepMinor: 100,
    allowedModes: ["STRAIGHT", "RED", "BLACK", "EVEN", "ODD", "DOZEN_1", "DOZEN_2", "DOZEN_3"],
    modeLabels: {
      STRAIGHT: "Número exato (0..36)",
      RED: "Vermelho (18 casas)",
      BLACK: "Preto (18 casas)",
      EVEN: "Par (18 casas, sem 0)",
      ODD: "Ímpar (18 casas)",
      DOZEN_1: "1ª Dúzia (1–12)",
      DOZEN_2: "2ª Dúzia (13–24)",
      DOZEN_3: "3ª Dúzia (25–36)",
    },
    distributionSummary: "Uniforme discreta em {0..36}: 18 RED, 18 BLACK e 1 GREEN (zero). RTP 36/37 (~97,30%).",
    atomProbability: "1/37 (~2,70%) por casa",
    rtpLabel: "36/37 (97,30%)",
    rulesBulletPoints: [
      "Zero (0 VERDE) não pertence a Vermelho/Preto, Par/Ímpar nem às Dúzias.",
      "Paridade exata: multiplicadores racionais congelados no EventBook (2/1, 3/1, 36/1).",
      "Demonstração lê exclusivamente fixture sintética sem movimentação de saldo.",
    ],
    requiresTargetInt: { field: "number", min: 0, max: 36, forModes: ["STRAIGHT"] },
  },
  slots_3x1: {
    model_id: "slots_3x1",
    title: "Cilindros 3×1",
    subtitle: "3 rolos independentes · 32 paradas por rolo",
    spec_digest: "7347f4ac808c659794791d41241f99b089208732b0a7d730caea3a273fb29062",
    math_version: "1.0.0",
    stakeMinMinor: 100,
    stakeMaxMinor: 50000,
    stakeStepMinor: 100,
    allowedModes: ["STANDARD"],
    modeLabels: { STANDARD: "Linha central padrão (3 rolos)" },
    distributionSummary: "3 sorteios independentes uniformes em 32 paradas (32³ = 32.768 combinações). Símbolos têm pesos distintos.",
    atomProbability: "1/32.768 por tripla elementar",
    rtpLabel: "125597/131072 (95,82%)",
    rulesBulletPoints: [
      "Símbolos não são equiprováveis; a paytable cobre toda a partição de 32.768 combinações.",
      "DOUBLE_CHERRY (5/4) exige exatamente duas cerejas na linha central.",
      "Sem near-miss artificial: parada dos rolos obedece integralmente ao EventBook.",
    ],
  },
  dice: {
    model_id: "dice",
    title: "Dado D6",
    subtitle: "6 faces equiprováveis (1..6)",
    spec_digest: "b891f4020cc8b057ae0a5de42c1d894b633733db8e4162c2a33a5f0b9c922626",
    math_version: "1.0.0",
    stakeMinMinor: 100,
    stakeMaxMinor: 100000,
    stakeStepMinor: 100,
    allowedModes: ["EXACT", "HIGH", "LOW", "OVER_4"],
    modeLabels: {
      EXACT: "Face exata (p = 1/6, 144/25)",
      HIGH: "Alto 4–6 (p = 1/2, 48/25)",
      LOW: "Baixo 1–3 (p = 1/2, 48/25)",
      OVER_4: "Maior que 4: 5 ou 6 (p = 1/3, 72/25)",
    },
    distributionSummary: "Uniforme discreta em {1..6}; probabilidade exata 1/6 por face em todos os modos.",
    atomProbability: "1/6 (~16,67%) por face",
    rtpLabel: "24/25 (96,00%)",
    rulesBulletPoints: [
      "Um único dado D6 com seis faces geometricamente simétricas.",
      "O modo EXACT exige seleção de alvo inteiro entre 1 e 6.",
      "Modo de exibição reduzida alterna diretamente para a face final sem rotação.",
    ],
    requiresTargetInt: { field: "target", min: 1, max: 6, forModes: ["EXACT"] },
  },
  coinflip: {
    model_id: "coinflip",
    title: "Cara ou Coroa",
    subtitle: "Distribuição Bernoulli 50 / 50",
    spec_digest: "19d804a1d37372ac032146c6c1392833ea079db889cfb14173f00b9e78ae01e8",
    math_version: "1.0.0",
    stakeMinMinor: 100,
    stakeMaxMinor: 100000,
    stakeStepMinor: 100,
    allowedModes: ["STANDARD"],
    modeLabels: { STANDARD: "Escolha binária (Cara ou Coroa)" },
    distributionSummary: "Uniforme discreta binária em {CARA, COROA}; probabilidade exata p = 1/2 por face.",
    atomProbability: "1/2 (50,00%) por face",
    rtpLabel: "49/50 (98,00%)",
    rulesBulletPoints: [
      "Duas faces distintas por forma geométrica e texto (CARA e COROA).",
      "Duração e tratamento visual equivalentes em qualquer resultado.",
      "Multiplicador fixo documentado 49/25 (1,96x) em referência sintética.",
    ],
    requiresChoice: ["CARA", "COROA"],
  },
  plinko: {
    model_id: "plinko",
    title: "Pirâmide Plinko",
    subtitle: "8 linhas de pinos · Distribuição Binomial B(8, 1/2)",
    spec_digest: "38148e5e48772a16b3e61bf5695e7aba6a1b41746cd1a16c9414b2316377529b",
    math_version: "1.0.0",
    stakeMinMinor: 100,
    stakeMaxMinor: 100000,
    stakeStepMinor: 100,
    allowedModes: ["LOW", "MEDIUM", "HIGH"],
    modeLabels: {
      LOW: "Risco Baixo (0,42x a 5,50x)",
      MEDIUM: "Risco Médio (0x a 13,00x)",
      HIGH: "Risco Alto (0x a 29,00x)",
    },
    distributionSummary: "Binomial discreta em 9 cestos (0..8) após 8 desvios independentes L/R com p = 1/2.",
    atomProbability: "C(8,k) / 256 (mín. 0,39% nos extremos, máx. 27,34% no centro)",
    rtpLabel: "619/640 (96,72%)",
    rulesBulletPoints: [
      "Oito bifurcações binárias equiprováveis definem o caminho exato até um dos 9 cestos.",
      "Multiplicadores simétricos em base inteira /100 conforme o perfil de risco escolhido.",
      "Modo reduzido destaca o trajeto e o cesto final sem queda animada.",
    ],
  },
  limbo: {
    model_id: "limbo",
    title: "Multiplicador Alvo",
    subtitle: "Distribuição Pareto discreta · Alvos 2x a 100x",
    spec_digest: "b145a7f3886c07df0c7fba3e4093c64bbbf33c88a3d6b49f3ef56c5ba0af79cb",
    math_version: "1.0.0",
    stakeMinMinor: 100,
    stakeMaxMinor: 100000,
    stakeStepMinor: 100,
    allowedModes: ["TARGET_2X", "TARGET_4X", "TARGET_10X", "TARGET_25X", "TARGET_100X"],
    modeLabels: {
      TARGET_2X: "Alvo 2,00x (p = 48,00%)",
      TARGET_4X: "Alvo 4,00x (p = 24,00%)",
      TARGET_10X: "Alvo 10,00x (p = 9,60%)",
      TARGET_25X: "Alvo 25,00x (p = 3,84%)",
      TARGET_100X: "Alvo 100,00x (p = 0,96%)",
    },
    distributionSummary: "Espaço uniforme em 10.000 estados projetado via Pareto inversa inteira de 1,00x até 9.600,00x.",
    atomProbability: "1/10.000 (0,01%) por estado atômico",
    rtpLabel: "24/25 (96,00%)",
    rulesBulletPoints: [
      "Cada modo fixa um multiplicador-alvo inteiro em centésimos (200 a 10.000).",
      "Resultado vencedor ocorre quando result_x100 é maior ou igual ao alvo selecionado.",
      "Contador tabular acompanha a leitura autoritativa sem interpolar valores fictícios após o fim.",
    ],
  },
};

export interface EducationalParamInput {
  mode: string;
  stakeMinor: number;
  target?: number;
  choice?: string;
}

export interface EducationalParamValidation {
  valid: boolean;
  errors: string[];
}

export function validateEducationalParams(
  modelId: PresentationModelId,
  input: EducationalParamInput,
): EducationalParamValidation {
  const spec = CATALOG_V1_MODELS[modelId];
  const errors: string[] = [];

  if (!spec.allowedModes.includes(input.mode)) {
    errors.push(`Modo "${input.mode}" não autorizado em CATALOG_V1 para ${spec.title}.`);
  }

  if (
    !Number.isInteger(input.stakeMinor) ||
    input.stakeMinor < spec.stakeMinMinor ||
    input.stakeMinor > spec.stakeMaxMinor ||
    input.stakeMinor % spec.stakeStepMinor !== 0
  ) {
    errors.push(
      `Parâmetro fictício deve ser múltiplo de ${(spec.stakeStepMinor / 100).toFixed(0)} FCRED entre ${(spec.stakeMinMinor / 100).toFixed(0)} e ${(spec.stakeMaxMinor / 100).toFixed(0)} FCRED.`,
    );
  }

  if (spec.requiresTargetInt && spec.requiresTargetInt.forModes.includes(input.mode)) {
    const val = input.target;
    if (typeof val !== "number" || !Number.isInteger(val) || val < spec.requiresTargetInt.min || val > spec.requiresTargetInt.max) {
      errors.push(`Informe um alvo inteiro entre ${spec.requiresTargetInt.min} e ${spec.requiresTargetInt.max}.`);
    }
  }

  if (spec.requiresChoice && (!input.choice || !spec.requiresChoice.includes(input.choice as "CARA" | "COROA"))) {
    errors.push("Escolha canônica obrigatória: CARA ou COROA.");
  }

  return { valid: errors.length === 0, errors };
}
