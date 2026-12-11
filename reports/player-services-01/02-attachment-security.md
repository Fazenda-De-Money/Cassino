# 02 — Proteção de Anexos e Upload (`PLAYER-SERVICES-01`)

## 1. Controles Server-Side (`apps/backoffice/src/lib/support/file-storage.ts`)
- **Assinatura por magic bytes (`sniffMagicBytes`):** aceita somente PNG (`89 50 4E 47`), JPEG (`FF D8 FF`), WebP (`RIFF....WEBP`) e PDF (`%PDF-`) para anexos; apenas PNG/JPEG/WebP para avatares (`AVATAR_MAX_BYTES = 2 MB`, `ATTACHMENT_MAX_BYTES = 5 MB`).
- **Bloqueio de payloads ativos:** rejeita explicitamente ELF (`7F 45 4C 46`), PE/MZ (`4D 5A`), ZIP (`50 4B 03 04`), `<svg`, `<?xml`, `<!doctype`, `<html`, `<script` e `#!`; em PDFs, bloqueia `/JavaScript`, `/JS`, `/Launch`, `/OpenAction`, `/AA`, `/RichMedia` e `/EmbeddedFile` (`UNSAFE_PDF_ACTIVE_CONTENT`).
- **Armazenamento privado:** `savePrivateFile` gera chaves `UUID.<ext>` (`STORAGE_KEY_RE`) gravadas fora de `public/` em `resolveStorageRoot()` (`IGC_STORAGE_DIR` ou diretório ao lado do SQLite, permissão `0o700`/`0o600`), validando `target.startsWith(root + path.sep)` contra path traversal.
- **Nome de arquivo sanitizado:** `sanitizeOriginalFileName` aplica `path.basename` e remove caracteres de controle/delimitadores.

## 2. Sanitização via `sharp` no BFF (`apps/player/src/lib/server/player-services-proxy.ts`)
- Imagens PNG/JPEG/WebP enviadas para avatar são normalizadas para `256x256` WebP com `.rotate()` (removendo EXIF/GPS/XMP).
- Imagens enviadas em anexos são redimensionadas (`<= 1920px`) e re-encodadas para WebP antes do envio ao PAM.

## 3. Quarentena e Honestidade Operacional
- Como não há daemon antivírus (ClamAV/equivalente) instalado neste ambiente local, **nenhum anexo é declarado como verificado contra malware**.
- Todo registro recebe `scan_status = 'UNSCANNED_NO_LOCAL_AV'` e `quarantine_status = 'QUARANTINE_PENDING_SCAN'`, expostos na UI e nos headers `X-Scan-Status` / `X-Quarantine-Status`, além de `X-Content-Type-Options: nosniff`, `Content-Disposition: attachment` e `Cache-Control: private, no-store`.
