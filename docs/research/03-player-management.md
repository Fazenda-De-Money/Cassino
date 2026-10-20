# Pesquisa Arquitetural — Missão 03: Player Account Management (PAM), Autorização & Back-Office (`IGAMING_CORE`)

> Ambiente experimental privado com usuários 100% sintéticos, créditos virtuais sem valor financeiro (`VCR`) e pontos não conversíveis (`PTS`).

## 1. Análise das Referências Estudadas

### 1.1 `blurifycom/openora`
- **Modelo modular headless:** separa núcleo transacional/PAM da camada de apresentação por contratos explícitos e SDK tipado, evitando acoplamento de regra de negócio na UI.
- **Contratos Zod-first:** toda entrada e saída de API é validada por schemas estritos (`z.strict()`), impedindo vazamento de campos internos e bloqueando *mass assignment* na borda.
- **Ports & Adapters:** integrações externas (KYC, verificação etária, análise de risco, PSPs) são abstraídas por interfaces substituíveis, permitindo drivers simulados determinísticos em laboratório sem depender de documentos pessoais reais.
- **Centralização de guarda administrativa e auditoria regulatória:** ações administrativas passam por guard único de autorização e produzem trilha *append-only* encadeada por SHA-256.

### 1.2 `keycloak/keycloak`
- **Hierarquia de sessões e tempos de expiração:** distingue tempo ocioso (*idle timeout*, ex. 30 min) de limite absoluto (*max session lifetime*, ex. 12 h), mantendo estado explícito no servidor para revogação imediata.
- **Refresh Token Rotation (RTR) com detecção de reuso:** cada troca de refresh token emite um novo segredo e invalida o anterior; o reuso de um token já consumido da mesma família (`family_id`) indica possível roubo e dispara revogação automática de toda a família de sessões.
- **MFA adaptativo e Step-Up:** operações sensíveis e acessos privilegiados exigem nível de autenticação elevado (`mfa_verified`) validado contra o estado da sessão no banco.
- **Armazenamento seguro no frontend (BFF):** cookies `HttpOnly`, `SameSite` e `Secure` (em HTTPS) substituem `localStorage` para prevenir exfiltração de tokens via XSS.

### 1.3 `casbin/casbin`
- **Metamodelo PERM (`Request, Policy, Role, Effect, Matcher`):** desacopla a avaliação de políticas da lógica de rota.
- **Composição RBAC + ABAC + Object-Level Ownership:** o papel (`g(r.sub, p.sub)`) define a capacidade funcional, mas a decisão final avalia atributos contextuais (estado `ACTIVE`, MFA, nível de risco) e propriedade do objeto (`r.obj.ownerId === r.sub`) para impedir BOLA/IDOR.
- **Separação de Funções (SoD — *Separation of Duties*):**
  - *SoD estática:* impede conflito de atribuições incompatíveis e isola o papel `PLAYER` de qualquer capacidade administrativa.
  - *SoD dinâmica (deny-override):* impede que o autor de uma solicitação crítica (*Maker*) aprove sua própria solicitação (*Checker*), exigindo `checker_id !== maker_id`.

### 1.4 `OWASP/ASVS` (versão 5.0)
- **Capítulo V6 (Autenticação):** exige hash resistente a GPU e side-channel (**Argon2id** com memória, iterações e salt aleatório por senha), proteção contra força bruta, política contra senhas vazadas/comuns e proteção contra *timing attacks* na comparação.
- **Capítulo V7 (Gestão de Sessões):** exige gerador criptográfico seguro, rotação de identificador de sessão na autenticação/elevação (anti *session fixation*), invalidação imediata no servidor em logout, troca/redefinição de senha, suspensão e autoexclusão.
- **Capítulo V8 (Controle de Acesso):** impõe *default deny*, verificação server-side por operação e por objeto, e proibição de confiar apenas em tokens auto-contidos sem validar estado atual da conta e sessão.

### 1.5 `OWASP/CheatSheetSeries`
- **Password Storage & Credential Stuffing / ATO Prevention:** Argon2id, bloqueio por janela/tentativas (`429` + `Retry-After`), alertas de anomalia de sessão e TOTP RFC 6238 com proteção anti-replay (`mfa_last_step`).
- **Access Control & IDOR/BOLA:** validação estrita de propriedade no servidor; mensagens genéricas e auditoria de tentativas negadas.
- **Session Management & CSRF:** padrão *Double Submit / Synchronizer Token* atrelado à sessão em todas as rotas mutáveis (`POST`, `PUT`, `PATCH`, `DELETE`), somado à checagem de `Origin`/`Referer`.
- **XSS & Mass Assignment:** CSP restritiva, escape padrão do React, rejeição ativa de payloads com marcação de script em campos cadastrais/justificativas, e schemas Zod `.strict()` rejeitando propriedades não permitidas (`role`, `status`, `availableCredits`, `riskScore`).

