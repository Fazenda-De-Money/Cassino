# Pesquisa Técnica — CORE_ZERO Mission 02: Game Engine & RNG

> **Escopo experimental:** Este documento fundamenta a arquitetura do motor de jogos experimental **CORE_ZERO** usando exclusivamente créditos virtuais (`VCRED`) sem valor financeiro real.

---

## 1. Análise das Referências Estudadas

### 1.1 `open-rgs/open-rgs`
- **Repositório:** `https://github.com/open-rgs/open-rgs` (licença MIT, runtime TypeScript/Bun com módulos matemáticos desacoplados, protocolo binário e adaptadores de plataforma/carteira).
- **Lições arquiteturais incorporadas ao CORE_ZERO:**
  1. **Sete Garantias estruturais (`specs/00-guarantees.md`):**
     - *No Money, No Honey:* estado de rodada não precede movimento financeiro; se a reserva falha, nada é gravado como liquidado.
     - *One Round, One Record:* saldo e resultado de rodada formam uma unidade atômica com chaves de idempotência explícitas.
     - *Blind Math:* a camada matemática (`MathModel.Evaluate`) recebe apenas o fluxo de aleatoriedade (`rng.Stream`) e os parâmetros validados da aposta. Ela nunca recebe saldo, tamanho da aposta, histórico de vitórias/derrotas, perfil comportamental ou relógio do sistema.
  2. **Contratos plugáveis (`PlatformAdapter` / `WalletAdapter`):** o motor central não se acopla diretamente ao banco ou implementação concreta do ledger, facilitando integração com o ledger double-entry da Missão 01.
  3. **Auditoria tamper-evident:** cada transição financeira e geração de resultado produz eventos ordenados e encadeados criptograficamente.

### 1.2 `nekzabirov/IGaming-Game-Engine` (e ecossistema público relacionado)
- **Status verificado na auditoria:** a URL exata `https://github.com/nekzabirov/IGaming-Game-Engine` retornou `HTTP 404` durante o levantamento técnico (repositório removido, renomeado ou privado).
- **Padrões documentados do ecossistema público de `nekzabirov`** (`awesome-igaming`, `Casino-Game-Aggregator` em Rust, `Provably-Fair-Casino-Games`):
  1. **Domain-Driven Design (DDD) + Arquitetura Hexagonal (Ports & Adapters):** separação rígida entre núcleo de domínio (regras matemáticas e máquina de estados) e adaptadores externos (carteira/ledger, persistência WAL, auditoria).
  2. **Consistência transacional e Double-Entry Ledger:** operações de débito/reserva e liquidação sempre idempotentes para resistir a falhas de rede, timeouts e reenvios duplicados.
  3. **Separação de sessões e ciclo de vida:** bloqueio por identificador de rodada e tratamento explícito de falhas intermediárias entre geração de resultado e crédito de retorno.

### 1.3 `dinethlive/provably-fair-rng`
- **Repositório:** `https://github.com/dinethlive/provably-fair-rng` (pacotes `rng-core` e `seed-lifecycle`, documentação `PRD.md` e `GAPS.md`).
- **Mecanismos técnicos aproveitados diretamente:**
  1. **Derivação via HMAC-SHA256 com cursor:**
     $$\text{digest} = \text{HMAC-SHA256}(\text{key} = \text{serverSeed},\; \text{msg} = \text{clientSeed} : \text{nonce} : \text{cursor})$$
     Os 32 bytes resultantes são fatiados em 4 blocos big-endian de 8 bytes (`uint64`). Caso o processo de *rejection sampling* esgote os 4 blocos disponíveis em um mesmo sorteio ou rodada multi-draw (como nos 3 rolos do slot), incrementa-se o `cursor` (`0, 1, 2, ...`) e gera-se um novo bloco HMAC sem alterar o `nonce` da rodada.
  2. **Atomicidade do `nonce` sob concorrência:** sem exclusão mútua por par de sementes (`seedPair`), duas requisições concorrentes podem ler o mesmo `nonce` e produzir resultados duplicados. O CORE_ZERO impõe trava exclusiva (`sync.Mutex`) por `SeedPair` + registro de `usedNonces` para garantir estrita monotonicidade e não-reutilização.
  3. **Semântica de `clientSeed` vazio vs ausente (`docs/GAPS.md` §A5):**
     - `clientSeed` explícito como string vazia `""` é honrado como escolha do usuário (`clientSeedSource = "player"`).
     - `clientSeed` ausente (`nil` / não fornecido) aciona geração automática via CSPRNG (`crypto/rand`) com registro `clientSeedSource = "system-default"`.
  4. **Cadeia de hash (`prevHash`) no log de auditoria:** cada registro inclui o hash SHA-256 encadeado ao registro anterior, permitindo verificação de integridade *append-only*.

