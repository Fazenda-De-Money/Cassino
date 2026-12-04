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
# Typecheck offline (TSC 5.9.3 local)
/home/curto-circuito/Documentos/DEV/core-zero/node_modules/.bin/tsc \
  -p consumer-lab/tsconfig.json \
  --typeRoots /home/curto-circuito/Documentos/DEV/core-zero/node_modules/.pnpm/@types+node@24.19.4/node_modules/@types

# Testes completos TypeScript (unitários, cenários, PBT, concorrência, Go/TS, estúdio)
AJV2020_PATH=/home/curto-circuito/Documentos/DEV/core-zero/node_modules/.pnpm/ajv@8.20.0/node_modules/ajv/dist/2020.js \
  node --test consumer-lab/tests/*.test.ts

# Demonstrações executáveis
AJV2020_PATH=/home/curto-circuito/Documentos/DEV/core-zero/node_modules/.pnpm/ajv@8.20.0/node_modules/ajv/dist/2020.js \
  node consumer-lab/examples/demo-presentation.ts

node consumer-lab/examples/demo-studio-verification.ts
```
