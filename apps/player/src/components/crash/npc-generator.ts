/**
 * Gerador combinatório de +26.000 nomes mascarados brasileiros únicos
 * e apostas variadas (valores inteiros e decimais "quebrados" em FCRED).
 */

export interface SimulatedNpcBet {
  id: string;
  name: string;
  stakeMinor: number;
  targetCashoutX100: number;
  cashedOutX100: number | null;
  isRealPlayer?: boolean;
}

const FIRST_NAMES = [
  "Lucas", "Rafael", "Ana", "Guilherme", "Pedro", "Mariana", "Bruno", "Vitória",
  "Thiago", "Camila", "Matheus", "Júlia", "Felipe", "Larissa", "Gabriel", "Beatriz",
  "Gustavo", "Letícia", "Daniel", "Amanda", "Rodrigo", "Fernanda", "Vinícius", "Carolina",
  "Leonardo", "Isabela", "Eduardo", "Gabriela", "Diego", "Patrícia", "Caio", "Juliana",
  "Henrique", "Bianca", "André", "Natália", "Renato", "Aline", "Fábio", "Bruna",
  "Marcelo", "Tatiana", "Igor", "Vanessa", "Danilo", "Priscila", "Murilo", "Raquel",
  "Vitor", "Luana", "Samuel", "Clara", "Davi", "Helena", "Enzo", "Sophia",
  "Arthur", "Alice", "Heitor", "Laura", "Bernardo", "Valentina", "Miguel", "Heloísa",
  "Lucca", "Lorena", "Cauã", "Lívia", "Breno", "Yasmin", "Otávio", "Nicole",
  "Erick", "Melissa", "Ruan", "Isadora", "Yuri", "Eduarda", "César", "Giovanna",
  "Paulo", "Carla", "Marcos", "Renata", "Sérgio", "Débora", "Ricardo", "Simone",
  "Alexandre", "Mônica", "Adriano", "Cláudia", "Leandro", "Sabrina", "Willian", "Tais",
  "Jonathan", "Bárbara", "Everton", "Érica", "Wesley", "Elaine", "Douglas", "Cíntia",
] as const;

const SURNAME_PREFIXES = [
  "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M",
  "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z",
  "Al", "Ba", "Ca", "Co", "Da", "Fe", "Go", "Li", "Ma", "Me", "Mo",
  "No", "Ol", "Pa", "Pe", "Pi", "Ra", "Re", "Ro", "Sa", "Si", "So", "Te", "Vi",
] as const;

const SUFFIX_TAGS = ["", "1", "2", "3", "7", "9", "_", "Br", "Sp", "Rj"] as const;

/** Capacidade combinatória: 104 × 50 × 10 = 52.000 nomes mascarados únicos. */
export const UNIQUE_NAME_CAPACITY =
  FIRST_NAMES.length * SURNAME_PREFIXES.length * SUFFIX_TAGS.length;

export function randomBrokenStakeMinor(): number {
  const tier = Math.random();
  if (tier < 0.42) {
    // Apostas baixas quebradas: 0,50 a 9,90 FCRED
    const steps = [50, 75, 100, 125, 150, 180, 200, 250, 275, 320, 350, 420, 480, 500, 650, 725, 850, 990];
    return steps[Math.floor(Math.random() * steps.length)]!;
  }
  if (tier < 0.78) {
    // Apostas médias quebradas: 10,00 a 49,90 FCRED
    const base = 10 + Math.floor(Math.random() * 40);
    const cents = [0, 20, 25, 40, 50, 75, 80, 90][Math.floor(Math.random() * 8)]!;
    return base * 100 + cents;
  }
  if (tier < 0.94) {
    // Apostas altas: 50,00 a 149,50 FCRED
    const base = 50 + Math.floor(Math.random() * 100);
    const cents = [0, 0, 50, 25, 75][Math.floor(Math.random() * 5)]!;
    return base * 100 + cents;
  }
  // High rollers: 150,00 a 250,00 FCRED
  const base = 150 + Math.floor(Math.random() * 101);
  const cents = base === 250 ? 0 : [0, 50][Math.floor(Math.random() * 2)]!;
  return base * 100 + cents;
}

