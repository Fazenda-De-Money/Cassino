import "server-only";
import type { GameEngineModel, VerificationRunRecord } from "./game-engine-contracts";

export const MODEL_CATEGORY_MAP: Record<string, "dice" | "coinflip" | "roulette" | "slots" | "plinko" | "limbo"> = {
  dice: "dice",
  coinflip: "coinflip",
  roulette_eu: "roulette",
  slots_3x1: "slots",
  plinko: "plinko",
  limbo: "limbo",
};

export const MODEL_DOC_SUMMARY: Record<string, string> = {
  dice: "Sorteio discreto uniforme em {1..6}; 4 modos de aposta (EXACT, HIGH, LOW, OVER_4) com RTP analítico fixo de 96,0000%.",
  coinflip: "Ensaio Bernoulli uniforme em {0, 1} (CARA/COROA); multiplicador 1,96x e RTP teórico de 98,0000%.",
  roulette_eu: "Roleta europeia single-zero em 37 casas equiprováveis (0..36: 18 RED, 18 BLACK, 1 GREEN) com RTP 36/37 (~97,2973%).",
  slots_3x1: "3 rolos independentes de 32 paradas (32^3 = 32.768 combinações) com tira fixa e sem near-miss artificial (RTS 7C).",
  plinko: "8 sorteios binários independentes L/R formando distribuição Binomial B(8, 1/2) sobre 9 cestos simétricos (LOW, MEDIUM, HIGH) com RTP exato 619/640 (~96,7188%).",
  limbo: "Sorteio uniforme discreto em {0..9999} convertido para multiplicadores Pareto discretos de 1,00x a 9.600,00x nos alvos 2x..100x com RTP exato 96,0000%.",
};

/**
 * Verificações estatísticas documentadas pelo Terminal 2 em docs/probabilities.md.
 * Utilizadas apenas como referência rotulada (DOCUMENTED_FIXTURE) quando o Game Engine está offline.
 */
export const DOCUMENTED_VERIFICATIONS: Record<string, VerificationRunRecord[]> = {
  coinflip: [
    { runId: "t2-py-10m", suite: "Python PCG64 (10M)", sampleSize: 10_000_000, observedRtp: 0.97976, zScore: -0.77, chiSquarePValue: 0.4385, ci95HalfWidth: 0.00061, withinCi95: true, sourceKind: "DOCUMENTED_FIXTURE" },
    { runId: "t2-go-100k", suite: "Go CSPRNG + HMAC (100k)", sampleSize: 100_000, observedRtp: 0.982293, zScore: 0.74, chiSquarePValue: 0.4593, ci95HalfWidth: 0.00607, withinCi95: true, sourceKind: "DOCUMENTED_FIXTURE" },
  ],
  dice: [
    { runId: "t2-py-10m", suite: "Python PCG64 (10M)", sampleSize: 10_000_000, observedRtp: 0.959439, zScore: -0.83, chiSquarePValue: 0.3619, ci95HalfWidth: 0.00133, withinCi95: true, sourceKind: "DOCUMENTED_FIXTURE" },
    { runId: "t2-go-100k", suite: "Go CSPRNG + HMAC (100k)", sampleSize: 100_000, observedRtp: 0.961344, zScore: 0.2, chiSquarePValue: 0.5461, ci95HalfWidth: 0.0133, withinCi95: true, sourceKind: "DOCUMENTED_FIXTURE" },
  ],
  roulette_eu: [
    { runId: "t2-py-10m", suite: "Python PCG64 (10M)", sampleSize: 10_000_000, observedRtp: 0.974794, zScore: 0.99, chiSquarePValue: 0.852, ci95HalfWidth: 0.00362, withinCi95: true, sourceKind: "DOCUMENTED_FIXTURE" },
    { runId: "t2-go-100k", suite: "Go CSPRNG + HMAC (100k)", sampleSize: 100_000, observedRtp: 0.972, zScore: -0.05, chiSquarePValue: 0.1114, ci95HalfWidth: 0.03618, withinCi95: true, sourceKind: "DOCUMENTED_FIXTURE" },
  ],
  slots_3x1: [
    { runId: "t2-py-10m", suite: "Python PCG64 (10M)", sampleSize: 10_000_000, observedRtp: 0.958407, zScore: 0.11, chiSquarePValue: 0.2958, ci95HalfWidth: 0.00326, withinCi95: true, sourceKind: "DOCUMENTED_FIXTURE" },
    { runId: "t2-go-100k", suite: "Go CSPRNG + HMAC (100k)", sampleSize: 100_000, observedRtp: 0.950597, zScore: -0.46, chiSquarePValue: 0.5024, ci95HalfWidth: 0.03264, withinCi95: true, sourceKind: "DOCUMENTED_FIXTURE" },
  ],
  plinko: [
    { runId: "t2-go-binomial", suite: "Analítico B(8, 1/2) (256 estados)", sampleSize: 256, observedRtp: 0.967188, zScore: 0, chiSquarePValue: 1, ci95HalfWidth: 0, withinCi95: true, sourceKind: "DOCUMENTED_FIXTURE" },
  ],
  limbo: [
    { runId: "t2-go-pareto", suite: "Analítico Discreto (10.000 estados)", sampleSize: 10_000, observedRtp: 0.96, zScore: 0, chiSquarePValue: 1, ci95HalfWidth: 0, withinCi95: true, sourceKind: "DOCUMENTED_FIXTURE" },
  ],
};

