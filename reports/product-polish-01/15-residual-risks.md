# 15 — Riscos Residuais (`PRODUCT-POLISH-01`)

Nenhuma ação reservada ao proprietário (`OA-01` a `OA-05`) foi executada nesta missão; todos os riscos infraestruturais herdados da `INFRA-PRIVATE-01` permanecem documentados com clareza:

| ID | Severidade | Status | Descrição Objetiva |
|---|---|---|---|
| **RR-01** | **ALTA** | **`OWNER_ACTION_REQUIRED`** | PostgreSQL compartilhado `:5438` permanece intocado e `125` achados antigos permanecem no histórico Git anterior (`OA-02`). Delta no `HEAD` desta missão = `0` vazamentos. |
| **RR-02** | **ALTA** | **`OWNER_ACTION_REQUIRED`** | Bancos SQLite (`pam.db`, `analytics.db`, `mailpit.db`), WAL e diretórios de mídia seguem em claro no disco aguardando volume **LUKS2/`dm-crypt`** (`OA-01`). Apenas `mfa_secrets` usa AES-256-GCM aplicacional. |
| **RR-03** | **MÉDIA** | **`OWNER_ACTION_REQUIRED`** | Proxy mTLS `https://127.0.0.1:4523` isola o console em loopback local, mas acesso remoto real requer VPN/Zero Trust (`OA-03`). |
| **RR-04** | **MÉDIA** | **`NOT_EXECUTED` (CodeQL / WebKit)** | CodeQL permanece fora do host (`OA-04`) e Playwright WebKit nativo segue pendente de `libavif16` (`OA-05`); toda validação visual e `axe-core` foi executada no Chrome real desktop/mobile (`1920×1080` a `320×568`), não em hardware físico iOS/Android. |
| **RR-05** | **MÉDIA** | **Operacional do Host** | Com 3 stacks de homologação (`4322`, `4422`, `4522`) e `patas-de-esperanca` ativos simultaneamente, a swap permanece cheia (`2.047 MB`) e `MemAvailable = 2.087 MB` (~`1,45 GB` exigidos para rodar `clamscan` full sob demanda). Desligar stacks antigas (`4322` / `4422`) mediante autorização libera `~1,1 GB` RAM. |
| **RR-06** | **INFORMATIVO** | **Por design** | `REAL_MONEY_ENABLED=false`, `PGSoft` (`410`), `Arcade Crash` (`403`) e títulos sem licença mantidos bloqueados (`NOT_APPROVED_FOR_PRODUCTION`). |
