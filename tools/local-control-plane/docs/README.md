# CORE_ZERO — Local Control Plane CLI (`tools/local-control-plane`)

CLI estritamente local (`LOCAL_ONLY = TRUE`, `127.0.0.1`) para inspeção, supervisão de processos próprios, monitoramento real e diagnóstico dos serviços do ecossistema `CORE_ZERO`.

## Comandos

- `pnpm run cp -- status [--json]`
- `pnpm run cp -- inventory [--json]`
- `pnpm run cp -- start [--service <id>] [--json]`
- `pnpm run cp -- stop [--service <id>] [--json]`
- `pnpm run cp -- restart [--service <id>] [--json]`
- `pnpm run cp -- health [--json]`
- `pnpm run cp -- doctor [--json]`
- `pnpm run cp -- logs [--service <id>] [--lines 40] [--json]`
- `pnpm run cp -- test [--suite smoke|contracts|recovery|security|live-financial|all] [--json]`
- `pnpm run cp -- report [--json]`

## Garantias de Segurança

1. **Zero encerramento global:** `stop` e `restart` atuam exclusivamente sobre PIDs registrados sob posse em `.local-control-plane/owned-pids.json` validados via `/proc/<pid>/cmdline`. Processos iniciados por outros terminais são preservados e retornam `REFUSED_EXTERNAL_UNOWNED`.
2. **Módulos ausentes não são iniciados:** Serviços em estado `NOT_CONFIGURED` (`player-frontend`, `prometheus`) são ignorados no `start`.
3. **Zero segredos versionados:** `config/services.manifest.json` e `config/env.template` nunca carregam tokens, senhas ou chaves.
