# 11 — Especificação do Backend CMS (`/backoffice/content`)

## Escopo & Proibição Regulatória
Os **8 módulos** hoje locais (`banners`, `notices`, `covers`, `categories`, `brand_palette`, `ordering`, `schedule`, `preview`) evoluirão para backend versionado no PAM/Core Admin, mantendo **proibição estrita** de campanhas de incentivo financeiro, bônus condicionados a depósito ou mecânicas promocionais vinculadas a apostas.

## 1. Modelo de Dados (Entidades SQL)
- `cms_blocks (id, module_key, surface, headline, body, primary_tag, accent_hex, sort_order, current_version_id, status [DRAFT|IN_REVIEW|APPROVED|PUBLISHED|ARCHIVED], updated_at)`
- `cms_block_versions (id, block_id, version_num, payload_json, checksum_sha256, author_id, approved_by, change_reason, scheduled_start_at, scheduled_end_at, created_at)`
- `cms_media_assets (id, storage_key, mime_type, width, height, byte_size, sha256, alt_text, license_ref, uploaded_by, scan_status [PENDING|CLEAN|REJECTED], created_at)`
- `cms_audit_log (id, entity_type, entity_id, action, actor_id, approval_id, diff_json, ip_hash, created_at)` — append-only.

## 2. Validações & Segurança
- Sanitização estrita de texto plano / HTML allowlist zero-script (`DOMPurify` + CSP), validação de cor `#RRGGBB`, comprimentos máximos e janelas ISO-8601 (`scheduled_start_at < scheduled_end_at`).
- Bloqueio automático por filtro léxico/semântico para termos de bônus financeiro ou indução a apostas até revisão jurídica.

## 3. Permissões & Fluxo de Aprovação (Maker-Checker)
- `admin:content:read`, `admin:content:draft` (`SUPPORT`/`ADMIN` editor), `admin:content:publish` / `admin:approvals:decide` (2º operador distinto `COMPLIANCE`/`ADMIN`/`SUPER_ADMIN`).
- Ciclo de vida obrigatório: `DRAFT` → `IN_REVIEW` → `APPROVED` (maker ≠ checker, MFA step-up obrigatório) → `PUBLISHED` / agendamento → `ARCHIVED` ou rollback instantâneo para `version_num` anterior.

## 4. Upload Seguro de Mídia
- Aceitar apenas PNG/WebP/JPEG verificados por *magic bytes* (não apenas `Content-Type`), limite <= 2 MB, re-encoding servidor com `sharp` para remoção de EXIF/metadados + geração `240w/480w/768w`, armazenamento fora da raiz pública executável e varredura antivírus/hash antes de liberar em preview.

## 5. Testes Necessários
- Unitários: schema validation, bloqueio XSS e filtro regulatório.
- Integração/RBAC: impossibilidade de publicação sem checker distinto; imutabilidade do histórico e rollback atômico.
- E2E: editar banner → enviar revisão → aprovar com 2º admin + MFA → refletir na Home/Catálogo sem cache stale.
