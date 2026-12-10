"use client";

import { usePathname, useSearchParams } from "next/navigation";
import {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { LAB_PROPOSALS, gameById, type LabGame, type LabProposal } from "./data";
import { screenFromPath } from "./shared/nav";
import { useUiStore } from "@/stores/ui-store";

type Overlay = null | "drawer" | "search" | "notifications" | "profile";

interface LabState {
  proposal: LabProposal;
  /** true = Player oficial (rotas reais, sessão real); false = laboratório com fixtures. */
  canonical: boolean;
  base: string;
  screen: string;
  activeCat: string | null;
  activeSection: string | null;
  queryString: string;
  favorites: string[];
  recents: string[];
  toggleFavorite: (id: string) => boolean;
  isFavorite: (id: string) => boolean;
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
  overlay: Overlay;
  setOverlay: (o: Overlay) => void;
  toggleOverlay: (o: Exclude<Overlay, null>) => void;
  selected: LabGame | null;
  openGame: (g: LabGame) => void;
  closeGame: () => void;
  toast: string | null;
  notify: (msg: string) => void;
}

const Ctx = createContext<LabState | null>(null);

function readList(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string" && !!gameById(v)) : [];
  } catch {
    return [];
  }
}

/** Estados demonstráveis por URL: ?estado=menu-aberto | menu-recolhido | busca | notificacoes | perfil */
const STATE_PARAM: Record<string, Overlay | "collapsed"> = {
  "menu-aberto": "drawer",
  "menu-recolhido": "collapsed",
  busca: "search",
  notificacoes: "notifications",
  perfil: "profile",
};

interface UrlSnapshot {
  cat: string | null;
  section: string | null;
  estado: string | null;
  query: string;
}

/** Ponte isolada para useSearchParams() sem causar bailout de SSR no Shell nem nas páginas. */
function LabUrlSync({ onSync }: { onSync: (snap: UrlSnapshot) => void }) {
  const params = useSearchParams();
  const cat = params.get("cat");
  const section = params.get("secao");
  const estado = params.get("estado");
  const query = params.toString();

  useEffect(() => {
    onSync({ cat, section, estado, query });
  }, [cat, section, estado, query, onSync]);

  return null;
}

export function LabProvider({
  proposal,
  canonical = false,
  initialCat = null,
  children,
}: {
  proposal: LabProposal;
  canonical?: boolean;
  initialCat?: string | null;
  children: ReactNode;
}) {
  const slug = LAB_PROPOSALS.find((p) => p.key === proposal)!.slug;
  const base = canonical ? "" : `/design-lab/${slug}`;
  const pathname = usePathname();
  const screen = canonical ? screenFromPath(pathname) : (pathname.slice(base.length).replace(/^\//, "").split("/")[0] ?? "");
  const [urlSnap, setUrlSnap] = useState<UrlSnapshot>({
    cat: initialCat,
    section: null,
    estado: null,
    query: initialCat ? `cat=${encodeURIComponent(initialCat)}` : "",
  });

  const [labFavorites, setFavorites] = useState<string[]>([]);
  const [labRecents, setRecents] = useState<string[]>([]);
  // No Player oficial, favoritos e recentes vêm do store persistido já existente (fonte única).
  const storeFavorites = useUiStore((st) => st.favoriteIds);
  const storeRecents = useUiStore((st) => st.recentGameIds);
  const storeToggleFavorite = useUiStore((st) => st.toggleFavorite);
  const storeRecordRecent = useUiStore((st) => st.recordRecentGame);
  const favorites = useMemo(() => (canonical ? storeFavorites.filter((id) => !!gameById(id)) : labFavorites), [canonical, storeFavorites, labFavorites]);
  const recents = useMemo(() => (canonical ? storeRecents.filter((id) => !!gameById(id)) : labRecents), [canonical, storeRecents, labRecents]);

  const [collapsed, setCollapsedState] = useState(false);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [selected, setSelected] = useState<LabGame | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    // Sincroniza com localStorage (sistema externo) só após a hidratação, evitando divergência SSR.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFavorites(readList("lab:favorites"));
    setRecents(readList("lab:recents"));
    if (new URLSearchParams(window.location.search).get("estado") !== "menu-recolhido") {
      setCollapsedState(window.localStorage.getItem(`lab:${proposal}:collapsed`) === "1");
    }
  }, [proposal]);

  useEffect(() => {
    // Fecha overlays de navegação quando o usuário troca de rota client-side.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOverlay((cur) => (cur === "drawer" || cur === "profile" || cur === "notifications" ? null : cur));
  }, [pathname]);

  const handleUrlSync = useCallback((snap: UrlSnapshot) => {
    setUrlSnap(snap);
    const s = STATE_PARAM[snap.estado ?? ""];
    if (s === "collapsed") setCollapsedState(true);
    else if (s) setOverlay(s);
  }, []);

  useEffect(() => {
    if (!overlay && !selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (selected) setSelected(null);
      else setOverlay(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [overlay, selected]);

  const toggleFavorite = useCallback((id: string) => {
    if (canonical) {
      const added = !useUiStore.getState().favoriteIds.includes(id);
      storeToggleFavorite(id);
      return added;
    }
    let added = false;
    setFavorites((prev) => {
      added = !prev.includes(id);
      const next = added ? [id, ...prev] : prev.filter((f) => f !== id);
      window.localStorage.setItem("lab:favorites", JSON.stringify(next));
      return next;
    });
    return added;
  }, [canonical, storeToggleFavorite]);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 2400);
  }, []);

  const openGame = useCallback((g: LabGame) => {
    setSelected(g);
    if (canonical) {
      storeRecordRecent(g.id);
      return;
    }
    setRecents((prev) => {
      const next = [g.id, ...prev.filter((r) => r !== g.id)].slice(0, 8);
      window.localStorage.setItem("lab:recents", JSON.stringify(next));
      return next;
    });
  }, [canonical, storeRecordRecent]);

  const value = useMemo<LabState>(
    () => ({
      proposal,
      canonical,
      base,
      screen,
      activeCat: urlSnap.cat,
      activeSection: urlSnap.section,
      queryString: urlSnap.query,
      favorites,
      recents,
      toggleFavorite,
      isFavorite: (id) => favorites.includes(id),
      collapsed,
      setCollapsed: (v) => {
        setCollapsedState(v);
        window.localStorage.setItem(`lab:${proposal}:collapsed`, v ? "1" : "0");
      },
      overlay,
      setOverlay,
      toggleOverlay: (o) => setOverlay((cur) => (cur === o ? null : o)),
      selected,
      openGame,
      closeGame: () => setSelected(null),
      toast,
      notify,
    }),
    [proposal, canonical, base, screen, urlSnap.cat, urlSnap.section, urlSnap.query, favorites, recents, toggleFavorite, collapsed, overlay, selected, openGame, toast, notify],
  );

  return (
    <Ctx.Provider value={value}>
      <Suspense fallback={null}>
        <LabUrlSync onSync={handleUrlSync} />
      </Suspense>
      {children}
    </Ctx.Provider>
  );
}

export function useLab(): LabState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useLab fora do LabProvider");
  return v;
}
