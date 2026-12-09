# 21 — Previews locais e evidências

| URL | O quê | Acesso |
|---|---|---|
| http://127.0.0.1:3622 | Player integrado | cadastre uma conta sintética (senha ≥ 12 caracteres) |
| http://127.0.0.1:3623/login | Backoffice | `admin.one@lab.igaming.test`. A senha é `IGC_LAB_DEFAULT_PASSWORD` em `secrets.env`, e o TOTP sai de `stack.sh totp` |
| http://127.0.0.1:3624/review/ | Página de revisão temporária | relatórios, screenshots e vídeos |

- Screenshots: `screenshots/` (01–25 + `vp-*`).
- Vídeos: `videos/` (5 fluxos).
- Logs e JSON brutos: `evidence/`.
- Os hashes de tudo estão em `checksums.sha256`.
- A página de revisão e os binários **não** são versionados. A página é removida com `stack.sh stop`.
