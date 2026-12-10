# Política de versionamento, publicação e retenção

## Estados e transições (validadas no servidor, em transação `BEGIN IMMEDIATE`)
`DRAFT → PENDING_REVIEW → APPROVED → PUBLISHED → ARCHIVED`; `PENDING_REVIEW → DRAFT` (rejeição, justificativa ≥10 caracteres); arquivar item (justificativa ≥10).
- Uma única versão aberta por item; editar versão em revisão/aprovada → 409 `CMS_VERSION_LOCKED`.
- Publicar arquiva a versão publicada anterior (não apaga) e atualiza `published_version`.
- **Rollback** cria uma **nova** versão DRAFT `based_on_version = N` com justificativa; passa de novo por revisão. Histórico nunca é apagado.
- Toda mudança grava em `audit_logs`: identidade, papel, data, ação, versão anterior/nova (before/after), justificativa. Tentativas negadas também (`CMS_*_DENIED`).
- Diff por campo entre versões (`/diff`). Checksum SHA-256 de cada payload.
- Agendamento: `startAt`/`endAt` ISO; o snapshot publicado respeita a janela e expõe `nextChange` para o cache.

## Conteúdo permitido
Texto puro (sem `<>`, controle, scripts); links só internos allowlisted (rotas do Player e 15 demos autorizadas); sem bônus, depósito, saque, cashback, “aposte”, rodadas grátis, Pix, dinheiro real, promoções. Marca: só `Esmeralda Bet`, arquivos oficiais e paleta de `config/brand.ts`; sem CSS/JS.

## Assets
PNG/JPEG/WebP por magic bytes = MIME declarado = extensão; ≤2 MB; sem animação; dimensões e proporção por papel (desktop ≥1280×320, 2,8–4:1; mobile ≥390×220, 1–1,8:1; capa ≥480×480, licenciada); nome seguro; extensões executáveis e nomes PG Soft bloqueados; proveniência `own-production` ou `licensed` + `LIC-…`; ≤300 assets, ≤40 uploads/dia por operador. Re-encode WebP q84 sem metadados; variantes por largura; dedup por SHA-256 do original.

## Retenção
| Dado | Prazo | Mecanismo |
|---|---|---|
| Versões e auditoria do CMS | indefinido (nunca apagado) | — |
| Assets órfãos (sem referência em nenhuma versão) | após 7 dias | limpeza manual autorizada (`DELETE /assets/orphans`, auditada) |
| Eventos brutos de analytics | 30 dias | `purgeExpired` (≤1×/h) |
| Amostras de saúde | 30 dias | idem |
| Rejeições de ingestão (só contagem) | 90 dias | idem |
| Agregados diários | 400 dias | idem |
| Sal diário de pseudonimização | 2 dias | idem (impede religar sessões entre dias) |
