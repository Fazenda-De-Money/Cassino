# 03 — Contratos de Navegação, Menus e Botões (Missão 20A)

> Todos os botões, links, campos e drawers possuem rota real ou ação verificável, retorno visual acessível e zero controles decorativos inertes.

---

## 1. Menus Desktop e Mobile

- **Desktop (`>= 768 px`):** barra horizontal única (`64–68 px`) dentro do container máximo (`1440 px`), contendo: logo Esmeralda Bet (`/`), navegação principal (`Início`, `Jogos`, `Categorias`, `Favoritos`), campo de busca global, botão de Notificações e menu/botão `Minha conta`. Zero sidebar fixa.
- **Mobile (`320–767 px`):**
  - Header superior (`56 px`): botão de Menu lateral (drawer), marca compacta Esmeralda Bet, botão de Busca, botão `Conta`.
  - Navegação inferior fixa (`62 px + env(safe-area-inset-bottom)`): `Início` (`/`), `Jogos` (`/games`), `Favoritos` (`/favorites`), `Conta` (`/account`).
  - Ocultação automática da barra inferior em palcos de demonstração (`/demo/:id`), sempre mantendo botão explícito de retorno no topo (`Voltar`).

---

## 2. Matriz Verificável de Controles e Rotas

| Controle | Ação executada | Estado / Retorno verificável | Destino |
| --- | --- | --- | --- |
| Logo / `Início` | Navega à home e preserva filtros recentes em memória de catálogo | `aria-current="page"` apenas na home; foco no `<main>` | `/` |
| `Jogos` | Abre catálogo completo dos `15` títulos validados | Preserva último filtro/ordenação ao retornar da demo | `/games` |
| `Categorias` (header / chips) | Filtra coleção (`Todos`, `Destaques`, `Slots`, `Mesa`, `Outros`) | `aria-pressed="true"` no chip ativo; sem categorias vazias | `/?category=…` ou `/games?category=…` |
| `Favoritos` | Abre coleção pessoal persistida | Estado vazio com CTA para explorar catálogo | `/favorites` |
| `Minha conta` / Avatar | Abre central editorial de conta ou login sintético se encerrada | Exibe nome sintético ou fluxo de entrada autorizado | `/account` |
| `Busca` (header / catálogo) | Filtra por título, subtítulo e categoria com debounce `200 ms` | Normaliza acentos (`NFD`); botão limpar consulta; `aria-live` | `/games?q=…` |
| `Ordenação` | Alterna `Nome A–Z` (`title_asc`) e `Mais recentes` (`recent_desc`) | Ordenação determinística por `title` ou `addedAt` real | `/games?sort=…` |
| `Ver todos` | Abre catálogo filtrado para a coleção `Destaques` | Mantém contexto de volta e foco no título da seção | `/games?category=destaques` |
| `Explorar jogos` (Hero) | Rola ou navega para o catálogo completo | **Nunca** inicia rodada automática | `/games` |
| `Notificações` | Abre avisos de conta e homologação | Badge visível **somente** quando `unreadCount > 0` | `/account/notifications` |
| `Menu mobile` | Abre drawer secundário (`Início`, `Jogos`, `Favoritos`, `Conta`, `Revisão de Arte`) | `Escape` ou clique no backdrop fecha e restaura foco ao botão | Drawer modal |
| Card de jogo (`<a>`) | Abre tela de demonstração do título | Sem giro automático; mostra botão voltar e metadados reais | `/demo/:id` |
| Botão Favoritar (`<button>`) | Chama `POST /api/favorites` com UI otimista + rollback em erro | `aria-pressed`; `stopPropagation()` impede abrir a demo | Mesmo viewport |
| `Voltar` (na demo) | Retorna à última rota de catálogo | Restaura categoria, busca e posição de scroll salvos | Rota anterior |

---

## 3. Regra de Integridade em Falhas

- Ao simular ou ocorrer erro de rede (`HTTP >= 400`), `Favoritar` e formulários de conta revertem ao estado anterior confirmado e anunciam erro claro na `aria-live="polite"`.
- Acessos diretos a IDs inexistentes ou ao item bloqueado `dragao-de-jade` exibem estado honesto de indisponibilidade (`404` editorial) com retorno seguro a `/games`.
