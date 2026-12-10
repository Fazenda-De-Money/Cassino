# 12 — Especificação de Telemetria Agregada e Analytics (`/backoffice/reports`)

## Princípios Obrigatórios (Minimização & Ética)
- **Proibido:** rastreamento individual comportamental de jogadores, *fingerprinting*, perfis preditivos de propensão a perda, alertas de retenção abusiva ou otimização de perdas (*loss optimization*).
- Coleta orientada apenas a **confiabilidade, performance e segurança operacional**, respeitando opt-in de `/account/privacy` (`analytics_opt_in`) para métricas não essenciais de UI.

## 1. Métricas Prioritárias (Estritamente Agregadas)
1. **Acessos agregados e uso de páginas:** contagem por rota canônica e janela temporal (`1h`, `24h`, `7d`, `30d`), com supressão de *k-anonymity* (não exibir buckets `< 5` sessões).
2. **Performance Web Vitals (RUM mínimo):** percentis p50/p75/p95 de `LCP`, `CLS`, `INP`, `TTFB` por rota e classe de dispositivo (`mobile`/`desktop`).
3. **Erros de aplicação:** taxa HTTP `4xx`/`5xx` por endpoint BFF e contagem agregada de crashes de UI (sem payload/stack PII).
4. **Disponibilidade dos serviços:** uptime e latência p95 das sondas loopback (PAM, Financial Core, Game Engine, PostgreSQL, Redis).
5. **Sessões e falhas de autenticação:** totais agregados de logins bem-sucedidos, falhas `401`/`403`/rate-limit, ativações MFA e revogações.

## 2. Arquitetura, Retenção e Contratos
- Ingestão via endpoint `POST /api/telemetry/vitals` (validação Zod, sem cookies nem `user_id` em métricas de UX), gravado em contadores agregados diários/horários com retenção máxima de 90 dias para séries temporais e 365 dias apenas para resumos mensais.