### 1.4 `numpy/numpy` e `scipy/scipy`
- **Referências:** `https://github.com/numpy/numpy` e `https://github.com/scipy/scipy`.
- **Uso no simulador Monte Carlo (`sim/`):**
  - `numpy.random.Generator(numpy.random.PCG64(numpy.random.SeedSequence(seed)))`: oferece período de $2^{128}$, excelente velocidade vetorizada e reprodutibilidade exata em simulações de até $10^7$ rodadas por modelo em chunks de memória controlada.
  - **Restrição crítica:** `PCG64` NÃO é criptograficamente seguro (seu estado interno pode ser reconstruído a partir de saídas consecutivas). Portanto, seu uso é estritamente confinado à ferramenta de simulação estatística offline, nunca ao runtime do Game Engine.
  - `scipy.stats.chisquare`, `scipy.stats.binomtest`, `scipy.stats.norm`: testes de aderência Qui-Quadrado, testes binomiais exatos e quantis normais para intervalos de confiança.

### 1.5 `pkg.go.dev/crypto/rand`
- **Referência:** `https://pkg.go.dev/crypto/rand` (Go 1.26).
- **Mecanismos do runtime Go:**
  - `crypto/rand.Read` delega diretamente ao CSPRNG do kernel do sistema operacional: `getrandom(2)` no Linux, `arc4random_buf(3)` em macOS/OpenBSD e `ProcessPrng` no Windows — eliminando riscos de esgotamento de descritores de arquivo ou estados de userspace sem re-seeding adequado.
  - `crypto/rand.Int(rand.Reader, max)` implementa internamente **rejection sampling** baseado no comprimento em bits de `max`, garantindo distribuição perfeitamente uniforme em $[0, \text{max})$ sem *modulo bias*.
  - A geração de `serverSeed` (32 bytes = 256 bits) e `clientSeed` padrão (16 bytes = 128 bits) no CORE_ZERO usa exclusivamente `crypto/rand.Read`, com zero dependências de `math/rand` ou `math/rand/v2` no runtime normal.

---

## 2. Fundamentos Criptográficos e Matemáticos

### 2.1 CSPRNG vs PRNG Não-Criptográfico
| Propriedade | CSPRNG (`crypto/rand` + `HMAC-SHA256`) | PRNG Não-Criptográfico (`PCG64` / `MT19937`) |
| --- | --- | --- |
| Imprevisibilidade (Next-bit test) | Computacionalmente inviável prever saída futura sem a chave | Estado interno recuperável após observar $k$ saídas |
| Entropia inicial | 256 bits via kernel (`getrandom(2)`) | Semente inteira para reprodutibilidade |
| Uso permitido no CORE_ZERO | **Runtime de produção e sorteio real** | **Apenas simulação Monte Carlo (`sim/`)** |

### 2.2 Modulo Bias e Rejection Sampling
Seja um gerador uniforme sobre $M = 2^{64}$ inteiros sem sinal $\{0, 1, \dots, 2^{64}-1\}$ e uma faixa alvo $b \in \mathbb{N}^*$. Se aplicarmos diretamente $v \bmod b$ quando $b \nmid 2^{64}$:

$$2^{64} = q \cdot b + r, \quad \text{com } q = \lfloor 2^{64}/b \rfloor \text{ e } r = 2^{64} \bmod b \in [1, b-1]$$

Então os $r$ primeiros valores $\{0, \dots, r-1\}$ ocorrem $q + 1$ vezes, enquanto $\{r, \dots, b-1\}$ ocorrem apenas $q$ vezes. O viés relativo máximo é $\frac{1}{q} \approx \frac{b}{2^{64}}$, que se torna crítico sempre que $b$ é grande ou o espaço amostral por bloco é pequeno (ex.: `uint8` com $M = 256$ e $b = 6$ dá $256 = 42 \cdot 6 + 4$: valores $0..3$ têm probabilidade $43/256 \approx 16{,}80\%$ contra $42/256 \approx 16{,}41\%$ para $4..5$).

**Solução exata (Rejection Sampling):**
Definimos o limiar de rejeição:

$$\text{threshold} = (2^{64} \bmod b) = \text{uint64}(-b) \bmod b$$

Descartamos qualquer candidato $v < \text{threshold}$ e aceitamos o primeiro $v \ge \text{threshold}$, retornando $v \bmod b$. O conjunto aceito possui tamanho $2^{64} - r = q \cdot b$, múltiplo exato de $b$:

