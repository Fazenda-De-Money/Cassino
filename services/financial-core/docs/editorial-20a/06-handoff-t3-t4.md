# 06 — Handoff Técnico para Terminal 3 (Player) e Terminal 4 (Arte & Renderização)

> Escopo: transição da prova local `editorial-gallery-20a/` para integração futura no Player canônico (`T3`) e validação artística (`T4`), preservando integralmente PostgreSQL 17, PAM, RBAC, `CATALOG_V1`, ledger e RNG.

---

## 1. Pacote Entregue no Terminal 1 (`editorial-gallery-20a/`)

- **Preview executável local:** `editorial-gallery-20a/server.mjs` (`127.0.0.1:4120`), controlável via `start-preview.sh` e `stop-preview.sh`.
- **Derivados WebP + Brand:** `editorial-gallery-20a/public/art/catalog/<slug>/` (`240`, `480`, `768` px), `editorial-gallery-20a/public/art/editorial/home/hero-{desktop,mobile}-*.webp` e `editorial-gallery-20a/public/art/brand/logo_{simbolo,principal}.svg`.
- **Manifestos e registros:** `editorial-gallery-20a/asset-manifest.json` (`18` assets com SHA-256 + `2` referências arquivadas fora do runtime) e `editorial-gallery-20a/public/data/catalog-registry.json` (`15` títulos ativos + `1` bloqueado conceitual).

---

## 2. Instruções para Terminal 3 (Player Canônico / Next.js)

1. **Não regredir Missão 19C:** manter arquitetura de rotas de conta (`/account/*`), PAM (`HttpOnly`, CSRF, MFA) e contratos de `CATALOG_V1`.
2. **Copiar apenas derivados aprovados:** levar `editorial-gallery-20a/public/art/{catalog,editorial,brand}` para `apps/player/public/art/`. **Proibido** levar os PNGs de referência (`hero-desktop-ref`, `hero-mobile-ref`) para produção.
3. **Adotar contratos visuais de `tokens.css` e `styles.css`:**
   - Exibir as **5 capas ativas fornecidas** (`touro-obsidiana`, `lebre-de-jade`, `guardiao-lynx`, `roleta`, `dados`) em `4:5` com `object-fit: contain`, fundo `#0B1411`, borda `1px solid #315748`, `border-radius: 12px`, **sem repetir título HTML sobre/abaixo da arte** (manter `<span class="sr-only">`).
   - Botão de favorito independente (`44×44`, `aria-pressed`, `stopPropagation()`, rollback em erro).
   - Em `390×844`: manter Destaques em `3` colunas com a primeira linha iniciando `<= 490 px`; catálogo em `2` colunas; ocultar barra inferior nos palcos `/demos/*` e `/simulation/*` mantendo retorno explícito.
4. **Manter `Dragão de Jade` fora do catálogo público:** não criar rota ou card enquanto `Fortune Dragon` permanecer com `demoSlug: null`.
5. **Diagnósticos internos:** manter `/diagnostics` e `/art-audit` apenas em área restrita de homologação/admin.

---

## 3. Checklist para Terminal 4 (Arte e Alinhamento de Personagens)

| Título | Ação solicitada ao T4 | Status atual |
| --- | --- | --- |
| `touro-obsidiana` | Nenhuma mudança urgente; correspondência visual `ALTA` confirmada com `obsidian-bull-13d3`. | `APROVADO` |
| `lebre-de-jade` | Decidir alinhamento entre capa realista fornecida (lebre branca em traje jade/vermelho/ouro) e mascote vetorial dourada `14D.4`. | `REVISAO_ESTILISTICA` |
| `guardiao-lynx` | Decidir alinhamento entre felino realista da capa e rig estilizado `14D.3`. | `REVISAO_ESTILISTICA` |
| `dragao-de-jade` | Definir se haverá implementação real de palco/jogo; até validação completa, permanece `CONCEPTUAL_PENDING_T4`. | `BLOQUEADO` |
| `10` jogos sem capa exclusiva | Opcionalmente gerar capas `4:5` limpas (sem texto na imagem) usando `docs/editorial-20a/05-art-prompts-catalog.md`. | `PENDENTE_OPCIONAL` |