const SLOT_STRIP = [
  "CHERRY", "LEMON", "CHERRY", "BAR", "CHERRY", "BELL", "LEMON", "CHERRY",
  "DIAMOND", "CHERRY", "LEMON", "BAR", "CHERRY", "LEMON", "CHERRY", "SEVEN",
  "CHERRY", "BAR", "LEMON", "CHERRY", "BELL", "LEMON", "CHERRY", "BAR",
  "DIAMOND", "CHERRY", "LEMON", "CHERRY", "BELL", "BAR", "LEMON", "CHERRY",
];

/** Metadados declarativos idênticos à especificação v1.0.0 do Terminal 2 (sem lógica RNG). */
export const DOCUMENTED_MODEL_FIXTURES: GameEngineModel[] = [
  {
    id: "dice",
    version: "v1.0.0",
    name: "Dado Experimental D6",
    description: "Lançamento uniforme discreto de dado de 6 faces (1..6) com 4 modos de aposta e RTP fixo de 96%.",
    outcome_space_size: 6,
    distribution_summary: "Uniforme discreta em {1, 2, 3, 4, 5, 6} (p = 1/6 por face)",
    default_mode: "EXACT",
    spec_digest: "b891f4020cc8b057ae0a5de42c1d894b633733db8e4162c2a33a5f0b9c922626",
    paytable: [
      { rule_id: "EXACT", description: "Acerto exato da face escolhida (1..6)", probability_num: 1, probability_den: 6, multiplier_num: 576, multiplier_den: 100 },
      { rule_id: "HIGH", description: "Face >= 4 (4, 5 ou 6)", probability_num: 1, probability_den: 2, multiplier_num: 192, multiplier_den: 100 },
      { rule_id: "LOW", description: "Face <= 3 (1, 2 ou 3)", probability_num: 1, probability_den: 2, multiplier_num: 192, multiplier_den: 100 },
      { rule_id: "OVER_4", description: "Face >= 5 (5 ou 6)", probability_num: 1, probability_den: 3, multiplier_num: 288, multiplier_den: 100 },
    ],
    modes: [
      { mode: "EXACT", theoretical_rtp: 0.96, house_edge: 0.04, variance: 4.608, std_dev: 2.1466, hit_frequency: 1 / 6 },
      { mode: "HIGH", theoretical_rtp: 0.96, house_edge: 0.04, variance: 0.9216, std_dev: 0.96, hit_frequency: 0.5 },
      { mode: "LOW", theoretical_rtp: 0.96, house_edge: 0.04, variance: 0.9216, std_dev: 0.96, hit_frequency: 0.5 },
      { mode: "OVER_4", theoretical_rtp: 0.96, house_edge: 0.04, variance: 1.8432, std_dev: 1.3576, hit_frequency: 1 / 3 },
    ],
  },
  {
    id: "coinflip",
    version: "v1.0.0",
    name: "Cara ou Coroa Experimental",
    description: "Sorteio uniforme binário entre CARA e COROA com multiplicador 1.96x.",
    outcome_space_size: 2,
    distribution_summary: "Uniforme discreta em {0, 1} (Bernoulli p = 0.5)",
    default_mode: "STANDARD",
    spec_digest: "19d804a1d37372ac032146c6c1392833ea079db889cfb14173f00b9e78ae01e8",
    paytable: [
      { rule_id: "WIN_MATCH", description: "Acerto da face escolhida (CARA ou COROA)", probability_num: 1, probability_den: 2, multiplier_num: 196, multiplier_den: 100 },
      { rule_id: "LOSS", description: "Face oposta sorteada", probability_num: 1, probability_den: 2, multiplier_num: 0, multiplier_den: 100 },
    ],
    modes: [{ mode: "STANDARD", theoretical_rtp: 0.98, house_edge: 0.02, variance: 0.9604, std_dev: 0.98, hit_frequency: 0.5 }],
  },
  {
    id: "roulette_eu",
    version: "v1.0.0",
    name: "Roleta Europeia Experimental",
    description: "Roleta europeia single-zero uniforme em 37 casas (0..36) com RTP teórico exato 36/37.",
    outcome_space_size: 37,
    distribution_summary: "Uniforme discreta em {0..36} (18 RED, 18 BLACK, 1 GREEN)",
    default_mode: "STRAIGHT",
    spec_digest: "6c78a05cff7d36a7104742beaf7c3e4b7d952c53c75ded1dc84ecc5dbd972779",
    paytable: [
      { rule_id: "STRAIGHT", description: "Número pleno (0..36)", probability_num: 1, probability_den: 37, multiplier_num: 3600, multiplier_den: 100 },
      { rule_id: "EVEN_MONEY", description: "RED, BLACK, EVEN ou ODD (0 perde)", probability_num: 18, probability_den: 37, multiplier_num: 200, multiplier_den: 100 },
      { rule_id: "DOZEN", description: "DOZEN_1 (1..12), DOZEN_2 (13..24) ou DOZEN_3 (25..36)", probability_num: 12, probability_den: 37, multiplier_num: 300, multiplier_den: 100 },
    ],
    modes: [
      { mode: "STRAIGHT", theoretical_rtp: 36 / 37, house_edge: 1 / 37, variance: 34.080351, std_dev: 5.837838, hit_frequency: 1 / 37 },
      { mode: "RED", theoretical_rtp: 36 / 37, house_edge: 1 / 37, variance: 0.99927, std_dev: 0.999635, hit_frequency: 18 / 37 },
      { mode: "BLACK", theoretical_rtp: 36 / 37, house_edge: 1 / 37, variance: 0.99927, std_dev: 0.999635, hit_frequency: 18 / 37 },
      { mode: "DOZEN_1", theoretical_rtp: 36 / 37, house_edge: 1 / 37, variance: 1.972243, std_dev: 1.404365, hit_frequency: 12 / 37 },
    ],
  },
  {
    id: "slots_3x1",
    version: "v1.0.0",
    name: "Máquina de Símbolos 3x1 Experimental",
    description: "3 rolos virtuais independentes com 32 paradas por rolo e paytable fixa sem near-miss artificial (RTS 7C).",
    outcome_space_size: 32768,
    distribution_summary: "3 sorteios independentes uniformes em {0..31}; 32^3 = 32.768 combinações equiprováveis",
    default_mode: "STANDARD",
    spec_digest: "7347f4ac808c659794791d41241f99b089208732b0a7d730caea3a273fb29062",
    reel_strips: [SLOT_STRIP, SLOT_STRIP, SLOT_STRIP],
    paytable: [
      { rule_id: "TRIPLE_SEVEN", description: "3x SEVEN", probability_num: 1, probability_den: 32768, multiplier_num: 80000, multiplier_den: 100 },
      { rule_id: "TRIPLE_DIAMOND", description: "3x DIAMOND", probability_num: 8, probability_den: 32768, multiplier_num: 10000, multiplier_den: 100 },
      { rule_id: "TRIPLE_BELL", description: "3x BELL", probability_num: 27, probability_den: 32768, multiplier_num: 5000, multiplier_den: 100 },
      { rule_id: "TRIPLE_BAR", description: "3x BAR", probability_num: 125, probability_den: 32768, multiplier_num: 2000, multiplier_den: 100 },
      { rule_id: "TRIPLE_LEMON", description: "3x LEMON", probability_num: 512, probability_den: 32768, multiplier_num: 1000, multiplier_den: 100 },
      { rule_id: "TRIPLE_CHERRY", description: "3x CHERRY", probability_num: 2197, probability_den: 32768, multiplier_num: 400, multiplier_den: 100 },
      { rule_id: "DOUBLE_CHERRY", description: "Exatamente 2x CHERRY em quaisquer 2 rolos", probability_num: 9633, probability_den: 32768, multiplier_num: 125, multiplier_den: 100 },
      { rule_id: "NO_WIN", description: "Sem combinação premiada", probability_num: 20265, probability_den: 32768, multiplier_num: 0, multiplier_den: 100 },
    ],
    modes: [{ mode: "STANDARD", theoretical_rtp: 0.958229, house_edge: 0.041771, variance: 27.7349, std_dev: 5.2664, hit_frequency: 0.381561 }],
  },
  {
    id: "plinko",
    version: "v1.0.0",
    name: "Pirâmide Plinko Experimental",
    description: "8 bifurcações binárias independentes formando distribuição Binomial B(8, 1/2) sobre 9 cestos simétricos.",
    outcome_space_size: 256,
    distribution_summary: "Binomial B(8, 1/2) em 9 cestos (0..8) após 8 desvios independentes L/R",
    default_mode: "MEDIUM",
    spec_digest: "38148e5e48772a16b3e61bf5695e7aba6a1b41746cd1a16c9414b2316377529b",
    paytable: [
      { rule_id: "MEDIUM_BUCKET_0", description: "Extremo esquerdo/direito (MEDIUM 13x)", probability_num: 2, probability_den: 256, multiplier_num: 1300, multiplier_den: 100 },
      { rule_id: "MEDIUM_BUCKET_1", description: "Lateral interna (MEDIUM 3x)", probability_num: 16, probability_den: 256, multiplier_num: 300, multiplier_den: 100 },
      { rule_id: "MEDIUM_BUCKET_2", description: "Intermediário (MEDIUM 1.4x)", probability_num: 56, probability_den: 256, multiplier_num: 140, multiplier_den: 100 },
      { rule_id: "MEDIUM_BUCKET_3", description: "Centro próximo (MEDIUM 0.85x)", probability_num: 112, probability_den: 256, multiplier_num: 85, multiplier_den: 100 },
    ],
    modes: [
      { mode: "LOW", theoretical_rtp: 619 / 640, house_edge: 21 / 640, variance: 0.402, std_dev: 0.634, hit_frequency: 1 },
      { mode: "MEDIUM", theoretical_rtp: 619 / 640, house_edge: 21 / 640, variance: 1.564, std_dev: 1.251, hit_frequency: 186 / 256 },
      { mode: "HIGH", theoretical_rtp: 619 / 640, house_edge: 21 / 640, variance: 6.412, std_dev: 2.532, hit_frequency: 186 / 256 },
    ],
  },
  {
    id: "limbo",
    version: "v1.0.0",
    name: "Multiplicador Alvo Experimental",
    description: "Espaço uniforme discreto em {0..9999} com projeção Pareto discreta de 1,00x até 9.600,00x.",
    outcome_space_size: 10000,
    distribution_summary: "Uniforme discreta em {0..9999} com mapeamento exato floor(960000/(roll+1))",
    default_mode: "TARGET_2X",
    spec_digest: "b145a7f3886c07df0c7fba3e4093c64bbbf33c88a3d6b49f3ef56c5ba0af79cb",
    paytable: [
      { rule_id: "TARGET_2X", description: "Resultado >= 2,00x", probability_num: 4800, probability_den: 10000, multiplier_num: 200, multiplier_den: 100 },
      { rule_id: "TARGET_4X", description: "Resultado >= 4,00x", probability_num: 2400, probability_den: 10000, multiplier_num: 400, multiplier_den: 100 },
      { rule_id: "TARGET_10X", description: "Resultado >= 10,00x", probability_num: 960, probability_den: 10000, multiplier_num: 1000, multiplier_den: 100 },
      { rule_id: "TARGET_25X", description: "Resultado >= 25,00x", probability_num: 384, probability_den: 10000, multiplier_num: 2500, multiplier_den: 100 },
      { rule_id: "TARGET_100X", description: "Resultado >= 100,00x", probability_num: 96, probability_den: 10000, multiplier_num: 10000, multiplier_den: 100 },
    ],
    modes: [
      { mode: "TARGET_2X", theoretical_rtp: 0.96, house_edge: 0.04, variance: 0.9984, std_dev: 0.9992, hit_frequency: 0.48 },
      { mode: "TARGET_4X", theoretical_rtp: 0.96, house_edge: 0.04, variance: 2.9184, std_dev: 1.7083, hit_frequency: 0.24 },
      { mode: "TARGET_10X", theoretical_rtp: 0.96, house_edge: 0.04, variance: 8.6784, std_dev: 2.9459, hit_frequency: 0.096 },
      { mode: "TARGET_25X", theoretical_rtp: 0.96, house_edge: 0.04, variance: 23.0784, std_dev: 4.804, hit_frequency: 0.0384 },
      { mode: "TARGET_100X", theoretical_rtp: 0.96, house_edge: 0.04, variance: 95.0784, std_dev: 9.7508, hit_frequency: 0.0096 },
    ],
  },
];
