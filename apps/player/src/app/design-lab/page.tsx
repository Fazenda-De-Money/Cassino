import Link from "next/link";
import { DeviceViewer } from "@/design-lab/DeviceViewer";
import { LAB_PROPOSALS } from "@/design-lab/data";

const SCREENS = [
  ["Home", ""], ["Menu aberto", "?estado=menu-aberto"], ["Menu recolhido", "?estado=menu-recolhido"],
  ["Catálogo", "/catalogo"], ["Categorias", "/catalogo?cat=slots"], ["Busca", "?estado=busca"],
  ["Favoritos", "/favoritos"], ["Perfil", "?estado=perfil"], ["Configurações", "/conta?secao=preferencias"],
  ["Notificações", "?estado=notificacoes"], ["Login", "/acesso?etapa=entrar"], ["Cadastro", "/acesso?etapa=cadastro"],
  ["Suporte", "/suporte"],
] as const;

export default async function DesignLabHub({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const { ver } = await searchParams;
  const pick = LAB_PROPOSALS.find((p) => p.slug === ver);
  const src = ver === "current" ? "/" : pick ? `/design-lab/${pick.slug}` : null;
  return (
    <div className="hub">
      <header className="hub-head">
        <p className="hub-env">Homologação privada · protótipos com dados sintéticos · nenhuma proposta substitui o frontend oficial</p>
        <h1>Design Lab — Esmeralda Bet</h1>
        <p className="hub-lead">Três direções navegáveis para avaliação do proprietário. Status: aguardando aprovação.</p>
      </header>
      <ul className="hub-cards">
        <li>
          <Link href="/design-lab?ver=current" className="hub-card" aria-current={ver === "current" ? "true" : undefined}>
            <strong>Player oficial</strong><span>Rotas reais já no design canônico (proposta A).</span>
          </Link>
          <div className="hub-shortcuts"><Link href="/design-lab/current">Abrir interface atual</Link> <Link href="/design-lab/preloader">Preloader da ficha (experimento)</Link> <Link href="/design-lab/carteira">Carteira — estados</Link> <Link href="/">Player canônico</Link></div>
        </li>
        {LAB_PROPOSALS.map((p, i) => (
          <li key={p.key}>
            <Link href={`/design-lab?ver=${p.slug}`} className="hub-card" aria-current={ver === p.slug ? "true" : undefined}>
              <strong>Proposta {String.fromCharCode(65 + i)} · {p.name}</strong><span>{p.summary}</span>
            </Link>
            <div className="hub-shortcuts">
              {SCREENS.map(([label, path]) => <Link key={label} href={`/design-lab/${p.slug}${path}`}>{label}</Link>)}
            </div>
          </li>
        ))}
      </ul>
      {src ? <DeviceViewer src={src} title={pick ? `Proposta ${pick.name}` : "Interface atual"} /> : <p className="hub-pick">Escolha uma versão acima para comparar em Desktop, Tablet e Mobile.</p>}
    </div>
  );
}
