# 09 — Verificação Realista de Performance (Multi-Amostra CDP)

## 1. Preservação da Medição Baseline Anterior

A medição anterior (`00-execution-summary.md`, amostra única desktop sem throttling) permanece preservada como referência histórica: `LCP = 172 ms`, `CLS = 0.0008`, `ttfLoaded = false`, `woff2Loaded = true`, `pixiInHomeChunks = false`.

## 2. Reexecução Multi-Amostra (`5+5+5` Execuções em Build de Produção `:3522`)

Medido via Chrome DevTools Protocol (`Performance.enable`, `Network.enable`, `Emulation.setCPUThrottlingRate`, `Network.emulateNetworkConditions`) com clique real em filtro para captura de INP:

| Métrica | Desktop Cold (`1440x900`, 5x) | Desktop Warm (`1440x900`, 5x) | Mobile Throttled (`390x844`, 4x CPU + Fast 3G `1.6Mbps / 750Kbps / 150ms`, 5x) |
|---|---|---|---|
| **LCP (ms)** | Med **`152`** (`144–156`) | Med **`160`** (`160–172`) | Med **`3216`** (`3192–3232`) — *acima de 2500ms sob Fast 3G* |
| **CLS** | Med **`0.0014`** (`0.0008–0.0014`) | Med **`0.0008`** (`0.0008–0.0008`) | Med **`0.0010`** (`0.0010–0.0010`) |
| **TBT (ms)** | Med **`0`** (`0–0`) | Med **`0`** (`0–0`) | Med **`106`** (`100–109`) |
| **INP (ms)** | Med **`32`** (`32–48`) | Med **`32`** (`32–48`) | Med **`32`** (`32–40`) |
| **Bytes Transferidos** | Med **`1.31 MB`** (`1.310.981–1.312.113 B`) | Med **`83.3 KB`** (`83.304 B`) | Med **`1.11 MB`** (`1.110.813 B`) |
| **Requests** | Med **`83`** (`82–83`) | Med **`82`** (`82–82`) | Med **`66`** (`66–66`) |
| **JSHeapUsedSize** | Med **`7.49 MB`** (`7.48–7.80 MB`) | Med **`7.80 MB`** (`7.77–7.81 MB`) | Med **`7.32 MB`** (`7.30–7.33 MB`) |
| **Fontes Baixadas** | `UbuntuSans_Variable.woff2` (`0` `.ttf`) | Idem | Idem |

## 3. Análise e Ressalvas Críticas

- Em loopback Desktop (frio e quente), LCP fica abaixo de `175 ms`, TBT é `0 ms` e `CLS` fica em `<= 0.0014`, sem download de `.ttf` nem vazamento de `pixi.js` para a Home.
- **Limitação objetiva:** sob simulação realista Mobile `4x CPU + Fast 3G`, o LCP mediano sobe para **`3.216 ms`** devido a `1,11 MB` iniciais (principalmente artes WebP do carrossel hero e capas iniciais). Não se deve generalizar o número de `152–172 ms` de loopback local como se fosse LCP real de usuário móvel 3G/4G em produção; otimização adicional de peso/dimensão das imagens hero entra como recomendação pós-integração.