$$P(Y = y) = \frac{q}{q \cdot b} = \frac{1}{b}, \quad \forall y \in \{0, \dots, b-1\}$$

Não há aproximação nem perda de qualidade: a uniformidade é matematicamente exata.

### 2.3 Commit-Reveal, Seed Lifecycle e Unicidade de Nonce
1. **Commit:** Ao criar um `SeedPair`, o `CryptoProvider` gera `serverSeed` (256 bits via `crypto/rand.Read`), calcula `serverSeedHash = SHA-256(serverSeed)` e publica apenas `serverSeedHash`. O plaintext nunca sai do provedor nem entra no log de auditoria enquanto `State == ACTIVE`.
2. **Execução:** Para cada rodada, o provedor adquire trava exclusiva no `SeedPair`, incrementa `nonce` monotonicamente (`1, 2, 3, ...`), verifica que `nonce` nunca foi utilizado naquele par e instancia `HMACStream(serverSeed, clientSeed, nonce)`.
3. **Rotate & Reveal:** Ao rotacionar a semente, a semente antiga passa atomicamente para `State = REVEALED` (impedindo novos sorteios), seu plaintext é revelado e um novo `SeedPair` é criado com nova entropia de `crypto/rand`, verificando que o hash jamais foi usado anteriormente (`usedSeedHashes`).
4. **Verificação independente:** Qualquer auditor externo (`OutcomeVerifier`) confirma:
   - `SHA-256(revealedServerSeed) == committedServerSeedHash` (comparação em tempo constante via `crypto/subtle.ConstantTimeCompare`);
   - Re-derivação exata de cada `DrawRecord` em `HMAC-SHA256`;
   - Re-avaliação determinística do modelo matemático versionado e do `payout`.

### 2.4 Métricas Probabilísticas, Variância e Intervalos de Confiança
Para um modelo cuja variável aleatória de retorno por 1 unidade apostada é $R = \text{Payout} / \text{Stake}$:

- **Expected Value / RTP Teórico:** $\text{RTP} = E[R] = \sum_{i} p_i \cdot m_i$
- **House Edge:** $\text{HE} = 1 - E[R]$
- **Variância:** $\text{Var}(R) = E[R^2] - (E[R])^2 = \sum_{i} p_i \cdot m_i^2 - \text{RTP}^2$
- **Desvio Padrão:** $\sigma = \sqrt{\text{Var}(R)}$
- **Intervalo de Confiança Assintótico (Teorema Central do Limite) para $N$ rodadas i.i.d.:**
  $$\text{IC}_{1-\alpha} = E[R] \pm z_{1-\alpha/2} \frac{\sigma}{\sqrt{N}}$$
  Onde $z_{0.975} \approx 1.959964$ (95%) e $z_{0.995} \approx 2.575829$ (99%). Modelos de alta variância como `roulette_eu` (`STRAIGHT`, $\sigma \approx 5.8378$) e `slots_3x1` ($\sigma \approx 5.2664$) exigem cerca de $35\times$ mais rodadas que `coinflip` ($\sigma = 0.98$) para atingir a mesma largura de intervalo de confiança de RTP.

### 2.5 Testes Estatísticos de Aleatoriedade vs Segurança Criptográfica
- **Qui-Quadrado de Pearson ($\chi^2$):** $\chi^2 = \sum_{i=1}^{k} \frac{(O_i - E_i)^2}{E_i}$ com $k - 1$ graus de liberdade, respeitando a **regra de Cochran** ($E_i \ge 5$ em $\ge 80\%$ das células e nenhuma célula com $E_i < 1$; no simulador, quando $N = 100.000$ gera $E_{\text{TRIPLE\_SEVEN}} \approx 3.05 < 5$ no `slots_3x1`, agrupamos os dois tiers mais raros em uma célula composta para manter validade assintótica do teste).
- **Teste Binomial Exato (`binomtest`)** e **Total Variation Distance ($\text{TVD} = \frac{1}{2}\sum_i |\hat{p}_i - p_i|$)**.
- **Referências normativas externas:** **NIST SP 800-22** (15 testes estatísticos para geradores binários criptográficos) e **TestU01** (*SmallCrush*, *Crush*, *BigCrush*).
- **Ressalva fundamental:** passar em $\chi^2$, NIST SP 800-22 ou TestU01 **NÃO certifica segurança criptográfica**. Geradores lineares não-criptográficos como *Mersenne Twister* ou *PCG64* podem obter $p$-valores uniformes em baterias estatísticas e ainda assim serem totalmente previsíveis por um atacante após observar um pequeno prefixo de saídas. A segurança criptográfica deriva da primitividade criptográfica (`crypto/rand` + `HMAC-SHA256`), isolamento de entropia e controle de ciclo de vida das sementes — nunca apenas da estatística descritiva.

