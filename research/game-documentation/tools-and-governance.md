# Ferramentas, Instrumentação e Governança Documental (`14D.1`)

- **Base auditada:** cruzamento com `research/game-lab-13d2/02-tools-engines-assets-audit.md` + Seção 4 da Missão `14D.1`.
- **Política:** `LOCAL_ONLY = TRUE` · `REAL_MONEY_ENABLED = FALSE` · `REMOTE_PUBLICATION_ALLOWED = FALSE` · `CATALOG_V1/PRESENTATION_V1 = FROZEN`.

## 1. Matriz das 8 Ferramentas Especificadas (Seção 4)

| Ferramenta / Repositório | Licença | Classificação CORE_ZERO | Papel e Limite de Uso (`14D.1` / `14D`) |
|---|---|---|---|
| `morluto/rea` | MIT | `LICENSE_AUTHORIZED` | Referência de metodologia de engenharia reversa limpa (pipeline/estrutura). Aplicar **somente** sobre artefatos próprios ou expressamente autorizados. |
| `BabylonJS/Spector.js` | MIT | `LICENSE_AUTHORIZED` | Inspeção profunda de WebGL/draw calls para auditoria de performance e render-on-demand exclusivamente em canvas próprios (`127.0.0.1` / `player.localhost`). |
| `microsoft/playwright` | Apache-2.0 | `LICENSE_AUTHORIZED` | Já instalado em `apps/player` (`@playwright/test`). Captura legítima de URLs públicas (sem contornar CAPTCHA/DRM) e testes E2E multi-resolução. |
| `ChromeDevTools/chrome-devtools-mcp` | Apache-2.0 | `LICENSE_AUTHORIZED` | Inspeção CDP (Lighthouse, layout shift, Screencast 12 fps, memória GPU) exclusivamente em superfícies próprias ou páginas públicas sem contorno anti-bot. |
| `FFmpeg/FFmpeg` | LGPL-2.1+ / GPL | `LICENSE_AUTHORIZED` | CLI offline instalado no host para transcodificação de evidências (`VP9 .webm`), `ffprobe` e storyboards visuais de validação. |
| `pixijs/pixijs` | MIT | `LICENSE_AUTHORIZED` | **Adotado no core** (`v8.23.0` + `pixi.js/unsafe-eval` sob CSP estrita). Base gráfica principal das cenas 2D/2.5D + fallback SVG/DOM acessível. |
| `cocos/cocos-engine` | MIT | `LICENSE_AUTHORIZED` | Referência arquitetural de grafos de cena e pré-render/atlas; não instalar em `apps/player` (redundante com `PixiJS v8` + `Next.js`). |
| `EsotericSoftware/spine-runtimes` | Spine Runtimes License (Proprietária) | `LICENSE_BLOCKED` | **PROIBIDO incorporar** em `apps/player` sem licença comercial ativa do Spine Editor. Rigs de mascotes no CORE_ZERO devem usar camadas WebGL/PixiJS autorais ou SVG/WebP transformáveis sem runtime Spine. |

## 2. Protocolo de Segurança, Não-Contaminação e Bundle

1. **Zero Execução de Artefatos Desconhecidos:** PDFs e HTMLs públicos foram validados estaticamente (`%PDF-`, `pdfinfo`, `sha256sum`, `pdftoppm`, `pdftotext`, Chromium headless somente-leitura). Nenhum script arbitrário externo ou `.zip` promocional foi executado.
2. **Isolamento de Ativos Proprietários no Git e no Bundle:**
   - `.gitignore` bloqueia `research/game-documentation/**/*.pdf`, `**/pages/`, `**/web-capture/` e `**/extracted-text.json`.
   - `apps/player/` **nunca** importa, copia ou referencia arquivos de `research/game-documentation/`. O bundle de produção permanece 100% isolado e livre de documentação/arte proprietária.
3. **Diferenciação Documental Obrigatória:**
   - Todo briefing (`01..07`) marca explicitamente `[DOCUMENTADO — p. X]` (ou `[DOCUMENTADO — web]`) vs `[INFERIDO]` vs `[NÃO DOCUMENTADO]`.
   - Nenhuma mecânica ou proporção visual é generalizada cegamente a partir do template `3-4-3` do Touro Obsidiana (`13D.3`), que permanece 100% preservado.
4. **Limites da futura fase `14D` (pós-aprovação do proprietário):**
   - Somente cenários sintéticos predefinidos, resultado neutro e controles simples (sem dinheiro real, sem autoplay, sem operações financeiras, sem alterar `CATALOG_V1` ou `PRESENTATION_V1`).
