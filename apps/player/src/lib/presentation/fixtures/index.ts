import coinflipLoss from "./coinflip-loss.fixture.json";
import coinflipWin from "./coinflip-win.fixture.json";
import diceExactWin from "./dice-exact-win.fixture.json";
import diceHighLoss from "./dice-high-loss.fixture.json";
import rouletteRedWin from "./roulette-red-win.fixture.json";
import rouletteZeroLoss from "./roulette-zero-loss.fixture.json";
import slotsDoubleCherryWin from "./slots-double-cherry-win.fixture.json";
import slotsNoWinLoss from "./slots-no-win-loss.fixture.json";
import type { DataSourceTag, EventBookV1, PresentationModelId } from "../event-book-types";

export const DATA_SOURCE: DataSourceTag = "SYNTHETIC_FIXTURE";

export interface SyntheticFixtureEntry {
  id: string;
  label: string;
  description: string;
  dataSource: DataSourceTag;
  book: EventBookV1;
}

export const SYNTHETIC_FIXTURES_BY_MODEL: Record<PresentationModelId, readonly SyntheticFixtureEntry[]> = {
  roulette_eu: [
    { id: "roulette-red-win", label: "Casa 19 Vermelho (RED)", description: "Condição atendida no modo RED (2/1)", dataSource: DATA_SOURCE, book: rouletteRedWin as unknown as EventBookV1 },
    { id: "roulette-zero-loss", label: "Casa 0 Verde (EVEN)", description: "Zero não pontua no modo EVEN (0/1)", dataSource: DATA_SOURCE, book: rouletteZeroLoss as unknown as EventBookV1 },
  ],
  slots_3x1: [
    { id: "slots-double-cherry-win", label: "CHERRY | LEMON | CHERRY", description: "Combinação DOUBLE_CHERRY (5/4)", dataSource: DATA_SOURCE, book: slotsDoubleCherryWin as unknown as EventBookV1 },
    { id: "slots-no-win-loss", label: "LEMON | BAR | BELL", description: "Sem combinação premiada (0/1)", dataSource: DATA_SOURCE, book: slotsNoWinLoss as unknown as EventBookV1 },
  ],
  dice: [
    { id: "dice-exact-win", label: "Face 6 (EXACT 6)", description: "Correspondência exata na face 6 (144/25)", dataSource: DATA_SOURCE, book: diceExactWin as unknown as EventBookV1 },
    { id: "dice-high-loss", label: "Face 2 (HIGH 4–6)", description: "Face 2 abaixo do intervalo HIGH (0/1)", dataSource: DATA_SOURCE, book: diceHighLoss as unknown as EventBookV1 },
  ],
  coinflip: [
    { id: "coinflip-win", label: "Resultado CARA (CARA)", description: "Correspondência binária CARA (49/25)", dataSource: DATA_SOURCE, book: coinflipWin as unknown as EventBookV1 },
    { id: "coinflip-loss", label: "Resultado COROA (CARA)", description: "Divergência binária COROA (0/1)", dataSource: DATA_SOURCE, book: coinflipLoss as unknown as EventBookV1 },
  ],
};

export const ALL_SYNTHETIC_FIXTURES: readonly SyntheticFixtureEntry[] = Object.values(
  SYNTHETIC_FIXTURES_BY_MODEL,
).flat();

export function getFixturesForModel(modelId: PresentationModelId): readonly SyntheticFixtureEntry[] {
  return SYNTHETIC_FIXTURES_BY_MODEL[modelId];
}

export function getDefaultFixture(modelId: PresentationModelId): SyntheticFixtureEntry {
  return SYNTHETIC_FIXTURES_BY_MODEL[modelId][0]!;
}