---

## 3. Padrão RTS 7 da UK Gambling Commission

Mapeamento direto dos requisitos técnicos da **Remote Gambling and Software Technical Standards (RTS 7 — Generation of random outcomes)** para a arquitetura do CORE_ZERO:

| Requisito RTS 7 | Exigência Normativa | Implementação no CORE_ZERO |
| --- | --- | --- |
| **RTS 7A** | Resultados "aceitavelmente aleatórios", uniformes, imprevisíveis e sem comportamento adaptativo/compensado | `CryptoProvider` com `crypto/rand` (256 bits) + `HMAC-SHA256` + *rejection sampling* exato; ausência total de leitura de saldo, histórico ou perfil de jogador no RNG e nos modelos (*Blind Math*) |
| **RTS 7B** | Implementação fiel às regras/paytables e consumo estritamente em ordem dos números gerados sem descarte seletivo | `Stream` registra `DrawRecord` ordenado a cada chamada; `MathModel.Evaluate` consome exatamente os sorteios definidos em sua especificação sem pular/rejeitar resultados por valor de pagamento |
| **RTS 7C** | Proibição de *fake near-misses* e fidelidade probabilística com dispositivos físicos simulados | Sem pós-processamento visual enganoso; `coinflip` ($1/2$), `dice` ($1/6$), `roulette_eu` ($1/37$) modelam exatamente os espaços uniformes físicos; `slots_3x1` usa rolos virtuais explícitos, fixos e auditáveis |
| **RTS 7D** | Imutabilidade de regras, probabilidades e paytables enquanto o jogo estiver ativo | `model.Registry` imutável após `Freeze()`, versões explícitas (`v1.0.0`), `SpecDigest` SHA-256 gravado em cada `RoundRecord` e exigido pelo `OutcomeVerifier` |
| **RTS 7E** | Exibição clara e precisa do resultado e detalhes da aposta | `RoundRecord` armazena `BetParams`, `Stake`, `Outcome` (símbolos/número/face, multiplicador fracionário exato), `Payout` e prova criptográfica verificável |

---

## 4. Separação Arquitetural de Segurança

1. **Zero dependência de interface web:** todos os pacotes em `internal/` são bibliotecas puras Go; a CLI é apenas um consumidor substituível.
2. **Anti-manipulação de frontend:** `PlayRequest` aceita somente identificadores de modelo, valor de aposta inteiro válido e `BetParams` validados por *allowlist* estrita (qualquer tentativa de enviar `rtp`, `multiplier`, `payout`, `outcome` ou `server_seed` é rejeitada antes de tocar o ledger).
3. **Sementes de teste isoladas:** `internal/rng/detrng` é um pacote separado usado apenas por `*_test.go` e `cmd/test-vectors`; o runtime normal (`internal/engine` e `cmd/engine-cli`) não o importa em hipótese alguma (verificado em build/CI com `go list -deps`).

---

## 5. Integração com o Ledger da Missão 01 (`core-zero-financial-core`)

O repositório irmão `../core-zero-financial-core` implementa o ledger *double-entry* da Missão 01 em moeda experimental `FCRED` com endpoints HTTP `/v1/*` e chaves obrigatórias `Idempotency-Key`. O `wallet.Adapter` foi projetado sobre esse contrato exato:

1. **Reserva pré-sorteio:** `POST /v1/reservations` (jogador → `system:house`, `currency: "FCRED"`, `reference_id: round_id`, `Idempotency-Key: reserve:<round_id>`).
2. **Liquidação pós-sorteio:**
   - `POST /v1/reservations/{reservation_id}/capture` com `Idempotency-Key: settle:<round_id>:capture` (consolida o stake reservado);
   - quando `payout > 0`, `POST /v1/transfers` de `system:house` → jogador com `Idempotency-Key: settle:<round_id>:payout`.
3. **Estorno pré-sorteio:** `POST /v1/reservations/{reservation_id}/release` com `Idempotency-Key: cancel:<round_id>`.
4. **Adaptador local double-entry (`internal/ledger` + `wallet.LedgerAdapter`):** espelha os mesmos invariantes (`FCRED`, soma de lançamentos `== 0`, idempotência por chave+hash de payload) para execução offline, testes adversariais e benchmarks sem dependência de Docker/PostgreSQL, enquanto `wallet.Mission01HTTPAdapter` conecta diretamente ao servidor HTTP da Missão 01.
