# 15 — Riscos Residuais e Ações Pendentes

1. **Aprovação visual do proprietário (obrigatória):** `NOBREBET-BRAND-RC-01` aguarda validação visual humana no Review Hub (`http://127.0.0.1:4624/`) e previews `:4622` / `https://127.0.0.1:4623`.
2. **Artes de capas das demonstrações:** Capas licenciadas existentes (ex.: `Touro Obsidiana`, `Lebre de Jade`, `Aviador Esmeralda`) preservam suas obras originais, que contêm selos gráficos internos da fase anterior; substituição artística das capas de jogos requer rodada dedicada com assets licenciados.
3. **Identificador técnico legado `/jogos/aviador-esmeralda`:** Mantido propositalmente para preservar compatibilidade de rotas, favoritos, recentes e allowlist do CMS.
4. **Acessibilidade manual:** `axe-core` automatizado atingiu `0` violações críticas/sérias, mas não substitui auditoria manual com leitores de tela (NVDA/VoiceOver) e navegação assistiva.
5. **Pendências de infraestrutura herdadas (`OA-01..OA-05`, ambiente não produtivo):** Rotação do PostgreSQL `:5438`, criptografia integral de volume/banco em repouso (LUKS/SQLCipher), VPN/Zero Trust operacional externa, CodeQL e aprovações regulatórias/financeiras permanecem bloqueadas (`NOT_APPROVED_FOR_PRODUCTION`).
