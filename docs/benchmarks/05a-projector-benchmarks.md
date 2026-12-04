# Benchmarks e Medições Reais — `internal/projector` (Missão 05A)

> **Ambiente medido:** `go version go1.26.11 linux/amd64`, CPU `AMD Ryzen 7 5700G with Radeon Graphics` (16 threads lógicos), execução local (`LOCAL_ONLY = TRUE`).

---

## 1. Metodologia e Amostragem

1. **Benchmarks de latência, alocação, memória e concorrência:**
   - Comando: `mise exec -- go test -run=^$ -bench=. -benchmem -count=5 ./internal/projector`
   - Amostras: `5` rodadas independentes por benchmark (`-benchtime=1s` padrão do Go; `b.N` automático variando de ~5.5k iterações em `ValidateRawJSON` até ~610k em `ProjectParallel`).
   - Estatísticas reportadas abaixo: mínimo / mediana / máximo de `ns/op`, além de `B/op` e `allocs/op`.
2. **Tamanho dos payloads JSON:**
   - Comando: `mise exec -- go test -v -run=TestPayloadSizeReport ./internal/projector`
   - Mede exatamente `len(bytes)` da saída determinística de `ProjectJSON` em modo compacto (`indent=false`) e indentado (`indent=true`).
3. **Determinismo sob concorrência (`-race`):**
   - Comando: `mise exec -- go test -race -count=1 -v -run=TestProjectConcurrentDeterminism ./internal/projector`
   - Carga: `64` goroutines × `100` iterações (`6.400` projeções paralelas) combinando todos os 4 modelos (`coinflip`, `dice`, `roulette_eu`, `slots_3x1`) e os 6 modos de apresentação (`normal`, `simplified`, `reduced_motion`, `interrupted`, `cancelled_pre_reveal`, `replay`).

---

## 2. Resultados Medidos — Projeção, Validação e Concorrência

| Benchmark | Amostras (`N` médio) | Min (`ns/op`) | Mediana (`ns/op`) | Max (`ns/op`) | Memória (`B/op`) | Alocações (`allocs/op`) |
|---|---:|---:|---:|---:|---:|---:|
| `BenchmarkProjectCoinFlip-16` | ~175.523 | 6.627 | 6.677 | 6.753 | 2.468 | 50 |
| `BenchmarkProjectDice-16` | ~161.283 | 7.227 | 7.254 | 7.311 | 2.748 | 60 |
| `BenchmarkProjectRoulette-16` | ~149.577 | 7.801 | 7.818 | 8.006 | 3.045 | 63 |
| `BenchmarkProjectSlots-16` | ~138.669 | 8.435 | 8.480 | 8.508 | 3.582 | 73 |
| `BenchmarkProjectJSONSlots-16` | ~89.999 | 12.952 | 13.067 | 13.125 | 6.528 | 76 |
| `BenchmarkProjectParallel-16` | ~614.474 | 1.801 | 1.837 | 1.846 | 3.058 | 63 |
| `BenchmarkValidateEventBook-16` | ~276.581 | 4.154 | 4.185 | 4.245 | 1.285 | 31 |
| `BenchmarkValidateRawJSON-16` | ~5.588 | 196.455 | 198.662 | 199.076 | 66.743 | 1.735 |

- **`TestProjectConcurrentDeterminism` (`-race`):** `PASS` em `0.18s` (total pacote `1.201s`), `0` data races, `6.400/6.400` saídas byte-a-byte idênticas ao baseline.

---

## 3. Tamanho dos Payloads (`EventBook` v1)

| Cenário (`model_mode`) | Compacto (`bytes`) | Indentado (`bytes`) | Teto Máximo Configurado |
|---|---:|---:|---:|
| `coinflip_normal` | 2.228 | 2.942 | 65.536 (`64 KiB`) |
| `dice_normal` | 2.202 | 2.915 | 65.536 (`64 KiB`) |
| `roulette_normal` | 2.244 | 2.957 | 65.536 (`64 KiB`) |
| `roulette_simplified` | 2.240 | 2.946 | 65.536 (`64 KiB`) |
| `slots_normal` | 2.299 | 3.105 | 65.536 (`64 KiB`) |
| `slots_reduced_motion` | 2.303 | 3.109 | 65.536 (`64 KiB`) |

Todos os envelopes ocupam ~`2,2–2,3 KiB` compactos (`~3,5%` do teto de `64 KiB`).

---

## 4. Limitações Explícitas

1. Medições realizadas em máquina de desenvolvimento local (`Ryzen 7 5700G`), sujeitas a variação térmica/scheduler do SO.
2. O projetor é puro e sem I/O por construção; os números não incluem latência de rede, transporte HTTP nem renderização WebGL/DOM no navegador (Terminais 3 e 4).
3. `ValidateRawEventBookJSON` (~`198,7 µs`, `66,7 KiB`) prioriza inspeção lexical de chaves duplicadas, ausência de floats/segredos e `DisallowUnknownFields` sobre alocação mínima na borda de entrada não confiável.
