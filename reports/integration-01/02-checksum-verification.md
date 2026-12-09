# 02 — Hashes e checksums

Evidência: `evidence/checksums.txt` (executado com `LC_ALL=C sha256sum -c`).

| Pacote | Fonte | Resultado |
|---|---|---|
| `reports/security-remediation/terminal-a-01b` | árvore rastreada `b66d913a` | 22/22 OK |
| `reports/integration-readiness/terminal-a` | árvore rastreada `b66d913a` | 13/13 OK |
| Terminal B 02B | `git archive e1347134` | 18/18 arquivos rastreados OK; 20 artefatos (screenshots/vídeos) ausentes por não serem rastreados |
| Terminal B 02B | worktree de B (somente leitura) | 38/38 OK |

> Checksum válido prova integridade dos artefatos, **não** a segurança do código. Nenhum arquivo foi alterado para "passar" nos hashes.
