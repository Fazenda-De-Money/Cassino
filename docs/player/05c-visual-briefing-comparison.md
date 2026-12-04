# Comparativo Visual vs Briefing Master 30p — CORE_ZERO 05C

## 1. Telas Inspecionadas (Playwright + `read_file` PNG)
Inspeção realizada nas resoluções `1024×768`, `1280×720`, `1440×900` e `1920×1080` em `http://127.0.0.1:3302` e comparação direta contra `CORE_ZERO_Briefing_Master_Esmeralda_30p.pdf` (págs. 04–10 e 23–26):

| Área / Página | Conformidade Visual com Proposta A & Briefing | Pontos Verificados |
| --- | --- | --- |
| **Home (`/`, Pág. 05)** | Fidelidade integral (`1024..1920 px`) | Header `64 px` + barra `48 px` em linha única, estado autenticado com avatar local (`V1`), hero panorâmico, busca sem acento, filtros e 4 cards `CATALOG_V1` acima da dobra. |
| **Catálogo (`/catalog`, Pág. 06)** | Visual Esmeralda consistente (sem dashboard técnico) | Banner de origem honesto, chips por categoria, ordenação `A–Z`/`Z–A`, 4 cards ilustrados `h-[214px]` com `<details>` recolhível de transparência e zero métricas fabricadas. |
| **Login (`/login`, Pág. 07)** | Composição Esmeralda centralizada + MFA | Marca `corezero.`, arte sutil de fundo, `PasswordInput` com alternância visível, links `Recuperar acesso` e `Criar conta`, cobertura verificada dos 9 estados e zero tokens no `localStorage`. |
| **Cadastro (`/register`, Pág. 08)** | Formulário sintético de laboratório | Validação inline por campo, confirmação de senha, termos obrigatórios, zero seletor `ADMIN` e tela de confirmação local com cooldown de reenvio. |
| **Recuperação (`/recover`, Pág. 09)** | Rota dedicada de 6 estados | Solicitação neutra, instruções anti-enumeração, redefinição com limpeza imediata de `?token=` da URL, link expirado e etapa MFA sem bypass. |
| **Conta (`/profile`, `/settings`, `/security`, Pág. 10)** | `AccountShell` unificado sem sidebar | Avatar em 3 variantes locais, edição de perfil/idioma, tema Escuro/Claro, som desligado por padrão, privacidade/limites PAM, MFA TOTP e revogação de sessões. |
| **Storybook (`/storybook`, Pág. 04)** | 11 categorias e estados verificados | `Botões`, `Inputs`, `Selects`, `Cards`, `Modais`, `Skeletons`, `Toasts`, `Empty`, `Error`, `Tabs` e `Tooltips` + Harness visual isolado, `0` violações `axe-core` em escuro e claro. |
| **Backoffice (Págs. 23–26)** | Proposta visual independente (somente mockup estático) | Paleta neutra **Slate Operacional** separada do Esmeralda (`docs/backoffice/visual-proposal-05c/index.html`), mantendo `:3000` inalterado. |

## 2. Limitações Conhecidas Declaradas
- **Serviços externos offline neste turno (`:8080`, `:8081`, `:8181`, `:8082`):** `/catalog` apresenta exemplos estáticos rotulados (`DOCUMENTED_FIXTURE`); páginas de palco `/simulation/[model]` aguardam integração EventBook do T2.
- **Playwright `recordVideo`:** o binário cacheado `ffmpeg-1013` do Playwright não estava presente; o vídeo curto `.webm` (`1280×720`) foi gerado deterministicamente a partir dos frames capturados ao vivo em `:3302` via `ffmpeg` local (`~/.local/bin/ffmpeg`).
- **Backoffice:** nenhuma permissão ou alteração foi aplicada em `apps/backoffice/` (aguarda handoff de segurança T1).
