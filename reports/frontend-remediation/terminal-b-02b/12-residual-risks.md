# 12 — Riscos Residuais & Critérios de Bloqueio

1. **`CRITICAL / BLOCKING_INTEGRATION` — Exposição `/admin` e `/api/admin/risk` no Player (`branch B isolada`):**
   - Enquanto `FRONTEND-RC-01` não for integrada a `SECURITY-RC-01`, o Player isolado responde HTTP `200` em `/admin` e `/api/admin/risk` com `defaultLocalPinHint`, e `services/pgsoft-h5` ainda existe na árvore da branch B.
2. **`HIGH / BLOCKING_INTEGRATION` — Incompatibilidade CSRF e Senha NIST sem os 4 Patches Obrigatórios:**
   - Merge sem aplicar os Grupos 01–03 (`ImperialTiger`, `ObsidianBull`, `EmeraldStageWorkspace` -> `x-csrf-token`) causará falha `403` nos jogos; sem Grupo 04 (`register-validation.ts` + `PlayerRegisterForm.tsx`), senhas de 6–11 chars passarão no front e falharão com `400` no PAM (`argon2.ts`).
3. **`HIGH` — Conflito `PR #64` (`origin/main @ 82436a1b`) vs Base `c6b7db0b`:**
   - A `main` avançou após o início das branches com a PR #64 que recolocou `/jogos/pg` no menu lateral e não contém as correções do TB nem de segurança do TA. Terminal C deve integrar a partir da base `c6b7db0b`.
4. **`MEDIUM` — LCP Mobile `4x CPU + Fast 3G` em `3.216 ms`:**
   - Apesar de `152 ms` em desktop loopback, sob rede Fast 3G simulada (`1.11 MB` iniciais) ultrapassa `2.5s` por peso das artes WebP hero. Requer otimização de imagens pós-`INTEGRATION-01`.
5. **`MEDIUM` — Testes `financial-core-live.test.ts` (3 skipped), Semgrep `use-aviador-game.ts:312` e OWASP ZAP Ausente:**
   - DAST OWASP ZAP não rodado (`docker` e `zaproxy` ausentes); 3 testes live Go skipped sem `:8080`; 2 alerts Semgrep pré-existentes no verificador client de `use-aviador-game.ts`.
6. **`LOW / PRODUCT_BOUNDARY` — Módulos `FIXTURE_ONLY` / `FRONTEND_ONLY` / `LEGAL_BLOCKED`:**
   - Backoffice CMS (`/content`) e Analytics (`/reports` 10 KPIs) são `FIXTURE_ONLY` sem backend persistente; depósito (`/wallet/deposit`) é `FRONTEND_ONLY` com envio desativado; indicações R$ 10 permanecem `LEGAL_BLOCKED`; endpoints `/api/services/health` e `/api/verify` requerem hardening antes de staging externo (`07-endpoint-review.md`).
