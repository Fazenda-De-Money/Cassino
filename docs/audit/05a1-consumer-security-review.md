# Auditoria Dupla — Missão 05A.1 (`@core-zero/consumer-lab`)

> **Escopo:** Auditoria de segurança, contratos e concorrência do pacote [`consumer-lab/`](../../consumer-lab/), validadores Python/AJV e integração read-only com `simservice`. **Política:** `LOCAL_ONLY = TRUE`, `REAL_MONEY_ENABLED = FALSE`.

---

## 1. Revisão 1 — Segurança de Entradas, Schemas, Segredos e Recursos

1. **Fronteira de entrada não confiável ([`parser.ts`](../../consumer-lab/src/parser.ts)):**
   - Scanner léxico RFC 8259 executa **antes** de `JSON.parse`: bloqueia payloads `> 64 KiB` ou profundidade `> 16`, chaves duplicadas (`DUPLICATE_KEY`), chaves sensíveis + `__proto__`/`constructor`/`prototype` (`SECRET_LEAK`), `null` (`SCHEMA_VIOLATION`), floats/negativos/zeros à esquerda e inteiros `> 9007199254740991` via `BigInt` (`NUMERIC_SAFETY`).
2. **Validação em duas camadas ([`structural.ts`](../../consumer-lab/src/structural.ts), [`semantic.ts`](../../consumer-lab/src/semantic.ts)):**
   - Camada A com AJV `8.20.0` (`strict: true`, Draft 2020-12) e Python `jsonschema 4.26.0`; Camada B valida `spec_digest`, versões v1, paytables dos 4 modelos, racionais irredutíveis (`gcd === 1`), `BigInt` payout e `seq = 0..5` contíguo sem duplicação.
3. **Achado Real 1 (Corrigido em `be1544f`) — `evaluateVerificationEvidence` em [`studio.ts`](../../consumer-lab/src/studio.ts):**
   - *Problema:* evidências omitidas (`undefined` em `hasSeedCommitment`, `hasRevealedSeedAfterRotation`, `hasRoundReceipt` ou `modelId`/`specDigest`) podiam não entrar em `missingEvidence`, e divergências em `draws_match`/`payout_match` caíam em `PARTIAL` em vez de `INCOMPATIBLE`.
   - *Correção:* checagem positiva estrita (`!== true`) e classificação imediata de qualquer mismatch do relatório como `INCOMPATIBLE`, reservando `PARTIAL` apenas para evidências incompletas.

## 2. Revisão 2 — Concorrência, Corridas, Ciclo de Vida, Replay e Go/TS

1. **Troca rápida e corridas ([`controller.ts`](../../consumer-lab/src/controller.ts)):**
   - Controle geracional `runGeneration++` cancela timers da geração anterior e garante que execuções antigas retornem `SUPERSEDED` sem tocar na máquina de estados ou adapter da execução corrente (`0` `unhandledRejection` em `Promise.all` + `AbortController`).
2. **Achado Real 2 (Corrigido na `PR-T02-054`) — Sincronização de `ControlledClock` + estado `PAUSED`:**
   - *Problema:* avançar `ControlledClock` antes da drenagem de microtasks ou finalizar sequência PBT no estado `PAUSED` mantinha a promise pendente indefinidamente.
   - *Correção:* drenagem iterativa `runWithControlledClock` em testes/demos e retomada controlada em `PBT 3`, encerrando com `activeTimers === 0`, `activeStateListeners === 0`, `activeTextures === 0`, `activeTickers === 0`.
3. **Replay, cancelamento e compatibilidade Go/TS:**
   - Replay reutiliza o envelope `deepFreezeClone` somente-leitura (`REPLAY_NOT_ALLOWED` se `replayable === false`), sem nova amostragem; cancelamento pré-revelação transita para `CANCELLED` e pós-revelação faz snap final preservando `authoritative_summary`.
   - Paridade verificada 1:1 com as 8 fixtures congeladas, 7 positivas do Go, 8 rejeitadas do Go, 4 positivas e 10 negativas do consumidor.

## 3. Resultado dos Scanners Locais

| Ferramenta | Alvo | Resultado Observado |
| --- | --- | --- |
| `tsc 5.9.3` (`strict` + `erasableSyntaxOnly`) | `consumer-lab/{src,tests,examples}` | `TSC_TYPECHECK_OK` (`0` erros) |
| `node --test` (Node `v24.23.0`) | `consumer-lab/tests/*.test.ts` | `22/22` `pass` (`5` suites, `0` fail, `289.79 ms`) |
| `jsonschema 4.26.0` (Python offline) | `validate-consumer-contracts.py` + `validate-projector-contracts.py` | `19/19` pos + `10/10` neg consumer; `15/15` + `8/8` projector |
| `AJV 8.20.0` (`strict: true`) + `BigInt` | `validate-projector-ajv.mjs` | `15/15` pos + `8/8` neg + `MAX_SAFE_INTEGER` OK |
| `go test -race -count=1 ./...` & `go vet` | Todo repositório Go (`14` pacotes c/ testes) | `100% ok`, `NO_DETRNG` |
| `govulncheck` & `gosec` | Código Go | `0` vulnerabilidades / `0` achados |
| `Semgrep 1.188.0` (offline, `14` regras) | Go + Python + JS + `consumer-lab/{src,examples}` (`68` arquivos) | `0` findings |
| `Bandit 1.9.4` (offline) | `sim/simulator` (`1.333` linhas) | `0` issues |
| `CodeQL CLI` | — | **`UNAVAILABLE`** (CLI ausente no ambiente local) |
