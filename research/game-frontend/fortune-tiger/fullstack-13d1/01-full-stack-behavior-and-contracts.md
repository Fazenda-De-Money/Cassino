# 01 — Comportamento Full-Stack, Camadas e Contratos Conceituais (`13D.1`)

**Alvo:** `https://slotcatalog.com/en/slots/Fortune-Tiger-PG-Soft` · **Modo:** `LOCAL_ONLY = TRUE` · `REAL_MONEY_ENABLED = FALSE`
**Premissa:** Como o acesso interativo no `TARGET_URL` está **`UNAVAILABLE`** (Cloudflare `HTTP 403`, `cf-mitigated: challenge`, Ray IDs `a65feb8d0de1c75b` / `a65feddc4cc013de`, sem contorno) e `pgsoft.com` retorna apenas shell institucional em modo headless, **não afirmamos recuperação do backend proprietário da PG Soft**. Este estudo separa rigorosamente o observável, o documentado e o inferido, aplicando arquitetura 100% independente no CORE_ZERO.

## 1. Mapeamento Frontend ↔ Backend (Classificação Estrita)

| Etapa do Ciclo | Classificação | O que é observável / documentado / inferido |
|---|---|---|
| Inicialização de sessão | `CLIENT_SIDE` / `SERVER_SIDE_DOCUMENTED` | Carregamento de bundle HTML5 + inicialização de sessão demo isolada (`UNAVAILABLE` payload ao vivo; documentado uso de saldo virtual inicial, ex.: `100,000.00` ou `9,750.00` em capturas) |
| Estado inicial | `CLIENT_SIDE` | Render da grade 3×3, mascote em repouso, botão central ativo e banner `Win up to 2500x!` (`OBSERVED` em captura) |
| Solicitação da rodada | `CLIENT_SIDE` -> `SERVER_SIDE_INFERRED` | Ação manual no Spin trava UI de entrada e envia intenção com parâmetros da rodada (`UNAVAILABLE` protocolo ao vivo) |
| Estado de processamento | `CLIENT_SIDE` | Cilindros iniciam rolagem contínua enquanto aguardam retorno autoritativo (`DOCUMENTED` em guias de arquitetura HTML5 slots) |
| Disponibilização & consumo | `SERVER_SIDE_INFERRED` / `CLIENT_SIDE` | Resposta retorna matriz final, combinações e saldo resultante; frontend converte em paradas exatas e fila de destaque |
| Atualização, encerramento & reinício | `CLIENT_SIDE` | Destaque de símbolos vencedores + banner inline + atualização numérica -> liberação do botão Spin; erro de rede reverte para estado seguro recuperável |

## 2. Arquitetura Full-Stack Independente em 7 Camadas (CORE_ZERO PoC `13D.1`)

```mermaid
flowchart LR
  UI["Presentation Layer\n(EmeraldSlotsStage + Mascote + Counters)"] <-->|"Render / Events"| SC["Session Controller\n(StagePresentationSession SDK 0.2.0)"]
  SC <-->|"HTTP GET/POST local"| AS["Application Service\n(/api/poc-13d1/session & demo-round)"]
  AS --> RP["Result Provider\n(fixture-service.ts -> EventBook V1)"]
  SC --> SM["State Machine\n(IDLE..COMPLETED..CANCELLED)"]
  SC --> ED["Event Dispatcher\n(VisualOp seq=0..5)"]
  RP -.->|"Conceitual PG/Supabase (T1)"| PL["Persistence Layer\n(In-memory synthetic fixtures local)"]
```

## 3. Ciclo Completo em 9 Estados (Seção 6)

```mermaid
stateDiagram-v2
  [*] --> Inicializacao
  Inicializacao --> InterfacePronta: GET /api/poc-13d1/session 200
  InterfacePronta --> AcaoManual: Clique em Girar
  AcaoManual --> PreparacaoSintetica: POST /api/poc-13d1/demo-round
  PreparacaoSintetica --> ApresentacaoVisual: stage_prepare + motion_start
  ApresentacaoVisual --> RevelacaoSimbolos: reveal_result
  RevelacaoSimbolos --> AtualizacaoResultado: highlight_outcome + counter tween
  AtualizacaoResultado --> Encerramento: round_complete
  Encerramento --> InterfacePronta: Clique em Girar Novamente
  PreparacaoSintetica --> InterfacePronta: Erro 4xx/5xx -> estado seguro recuperável
```

| Estado | Responsabilidade Frontend | Responsabilidade Backend Local | Dados / Eventos | Falha & Recuperação |
|---|---|---|---|---|
| **01. Inicialização** | Requisitar sessão; skeleton acessível | `GET /api/poc-13d1/session` retorna `session_id` + `100000` (`1.000,00 FCRED`) | JSON sessão sintética (`no-store`) | Falha de rede -> exibe retry manual |
| **02. Interface pronta** | Exibir palco, mascote em repouso e contador tabular | Nenhuma | Estado `IDLE` | Canvas indisponível -> SVG fallback |
| **03. Ação manual** | Desabilitar botão Spin durante ciclo; manter `focus-visible` | Nenhuma | Clique manual (zero autoplay) | Duplo clique ignorado por `isBusy` |
| **04. Preparação sintética** | Enviar `{ scenario_index, current_credits_minor }` | Validar faixa e devolver `{ credits_after_minor, event_book }` | Payload JSON validado (400 fail-closed) | HTTP != 200 -> erro amigável + reset |
| **05. Apresentação visual** | `usePresentationController.start()` -> rolos WebGL2 | Nenhuma (resultado já imutável no `EventBook V1`) | `seq=0,1` (`stage_prepare`, `motion_start`) | `webglcontextlost` -> fallback SVG imediato |
| **06. Revelação símbolos** | Parada esq.->dir. nos stops do `reveal_result` | Nenhuma | `seq=2` (`reveal_result`: `symbols`, `reel_stops`) | `visibilitychange` pausa/sincroniza ao voltar |
| **07. Atualização resultado** | Destaque neutro + `AnimatedFcredCounter` + `aria-live` | Nenhuma | `seq=3,4` (`highlight_outcome`, `payout_banner`) | `reducedMotion`: atualização instantânea (`0ms`) |
| **08. Encerramento** | Habilitar CTA e atualizar estado final | Nenhuma | `seq=5` (`round_complete`) | Nenhuma mutação externa ao ledger |
| **09. Retorno** | Permitir nova rodada manual ou troca de cenário | Pronto para próximo `POST` stateless local | `credits_after_minor` vira novo `current` | Botão Reset restaura `1.000,00 FCRED` |
