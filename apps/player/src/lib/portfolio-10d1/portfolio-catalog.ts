export type PortfolioCategory = "all" | "mesa" | "cilindros" | "rapidos" | "roda";

export interface PortfolioGameEntry {
  readonly slug: "roulette" | "slots" | "dice" | "coinflip" | "mines" | "wheel" | "crash" | "jackpot";
  readonly title: string;
  readonly subtitle: string;
  readonly category: Exclude<PortfolioCategory, "all">;
  readonly kind: "IMPLEMENTED" | "VISUAL_DEMO";
  readonly kindBadge: "Modelo V1" | "Demo Visual";
  readonly href: `/mobile-shell-preview/portfolio/${string}`;
  readonly imageSrc: string;
  readonly avifSrcSet: string;
  readonly webpSrcSet: string;
  readonly imageAlt: string;
}

export const PORTFOLIO_CATEGORIES: ReadonlyArray<{ key: PortfolioCategory; label: string }> = [
  { key: "all", label: "Todos (8)" },
  { key: "mesa", label: "Mesa & Dados" },
  { key: "cilindros", label: "Cilindros" },
  { key: "rapidos", label: "Tabuleiro & Curva" },
  { key: "roda", label: "Rodas & Seleção" },
];

export const PORTFOLIO_8_GAMES: readonly PortfolioGameEntry[] = [
  {
    slug: "roulette",
    title: "Roleta Europeia",
    subtitle: "37 casas · Palco V1",
    category: "mesa",
    kind: "IMPLEMENTED",
    kindBadge: "Modelo V1",
    href: "/mobile-shell-preview/portfolio/roulette",
    imageSrc: "/art/emerald/model-roulette.jpg",
    avifSrcSet: "/art/emerald/opt/model-roulette-480.avif 480w, /art/emerald/opt/model-roulette-768.avif 768w",
    webpSrcSet: "/art/emerald/opt/model-roulette-480.webp 480w, /art/emerald/opt/model-roulette-768.webp 768w",
    imageAlt: "Ilustração 3D da Roleta Europeia em nogueira e latão",
  },
  {
    slug: "slots",
    title: "Cilindros 3×1",
    subtitle: "3 rolos · Atlas 2.5D",
    category: "cilindros",
    kind: "IMPLEMENTED",
    kindBadge: "Modelo V1",
    href: "/mobile-shell-preview/portfolio/slots",
    imageSrc: "/art/emerald/model-slots.jpg",
    avifSrcSet: "/art/emerald/opt/model-slots-480.avif 480w, /art/emerald/opt/model-slots-768.avif 768w",
    webpSrcSet: "/art/emerald/opt/model-slots-480.webp 480w, /art/emerald/opt/model-slots-768.webp 768w",
    imageAlt: "Ilustração 3D de máquina mecânica de três cilindros esmeralda",
  },
  {
    slug: "dice",
    title: "Dado D6",
    subtitle: "6 faces · Palco V1",
    category: "mesa",
    kind: "IMPLEMENTED",
    kindBadge: "Modelo V1",
    href: "/mobile-shell-preview/portfolio/dice",
    imageSrc: "/art/emerald/model-dice.jpg",
    avifSrcSet: "/art/emerald/opt/model-dice-480.avif 480w, /art/emerald/opt/model-dice-768.avif 768w",
    webpSrcSet: "/art/emerald/opt/model-dice-480.webp 480w, /art/emerald/opt/model-dice-768.webp 768w",
    imageAlt: "Ilustração 3D de dados em obsidiana e cristal esmeralda",
  },
  {
    slug: "coinflip",
    title: "Cara ou Coroa",
    subtitle: "Binomial · Moeda 3D",
    category: "mesa",
    kind: "IMPLEMENTED",
    kindBadge: "Modelo V1",
    href: "/mobile-shell-preview/portfolio/coinflip",
    imageSrc: "/art/emerald/model-coin.jpg",
    avifSrcSet: "/art/emerald/opt/model-coin-480.avif 480w, /art/emerald/opt/model-coin-768.avif 768w",
    webpSrcSet: "/art/emerald/opt/model-coin-480.webp 480w, /art/emerald/opt/model-coin-768.webp 768w",
    imageAlt: "Ilustração 3D de moeda cerimonial em ouro escovado e grafite",
  },
  {
    slug: "mines",
    title: "Mines Esmeralda",
    subtitle: "Grade 5×5 interativa",
    category: "rapidos",
    kind: "VISUAL_DEMO",
    kindBadge: "Demo Visual",
    href: "/mobile-shell-preview/portfolio/mines",
    imageSrc: "/art/emerald/portfolio/card-mines.jpg",
    avifSrcSet: "/art/emerald/portfolio/opt/card-mines-480.avif 480w, /art/emerald/portfolio/opt/card-mines-768.avif 768w",
    webpSrcSet: "/art/emerald/portfolio/opt/card-mines-480.webp 480w, /art/emerald/portfolio/opt/card-mines-768.webp 768w",
    imageAlt: "Ilustração 3D de tabuleiro isométrico esmeralda com gemas e esfera dourada",
  },
  {
    slug: "wheel",
    title: "Roda Esmeralda",
    subtitle: "12 setores · Giro suave",
    category: "roda",
    kind: "VISUAL_DEMO",
    kindBadge: "Demo Visual",
    href: "/mobile-shell-preview/portfolio/wheel",
    imageSrc: "/art/emerald/portfolio/card-wheel.jpg",
    avifSrcSet: "/art/emerald/portfolio/opt/card-wheel-480.avif 480w, /art/emerald/portfolio/opt/card-wheel-768.avif 768w",
    webpSrcSet: "/art/emerald/portfolio/opt/card-wheel-480.webp 480w, /art/emerald/portfolio/opt/card-wheel-768.webp 768w",
    imageAlt: "Ilustração 3D de roda mecânica em nogueira, esmeralda e ouro",
  },
  {
    slug: "crash",
    title: "Trajetória Crash",
    subtitle: "Curva · Parada fixa",
    category: "rapidos",
    kind: "VISUAL_DEMO",
    kindBadge: "Demo Visual",
    href: "/mobile-shell-preview/portfolio/crash",
    imageSrc: "/art/emerald/portfolio/card-crash.jpg",
    avifSrcSet: "/art/emerald/portfolio/opt/card-crash-480.avif 480w, /art/emerald/portfolio/opt/card-crash-768.avif 768w",
    webpSrcSet: "/art/emerald/portfolio/opt/card-crash-480.webp 480w, /art/emerald/portfolio/opt/card-crash-768.webp 768w",
    imageAlt: "Ilustração 3D de arco ascendente luminoso esmeralda e ouro sobre vidro escuro",
  },
  {
    slug: "jackpot",
    title: "Anel Jackpot",
    subtitle: "Seleção circular simbólica",
    category: "roda",
    kind: "VISUAL_DEMO",
    kindBadge: "Demo Visual",
    href: "/mobile-shell-preview/portfolio/jackpot",
    imageSrc: "/art/emerald/portfolio/card-jackpot.jpg",
    avifSrcSet: "/art/emerald/portfolio/opt/card-jackpot-480.avif 480w, /art/emerald/portfolio/opt/card-jackpot-768.avif 768w",
    webpSrcSet: "/art/emerald/portfolio/opt/card-jackpot-480.webp 480w, /art/emerald/portfolio/opt/card-jackpot-768.webp 768w",
    imageAlt: "Ilustração 3D de anel prismático segmentado esmeralda, ouro e jade",
  },
];
