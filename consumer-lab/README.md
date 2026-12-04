# `@core-zero/consumer-lab` — Pacote de Consumo `EventBook v1` (Missão 05A.1)

Laboratório TypeScript isolado do Terminal 2 para validar, sequenciar, reproduzir e cancelar apresentações de resultados sintéticos (`FCRED`, `REAL_MONEY_ENABLED = FALSE`, `LOCAL_ONLY = TRUE`) sem RNG, cálculo de apostas ou interface artística final.

## Fluxo de Consumo

```text
SyntheticOutcome -> EventBook Projector (Go) -> JSON Schema (AJV Draft 2020-12 strict)
  -> Semantic Validation (Camada B) -> PresentationConsumer / VisualOpDispatcher
  -> RendererAdapter (SVGAdapter / DOMAdapter / PixiAdapter) -> Resultado acessível
```

## Restrições Invioláveis

- **Zero RNG / zero apostas / zero saldo:** interpreta apenas `EventBook v1` previamente resolvido.
- **Imutabilidade do resultado:** falhas gráficas, `reduced_motion`, pausa, cancelamento ou replay nunca alteram `authoritative_summary` nem o hash de integridade.
- **Esmeralda Clássica:** apenas contratos e adaptadores de referência para Terminais 3 (desktop) e 4 (palcos, animações, touch >= 44px).
- **Node 24 nativo:** sem etapa obrigatória de build (`allowImportingTsExtensions`, `erasableSyntaxOnly`, `verbatimModuleSyntax`).

## Comandos Locais

```bash
# Validação completa offline do pacote e distribuição local (Terminal 2)
./scripts/t02/validate-consumer-lab.sh

# Empacotamento local versionado (.tgz + SHA-256) e teste em consumidor isolado
./scripts/t02/build-consumer-sdk-release.sh
./scripts/t02/test-consumer-sdk-install.sh

# Execução manual direta em Node 24
AJV2020_PATH="${AJV2020_PATH:-./node_modules/ajv/dist/2020.js}" node --test consumer-lab/tests/*.test.ts
AJV2020_PATH="${AJV2020_PATH:-./node_modules/ajv/dist/2020.js}" node consumer-lab/examples/demo-presentation.ts
node consumer-lab/examples/demo-studio-verification.ts
```
