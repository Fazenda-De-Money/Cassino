# 06B — Compatibilidade Browser-Safe do Consumer SDK

- **Missão:** `CORE_ZERO — MISSION 06B` (Terminal 2)
- **PRs vinculados:** `PR-T02-060` (`427acfd`), `PR-T02-061` (`495915f`, `bf94402`)

## 1. Separação Estrita Browser vs Node

| Entrypoint | Arquivo compilado | Escopo | Builtins Node (`node:*`, `process`, `Buffer`, `require`, `createRequire`) |
| --- | --- | --- | --- |
| `@core-zero/consumer-lab` (`.`) | `dist/index.js` + `dist/index.d.ts` | Browser / Bundler / ESM | **0** (proibido e verificado) |
| `@core-zero/consumer-lab/browser` | `dist/index.js` + `dist/index.d.ts` | Browser / React / Mobile | **0** (proibido e verificado) |
| `@core-zero/consumer-lab/node` | `dist/node-ajv.js` + `dist/node-ajv.d.ts` | Node / CI / Testes locais | Permitido (`node:module`, `node:fs`, `node:path`) para carregar AJV 2020-12 e schemas locais |

## 2. Build Determinístico Sem Paths de Host

Em `scripts/t02/build-consumer-sdk-release.sh` e `consumer-lab/tsconfig.build.json`:
- Staging isolado converte especificadores relativos `./*.ts` para `./*.js` antes da compilação `tsc` (`allowImportingTsExtensions: false`, `declaration: true`, `declarationMap: false`, `sourceMap: false`).
- Tanto os `.js` quanto os `.d.ts` empacotados contêm importações ESM válidas (`.js`) sem mapfiles nem caminhos absolutos de máquina.

## 3. Evidências de Compatibilidade e Auditoria do Tarball

1. **Teste estático no repositório (`consumer-lab/tests/browser-compat.test.ts`):**
   - Valida que nenhum arquivo de `consumer-lab/src/` (exceto `node-ajv.ts`) contém `node:*`, `process.`, `Buffer`, `require(` ou `createRequire`.
2. **Auditoria do conteúdo empacotado (`scripts/t02/test-consumer-sdk-install.sh` → `TARBALL_AUDIT_OK`):**
   - Instala `core-zero-consumer-lab-0.2.0.tgz` em diretório temporário offline (`/tmp/cz-sdk-consumer-*`).
   - Varre `dist/`, `README.md`, `package.json`, `schemas/`, `fixtures/` garantindo ausência de paths `/home/`, `/Users/`, tokens ou segredos.
3. **Execução e Typecheck em Consumidor Isolado Offline:**
   - Runtime Browser ESM (`@core-zero/consumer-lab/browser`): `CONSUMER_TMP_BROWSER_OK`.
   - Runtime Node + AJV (`@core-zero/consumer-lab/node`): `CONSUMER_TMP_NODE_OK: 19/19 fixtures`.
   - TypeScript Browser estrito (`"types": []`, `"lib": ["ES2023", "DOM"]`, `"moduleResolution": "Bundler"`): `CONSUMER_TMP_BROWSER_TYPES_OK` — comprova consumo completo no browser **sem** `@types/node`.
   - TypeScript Node estrito (`"module": "NodeNext"`, `"moduleResolution": "NodeNext"`): `CONSUMER_TMP_TYPES_OK`.
