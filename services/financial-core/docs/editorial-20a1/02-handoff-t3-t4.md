# 02 — Handoff Atualizado 20A.1 para T3 (Navegação/Conta) e T4 (Assets)

> Coordenação: Terminal 1. Nenhuma worktree alheia foi editada.

---

## 1. Handoff para Terminal 3 (Player Canônico — Navegação, Busca & Conta)

1. **Skip link e Focus Trap:** reproduzir `.skip-link` oculta via `left: -9999px; 1px × 1px` restaurada apenas em `:focus, :focus-visible`, e adicionar focus trap `Tab`/`Shift+Tab` + bloqueio de scroll no fundo do drawer mobile (`data-drawer-open="true"`).
2. **Ícones e Barra Inferior:** adotar família SVG única Lucide (`22–24 px` na barra inferior mobile de `64 px + safe-area`, texto `12 px`, reserva inferior `calc(80px + env(safe-area-inset-bottom, 0px))` no `<main>`).
3. **Busca Compartilhada & Aliases:** unificar estado entre busca do header, busca mobile e filtro do catálogo usando normalização `NFD` + aliases documentados (`lince` -> `Guardião Lynx`, `lebre`/`coelho` -> `Lebre de Jade`).
4. **Central da Conta (PAM Real):** manter integração existente da Missão 19C/PAM/MFA/CSRF sem adicionar métricas sintéticas ou opções sem endpoint real; usar avatar circular acessível no mobile em vez do botão textual longo `"Conta"`.

---

## 2. Handoff para Terminal 4 (Assets — Capa Tigre Imperial & Alinhamentos)

1. **Solicitação Formal — Capa Independente `Tigre Imperial 3×3` (6ª posição em Destaques):**
   - **Rota real confirmada:** `/demos/imperial-tiger` (`Cassino/apps/player/src/app/demos/[demo]/page.tsx` -> `<ImperialTigerOfficialGame />`).
   - **Assets oficiais confirmados:** `/home/curto-circuito/Documentos/DEV/Cassino/apps/player/public/art/imperial-tiger/{idle,gesture,golden,backdrop,backdrop-gold}.webp` e `symbols/`.
   - **Entrega esperada:** capa editorial vertical `4:5` (`master 1122×1402` + WebP `240/480/768`) preservando o personagem oficial sem screenshot/recorte de janela de jogo. Enquanto não chega o master definitivo do T4, a 6ª posição usa a composição normalizada `4:5` gerada a partir de `backdrop.webp + idle.webp`.
2. **Pendências anteriores mantidas:**
   - **Revisar divergência estilística:** `Lebre de Jade` (capa realista vs rig `14D.4`) e `Guardião Lynx` (capa realista vs rig `14D.3`).
   - **Manter bloqueado:** `Dragão de Jade` (`Fortune Dragon` / `demoSlug: null`) fora do catálogo ativo até implementação real do jogo.
   - **Banners desktop/mobile definitivos (opcional T4):** caso deseje substituir as composições limpas `20A.1` geradas por T1 por ilustrações dedicadas do pipeline T4, seguir Prompt da página 9 do `t1_manual_refinamento_galeria.pdf` (sem texto/botão na imagem, `38–44%` escuros à esquerda).
