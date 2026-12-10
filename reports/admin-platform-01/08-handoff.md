# Handoff

## Estado
Branch `feat/admin-platform-01` a partir de `9c7342fd` (INTEGRATION-RC-02). Commits locais, sem push/merge/deploy. Baseline congelado intacto.

## Como subir a prévia (loopback, descartável)
```
S=/home/curto-circuito/Documentos/DEV/.cassino-admin-platform-01-stack
$S/stack.sh init      # PG/Redis/FC/GE descartáveis, segredos gerados localmente (secrets.env 0600)
$S/stack.sh build     # next build Backoffice + Player
$S/stack.sh start     # Player :4022 · Backoffice :4023
$S/stack.sh review    # Review Hub :4024 (este diretório)
$S/stack.sh totp admin.one@lab.igaming.test
$S/stack.sh stop
```
Reproduzir a verificação: `node scripts/e2e.mjs` (artes de teste: `node scripts/mkart.mjs <dir>`).

## Para o Terminal A
Ver `03-permissions-manifest.md`: trocar o mapa interino pelas permissões do SECURITY-03 após a integração.

## Para o Terminal B
Nenhum arquivo do Terminal B foi editado. Pedido: expor `analytics_opt_in` nas preferências/privacidade; o beacon (`apps/player/src/components/telemetry/TelemetryBeacon.tsx`) já tem o ponto único `optedOut()` para consultar.

## Navegação compartilhada
`03b-admin-navigation-routes.json` (rótulos propostos; rotas já existem).

## Próximas missões sugeridas
1. Integrar SECURITY-03 e trocar o mapa de capacidades.
2. Ligar categorias/capas ao catálogo do Player após aprovação do proprietário.
3. Agendar purga de órfãos e retenção via job.
