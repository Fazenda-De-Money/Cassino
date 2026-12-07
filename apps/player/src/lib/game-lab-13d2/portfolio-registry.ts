export type PortfolioProviderGroup = "PG Soft" | "TaDa Gaming" | "Pragmatic Play" | "Outros";

export type AuditAvailability =
  | "OBSERVED"
  | "DOCUMENTED"
  | "INFERRED"
  | "NOT_OBSERVED"
  | "UNAVAILABLE";

export type AuditLicenseStatus = "LICENSE_AUTHORIZED" | "LICENSE_BLOCKED";

export type PortfolioImplStatus = "IMPLEMENTED_ORIGINAL_DEMO" | "AUDIT_AND_SPEC_ONLY";

export type FortuneDemoSlug = "guardian-lynx" | "obsidian-bull" | "jade-hare";

export interface AuditedGameEntry {
  readonly id: number;
  readonly name: string;
  readonly provider: string;
  readonly providerGroup: PortfolioProviderGroup;
  readonly family: string;
  readonly officialUrl: string;
  readonly availability: AuditAvailability;
  readonly license: AuditLicenseStatus;
  readonly techSummary: string;
  readonly complexity: "Baixa-Media" | "Media" | "Media-Alta" | "Alta";
  readonly implementationStatus: PortfolioImplStatus;
  readonly demoSlug: FortuneDemoSlug | null;
}

type CompactRow = readonly [
  id: number,
  name: string,
  provider: string,
  group: PortfolioProviderGroup,
  family: string,
  url: string,
  avail: AuditAvailability,
  tech: string,
  complexity: AuditedGameEntry["complexity"],
  demoSlug: FortuneDemoSlug | null,
];

