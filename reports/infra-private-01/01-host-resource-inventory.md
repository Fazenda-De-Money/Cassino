# 01 — Inventário de Recursos do Host (`INFRA-PRIVATE-01`)

- **Coleta:** `/home/curto-circuito/Documentos/DEV/.cassino-infra-private-01-stack/evidence/host-inventory.json` (`2026-12-10T20:12:46.962Z`).
- **Host:** Linux Mint, 16 núcleos CPU, load average inicial `2.28 / 1.43 / 0.88`.
- **Memória e Disco iniciais:** `13.759 MB` RAM total, `10.111 MB` em uso, `3.648 MB` disponível, `2.047 MB` swap (`2.047 MB` em uso), disco `/` `457 GB` (`175 GB` usados, `260 GB` livres, `41%`).
- **Portas ativas detectadas:** 48 listeners TCP no momento do inventário.

## 1. Ambientes e Serviços Preservados

| Stack / Serviço | Portas Observadas | Status no Inventário | Política Aplicada |
|---|---|---|---|
| `INTEGRATION-03` | `4122–4124` | Inativo (`false`) | Preservado sem alterações |
| `HOMOLOGATION-OPS-01` | `4222–4224` | Inativo (`false`) | Preservado sem alterações |
| `FINAL-ACCEPTANCE-01` | `4322`, `4323`, `4324` (`PG 15690`, `Redis 16690`) | Ativo (`true`) | Intacto (bind loopback) |
| `patas-de-esperanca` | `5173`, `5174`, `3001`, `5432` | Ativo (`true`) | Intacto |
| PostgreSQL compartilhado | `5438` | Ativo (`true`) | Intacto (não mutado) |
| KeyHybrid / Chrome / Agentes | `8090`, `9222`, `7100–7101` | Ativo | Intacto |

## 2. Ferramentas no Sistema vs Artefatos Locais Verificados

- **Ausentes globalmente no host:** `nginx`, `caddy`, `haproxy`, `gocryptfs`, `encfs`, `sqlcipher` CLI, `clamd`/`clamscan` no `PATH`, `codeql`.
- **Disponíveis em sistema/toolchain:** `openssl`, `/usr/sbin/cryptsetup` (`2.7.0`), `mise` (`k6 2.4.0`, `gitleaks 8.30.1`, `postgresql 17.12`).
- **Binários locais reutilizados (proveniência validada):** `Mailpit v1.34.1`, `ClamAV 1.5.5` e `SQLCipher 4.5.6` em `.cassino-final-acceptance-01-stack/tools/`.

## 3. Perfil de Alocação da Stack `INFRA-PRIVATE-01`

| Componente | Endereço Loopback | Papel |
|---|---|---|
| Player (`next start`) | `http://127.0.0.1:4422` | Interface pública demonstrativa + BFF PAM |
| Proxy Reverso mTLS | `https://127.0.0.1:4423` | Terminação TLS 1.3 com certificado cliente obrigatório |
| Backoffice Upstream | `http://127.0.0.1:14423` | Backend isolado atrás do proxy (bloqueia bypass com `403`) |
| Review Hub | `http://127.0.0.1:4424` | Servidor estático de leitura para relatórios (`python3 -m http.server`) |
| PostgreSQL / Redis descartáveis | `127.0.0.1:15790` / `127.0.0.1:16790` | Banco `corezero_infra` + cache efêmero |
| Core Services / Mailpit / ClamAV | `18790` (FC), `18791` (GE), `18792` (Sim), `18795/18796` (Mailpit), `18797` (`clamd` sob demanda) | Serviços isolados; `clamd` desligado fora da janela AV |
