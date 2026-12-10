# 02 — Funcionalidade Ausente Identificada (`NOT_IMPLEMENTED`)

- **Nome:** Acesso administrativo privado em rede (VPN / Zero Trust / mTLS operacional)
- **Rota:** `/admin/network`
- **Componente:** Infraestrutura de rede administrativa externa ao Next.js (Zero Trust / Cloudflare Access / WireGuard / CA mTLS)
- **Backend necessário:** Gateway reverso com terminação TLS mútua, política de rede privada/Zero Trust e revogação de certificados
- **Dependências externas:** Cloudflare/CAIS, DNS externo, PKI / rotação de certificados mTLS, túnel privado
- **Motivo da ausência:** Bloqueio explícito de escopo local (sem alteração de Cloudflare, CAIS, DNS ou infraestrutura remota); mTLS existe apenas como PoC isolado em script.
- **Complexidade:** ALTA
- **Risco:** ALTO em produção se exposto na internet pública; BAIXO no ambiente local restrito a 127.0.0.1.
- **Teste de aceite:** Requisição admin sem certificado cliente válido rejeitada no edge (HTTP 403/495) e acesso permitido somente via VPN/Zero Trust + mTLS + TOTP/WebAuthn.
- **Classificação mantida:** `NOT_IMPLEMENTED` (proibido alterar classificação ou configurar rede/DNS/Cloudflare/CAIS neste escopo local).
