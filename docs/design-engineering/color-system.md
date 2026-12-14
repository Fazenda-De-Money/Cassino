# Color Engineering com OKLCH — NobreBet

## Conversão Exata das Cores Oficiais (sRGB → OKLCH)
Calculada matematicamente via espaço linear sRGB → LMS → OKLab → OKLCH:
- `GRAPHITE_DEEP` (`#121212`): `oklch(0.1822 0 0)`
- `GRAPHITE_SURFACE` (`#1C1E21`): `oklch(0.2336 0.0056 258.3)`
- `GRAPHITE_CARD` (`#25282C`): `oklch(0.2757 0.0075 258.3)`
- `GRAPHITE_BORDER` (`#34383E`): `oklch(0.3401 0.0104 258.3)`
- `BRONZE_PRIMARY` (`#B88245`): `oklch(0.6417 0.1049 67.3)`
- `BRONZE_LIGHT` (`#E4B779`): `oklch(0.8072 0.0975 74.1)`
- `BRONZE_DARK` (`#7A4A1E`): `oklch(0.4494 0.0882 59.8)`
- `METALLIC_SILVER` (`#B8B8B8`): `oklch(0.7826 0 0)`
- `IVORY` (`#F2EDE7`): `oklch(0.9482 0.0101 75.4)`

## Regras de Contraste & Fallback
- Todos os tokens definem fallback sRGB antes de `oklch(...)` e gradientes `in oklch` protegidos por `@supports`.
- No tema claro, bronze de texto utiliza `BRONZE_DARK` (`#7A4A1E`, contraste > 7:1 sobre `#FFFFFF`), nunca `BRONZE_LIGHT`.