/**
 * Distribuição realista de multiplicador alvo:
 * - 55%: 1.12x a 2.50x
 * - 30%: 2.51x a 6.00x
 * - 15%: 6.01x a 50.00x
 */
function randomTargetMultiplierX100(): number {
  const r = Math.random();
  if (r < 0.55) {
    return Math.round(112 + Math.random() * 138);
  }
  if (r < 0.85) {
    return Math.round(251 + Math.random() * 349);
  }
  // Cauda longa exponencial entre 6.01x e 50.00x
  const tail = Math.pow(Math.random(), 1.8);
  return Math.round(601 + tail * 4399);
}

/**
 * Calcula o teto aleatório de NPCs ganhadores para uma rodada:
 * SEMPRE abaixo de 35% (entre 8% e 33% do total), variando a cada rodada.
 */
export function drawMaxNpcWinners(totalNpcs: number): number {
  if (totalNpcs <= 0) return 0;
  const pct = 0.08 + Math.random() * 0.25; // 8%..33% (estritamente < 35%)
  const hardCap = Math.floor(totalNpcs * 0.34);
  return Math.min(hardCap, Math.max(1, Math.floor(totalNpcs * pct)));
}

export function toBrokenInt(value: number, min: number, max: number): number {
  let n = Math.max(min, Math.min(max, Math.round(value)));
  if (n % 10 === 0) n = n + 3 <= max ? n + 3 : n - 3;
  if (n % 5 === 0) n = n + 2 <= max ? n + 2 : n - 2;
  return n;
}

/** Gera um número inicial orgânico (quebrado, entre 151 e 269) de pessoas no lobby. */
export function drawInitialLobbyOnline(): number {
  return toBrokenInt(151 + Math.floor(Math.random() * 119), 151, 269);
}

/** Aplica variação orgânica (entradas/saídas reais do lobby entre 151 e 269, nunca redondo). */
export function driftLobbyOnline(current: number): number {
  const delta = Math.floor((Math.random() - 0.5) * 34); // -17..+16
  const extra = Math.random() < 0.2 ? (Math.random() < 0.5 ? -13 : 11) : 0;
  return toBrokenInt(current + delta + extra, 151, 269);
}

export function generateRandomMaskedName(): string {
  const f = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)]!;
  const s = SURNAME_PREFIXES[Math.floor(Math.random() * SURNAME_PREFIXES.length)]!;
  const t = SUFFIX_TAGS[Math.floor(Math.random() * SUFFIX_TAGS.length)]!;
  return `${f}${s}${t}***`;
}

/** Gera um lote completo (50 a 120 NPCs) com nomes garantidamente únicos na rodada. */
export function generateRoundNpcPool(roundSeed: number): SimulatedNpcBet[] {
  const targetCount = 50 + Math.floor(Math.random() * 71); // 50..120
  const usedNames = new Set<string>();
  const pool: SimulatedNpcBet[] = [];

  let guard = 0;
  while (pool.length < targetCount && guard < targetCount * 4) {
    guard += 1;
    const f = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)]!;
    const s = SURNAME_PREFIXES[Math.floor(Math.random() * SURNAME_PREFIXES.length)]!;
    const t = SUFFIX_TAGS[Math.floor(Math.random() * SUFFIX_TAGS.length)]!;
    const masked = `${f}${s}${t}***`;
    if (usedNames.has(masked)) continue;
    usedNames.add(masked);

    pool.push({
      id: `npc-${roundSeed}-${pool.length}`,
      name: masked,
      stakeMinor: randomBrokenStakeMinor(),
      targetCashoutX100: randomTargetMultiplierX100(),
      cashedOutX100: null,
    });
  }
  return pool;
}