const RAW_40: readonly CompactRow[] = [
  [1, "Fortune Tiger", "PG Soft", "PG Soft", "Fortune", "https://www.pgsoft.com/en/games/110/", "OBSERVED", "HTML5 Portrait + 3 prints 13D", "Media", "guardian-lynx"],
  [2, "Fortune Ox", "PG Soft", "PG Soft", "Fortune", "https://www.pgsoft.com/en/games/83/", "DOCUMENTED", "HTML5 Portrait 3-4-3", "Media", "obsidian-bull"],
  [3, "Fortune Rabbit", "PG Soft", "PG Soft", "Fortune", "https://www.pgsoft.com/en/games/129/", "DOCUMENTED", "HTML5 Portrait 3-4-3", "Media", "jade-hare"],
  [4, "Fortune Mouse", "PG Soft", "PG Soft", "Fortune", "https://www.pgsoft.com/en/games/53/", "DOCUMENTED", "HTML5 Portrait 3x3", "Media", null],
  [5, "Fortune Dragon", "PG Soft", "PG Soft", "Fortune", "https://www.pgsoft.com/en/games/149/", "DOCUMENTED", "HTML5 Portrait + Sub-reel", "Alta", null],
  [6, "Fortune Snake", "PG Soft", "PG Soft", "Fortune", "https://www.pgsoft.com/en/games/169/", "DOCUMENTED", "HTML5 Portrait 3-4-3", "Alta", null],
  [7, "Mahjong Ways", "PG Soft", "PG Soft", "Ways", "https://www.pgsoft.com/en/games/50/", "DOCUMENTED", "HTML5 Cascade 5x4", "Alta", null],
  [8, "Mahjong Ways 2", "PG Soft", "PG Soft", "Ways", "https://www.pgsoft.com/en/games/60/", "DOCUMENTED", "HTML5 Cascade 4-5-5-5-4", "Alta", null],
  [9, "Ganesha Gold", "PG Soft", "PG Soft", "Ways", "https://www.pgsoft.com/en/games/33/", "DOCUMENTED", "HTML5 Portrait 5x3", "Media", null],
  [10, "Lucky Neko", "PG Soft", "PG Soft", "Megaways-like", "https://www.pgsoft.com/en/games/78/", "DOCUMENTED", "HTML5 Dinamico + Multiplicador", "Alta", null],
  [11, "Wild Bandito", "PG Soft", "PG Soft", "Cascade", "https://www.pgsoft.com/en/games/92/", "DOCUMENTED", "HTML5 Cascade 5x4", "Alta", null],
  [12, "Wild Bounty Showdown", "PG Soft", "PG Soft", "Cascade", "https://www.pgsoft.com/en/games/122/", "DOCUMENTED", "HTML5 Cascade 6 colunas", "Alta", null],
  [13, "Pinata Wins", "PG Soft", "PG Soft", "Cascade", "https://www.pgsoft.com/en/games/153/", "DOCUMENTED", "HTML5 Portrait 5x3", "Media", null],
  [14, "Fortune Gems", "TaDa Gaming", "TaDa Gaming", "Fortune Gems", "https://tadagaming.com/games", "DOCUMENTED", "HTML5 Portal SPA + 4a coluna", "Media", null],
  [15, "Fortune Gems 2", "TaDa Gaming", "TaDa Gaming", "Fortune Gems", "https://tadagaming.com/games", "DOCUMENTED", "HTML5 Portal SPA + Roda", "Alta", null],
  [16, "Fortune Gems 3", "TaDa Gaming", "TaDa Gaming", "Fortune Gems", "https://tadagaming.com/games", "DOCUMENTED", "HTML5 Portal SPA + Split", "Alta", null],
  [17, "Fortune Gems 500", "TaDa Gaming", "TaDa Gaming", "Fortune Gems", "https://tadagaming.com/games", "DOCUMENTED", "HTML5 Portal SPA + x500", "Alta", null],
  [18, "Lucky Jaguar", "TaDa Gaming", "TaDa Gaming", "Classic 3x3", "https://tadagaming.com/games", "DOCUMENTED", "HTML5 Portal SPA 3x3", "Media", null],
  [19, "Lucky Jaguar 2", "TaDa Gaming", "TaDa Gaming", "Classic 3x3", "https://tadagaming.com/games", "DOCUMENTED", "HTML5 Portal SPA + Lock", "Media", null],
  [20, "Money Coming", "TaDa Gaming", "TaDa Gaming", "Single-Line", "https://tadagaming.com/games", "DOCUMENTED", "HTML5 Rolos 3+1", "Baixa-Media", null],
  [21, "Money Pot", "TaDa Gaming", "TaDa Gaming", "Pot Collector", "https://tadagaming.com/games", "DOCUMENTED", "HTML5 Coletor Topo", "Media", null],
  [22, "Fortune Monkey", "TaDa Gaming", "TaDa Gaming", "Fortune", "https://tadagaming.com/games", "DOCUMENTED", "HTML5 Portal SPA 3x3", "Media", null],
  [23, "Lucky Macaw", "TaDa Gaming", "TaDa Gaming", "Mascot Slot", "https://tadagaming.com/games", "DOCUMENTED", "HTML5 Portal SPA + Mascote", "Media", null],
  [24, "Devil Fire 2", "TaDa Gaming", "TaDa Gaming", "Hold & Win", "https://tadagaming.com/games", "DOCUMENTED", "HTML5 Portal SPA 5x3", "Alta", null],
  [25, "Lucky Jaguar 500", "TaDa Gaming", "TaDa Gaming", "Classic 3x3", "https://tadagaming.com/games", "DOCUMENTED", "HTML5 Portal SPA x500", "Media", null],
  [26, "Gates of Olympus", "Pragmatic Play", "Pragmatic Play", "Tumble Scatter", "https://www.pragmaticplay.com/en/games/gates-of-olympus/", "DOCUMENTED", "HTML5 Tumble 6x5", "Alta", null],
  [27, "Gates of Olympus 1000", "Pragmatic Play", "Pragmatic Play", "Tumble Scatter", "https://www.pragmaticplay.com/en/games/gates-of-olympus-1000/", "DOCUMENTED", "HTML5 Tumble 6x5 x1000", "Alta", null],
  [28, "Sweet Bonanza", "Pragmatic Play", "Pragmatic Play", "Tumble Scatter", "https://www.pragmaticplay.com/en/games/sweet-bonanza-slot/", "DOCUMENTED", "HTML5 Cascade 6x5", "Alta", null],
  [29, "Sweet Bonanza 1000", "Pragmatic Play", "Pragmatic Play", "Tumble Scatter", "https://www.pragmaticplay.com/en/games/sweet-bonanza-1000/", "DOCUMENTED", "HTML5 Cascade 6x5 x1000", "Alta", null],
  [30, "Starlight Princess", "Pragmatic Play", "Pragmatic Play", "Tumble Scatter", "https://www.pragmaticplay.com/en/games/starlight-princess/", "DOCUMENTED", "HTML5 Tumble + Mascote", "Alta", null],
  [31, "Sugar Rush", "Pragmatic Play", "Pragmatic Play", "Cluster Grid", "https://www.pragmaticplay.com/en/games/sugar-rush/", "DOCUMENTED", "HTML5 Cluster 7x7", "Alta", null],
  [32, "Big Bass Bonanza", "Pragmatic Play / Reel Kingdom", "Pragmatic Play", "Line Slot", "https://www.pragmaticplay.com/en/games/big-bass-bonanza/", "DOCUMENTED", "HTML5 5x3 10 linhas", "Media", null],
  [33, "The Dog House", "Pragmatic Play", "Pragmatic Play", "Line Slot", "https://www.pragmaticplay.com/en/games/the-dog-house-slot/", "DOCUMENTED", "HTML5 5x3 Sticky Wild", "Media", null],
  [34, "Wolf Gold", "Pragmatic Play", "Pragmatic Play", "Hold & Spin", "https://www.pragmaticplay.com/en/games/wolf-gold-slot/", "DOCUMENTED", "HTML5 5x3 3 Tiers", "Media", null],
  [35, "Aviator", "Spribe", "Outros", "Crash Curve", "https://spribe.co/games/aviator", "DOCUMENTED", "Canvas 2D Curva Live", "Media", null],
  [36, "Plinko", "BGaming", "Outros", "Plinko Physics", "https://bgaming.com/games/plinko", "DOCUMENTED", "Canvas 2D Fisica Pinos", "Media", null],
  [37, "Wanted Dead or a Wild", "Hacksaw Gaming", "Outros", "Line + DuelReels", "https://www.hacksawgaming.com/games/wanted-dead-or-a-wild", "DOCUMENTED", "HTML5 5x5 DuelReels", "Alta", null],
  [38, "Le Bandit", "Hacksaw Gaming", "Outros", "Cluster Grid", "https://www.hacksawgaming.com/games/le-bandit", "DOCUMENTED", "HTML5 Cluster 6x5", "Alta", null],
  [39, "Book of Dead", "Play'n GO", "Outros", "Classic 5x3 Book", "https://www.playngo.com/games/book-of-dead", "DOCUMENTED", "HTML5 5x3 Expansao", "Media", null],
  [40, "Starburst", "NetEnt", "Outros", "Win Both Ways", "https://netent.com/games/starburst", "DOCUMENTED", "HTML5 5x3 Both Ways", "Media", null],
];

export const AUDITED_PORTFOLIO_40: readonly AuditedGameEntry[] = RAW_40.map(
  ([id, name, provider, providerGroup, family, officialUrl, availability, techSummary, complexity, demoSlug]) => ({
    id,
    name,
    provider,
    providerGroup,
    family,
    officialUrl,
    availability,
    license: "LICENSE_BLOCKED",
    techSummary,
    complexity,
    implementationStatus: demoSlug ? "IMPLEMENTED_ORIGINAL_DEMO" : "AUDIT_AND_SPEC_ONLY",
    demoSlug,
  }),
);
