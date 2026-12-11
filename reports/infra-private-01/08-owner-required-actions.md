# 08 — Ações Obrigatórias do Proprietário (`OWNER_ACTION_REQUIRED`)

Nenhuma destas ações pode ser executada autonomamente sem `sudo`, credenciais externas ou decisão de infraestrutura fora de `localhost`.

| ID | Ação Necessária | Motivo Técnico | Impacto no Estado Atual |
|---|---|---|---|
| **OA-01** | Provisionar volume **LUKS2 / `dm-crypt`** (`sudo cryptsetup`) com chave externa para `/var/lib/corezero/{pam,analytics,storage,cms-assets,backups}` | `node:sqlite` rejeitou `SQLCipher 4.5.6` (`ERR_SQLITE_ERROR: file is not a database`); bancos ativos e mídias seguem em claro no disco (`03-storage-encryption.md`). | `STORAGE_ENCRYPTION_STATUS = PARTIALLY_VERIFIED` |
| **OA-02** | Autorizar janela de manutenção e rotacionar via `KeyHybrid` as `7` roles `cz_fc_*` no PostgreSQL compartilhado `:5438` (e eventuais credenciais externas reais se aplicável) | `:5438` e histórico Git (`125` achados antigos) dependem de coordenação multi-serviço e política de segredos externa (`05-credential-rotation-runbook.md`). | `CREDENTIAL_ROTATION_READINESS = RUNBOOK_READY_PENDING_OWNER_WINDOW` |
| **OA-03** | Provisionar borda privada real (WireGuard/VPN ou Cloudflare Zero Trust/Access + isolamento de firewall L3/L4) diante do proxy mTLS `:4423` | Proxy mTLS `127.0.0.1:4423` protege perímetro local com PKI de teste, mas não cria túnel de rede remoto nem DNS/CAIS (`02-private-admin-network.md`). | `PRIVATE_ADMIN_STATUS = IMPLEMENTED_LOCAL_NOT_VPN` |
| **OA-04** | Executar **CodeQL** em pipeline CI/CD ou runner dedicado com `>= 8 GB` livres e licença aplicável | Licença proprietária do CodeQL CLI e consumo típico (`2–4 GB` RAM) são incompatíveis com o orçamento atual do host mantendo os stacks ativos. | `SECURITY_SCAN_STATUS` com CodeQL `NOT_EXECUTED` |
| **OA-05** | Autorizar instalação de pacote de sistema (`libavif16`) caso deseje revalidar Playwright WebKit nativo | Exige alteração no sistema operacional fora da pasta do projeto. | Pendência restrita ao motor WebKit desktop |