### 1.6 `vercel/next.js` (App Router Security)
- **Proxy / Middleware não é fronteira de segurança:** `src/proxy.ts` realiza apenas redirecionamento otimista de navegação UX; toda verificação real ocorre nos Route Handlers e serviços server-side (`server-only`).
- **Data Access Layer (DAL):** isolado no servidor, parametrizando todas as consultas SQLite (zero concatenação de SQL e allowlist estrita de ordenação) para neutralizar SQL Injection.
- **Route Handlers vs Server Actions:** Route Handlers (`/api/v1/**`) não possuem proteção CSRF automática do Next.js; portanto, exigem validação explícita de token CSRF + origem em toda mutação autenticada.

---

## 2. Decisões de Arquitetura — 12 Pilares Obrigatórios

| Pilar | Decisão no `IGAMING_CORE` | Implementação Alvo |
| :--- | :--- | :--- |
| **1. RBAC** | 7 papéis hierárquicos com permissões granulares persistidas em `role_permissions` (default-deny). | `src/lib/security/rbac.ts`, tabela `role_permissions` |
| **2. ABAC** | Avaliação de `user.status === 'ACTIVE'`, `session` ativa, `mfa_verified`, `risk_tier` e hierarquia do alvo. | `src/lib/security/guard.ts` |
| **3. Segregação de Funções (SoD)** | `PLAYER` isolado do back-office; ações críticas exigem Maker-Checker com `checker_id !== maker_id` e validação de papel elegível. | `src/lib/services/maker-checker-service.ts` |
| **4. Object-Level Authorization (BOLA)** | Toda rota `/pam/*` e `/admin/*` verifica `resourceOwnerId === actor.id` (ou permissão administrativa explícita) antes de retornar dados. | `authorizeRequest({ resourceOwnerId })` |
| **5. Session Management** | Sessões stateful em SQLite (`idle_expires_at` 30 min, `expires_at` 12 h), cookies `HttpOnly` + `SameSite`, rotação de ID no login/cadastro (anti-fixation). | `src/db/schema.ts`, `src/lib/services/auth-service.ts` |
| **6. Refresh Token Rotation (RTR)** | Histórico em `refresh_token_history` por `family_id` e `generation`. Reuso de token já consumido revoga toda a família e gera alerta `CRITICAL`. | `src/lib/services/auth-service.ts` (`refreshSession`) |
| **7. Multi-Factor Authentication (MFA)** | TOTP RFC 6238 (SHA-1, 6 dígitos, janela 30s, ±1 step) com bloqueio de reuso do mesmo step (`mfa_last_step`). | `src/lib/security/totp.ts` |
| **8. Argon2id** | `crypto.argon2Sync('argon2id', ...)` nativo do Node 24 com formato PHC (`$argon2id$...`), salt 16 bytes e comparação em tempo constante. | `src/lib/security/argon2.ts` |
| **9. Audit Logging** | Tabela `audit_logs` append-only com triggers SQLite bloqueando `UPDATE`/`DELETE`, redação de segredos e hash chain SHA-256 verificável. | `src/lib/security/audit.ts` |
| **10. Account Takeover (ATO) Prevention** | Rate limiting por identificador/IP com lockout, respostas uniformes no reset de senha, revogação global de sessões após reset/troca de senha e alertas de segurança. | `src/lib/security/rate-limit.ts`, `auth-service.ts` |
| **11. Privacy by Design** | Dados sintéticos sem PII real, hash de IP/User-Agent em logs/sessões, consentimentos granulares em `user_privacy_settings`, pseudonimização no encerramento de conta. | `src/lib/security/sanitize.ts`, `pam-service.ts` |
| **12. Maker-Checker Workflows** | Solicitações formais com justificativa mínima (≥ 10 chars) para alteração de papel, suspensão/reativação admin, campanhas/concessões/revogações de rewards e configs. | `approval_requests`, `maker-checker-service.ts` |

---

## 3. Invariantes e Trade-offs do Ambiente Experimental

1. **Imutabilidade financeira e de jogo no Back-Office:** `ledger_entries` confirmados (`CONFIRMED`) e `game_rounds` são protegidos tanto por bloqueio explícito na API (`403 IMMUTABLE_DOMAIN_RECORD` + alerta `HIGH`) quanto por triggers `BEFORE UPDATE` e `BEFORE DELETE` no SQLite (`RAISE(ABORT)`).
2. **Separação total entre Ledger (`VCR`) e Rewards (`PTS`):** `reward_wallets` e `reward_grants` residem em tabelas independentes sem ponte de conversão para `virtual_wallets`; tentativas de conversão retornam `403 REWARDS_NON_CONVERTIBLE`.
3. **Jogo responsável e ética em Rewards:** campanhas nascem `INACTIVE`; regras que mencionem critérios de recuperação de perdas ou direcionamento a usuários vulneráveis são rejeitadas com `ETHICAL_GUARDRAIL_VIOLATION`; usuários em `SELF_EXCLUDED`, `VOLUNTARY_SUSPENDED` ou risco `HIGH`/`CRITICAL` são inelegíveis.
4. **Trade-off de persistência local:** o módulo utiliza `node:sqlite` (em modo WAL e `FOREIGN KEYS = ON`) nativo do Node.js 24 para garantir execução hermética local sem Docker/Postgres externo, mantendo a modelagem relacional compatível com migração futura para PostgreSQL.
