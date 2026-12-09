# Consolidação Visual da Carteira (`TB-HIGH-003`)

## Entregas Aplicadas (`Commits fd983924` e `0e5d640c`)

- Consolidado `WalletHeader` (`apps/player/src/components/layout/canonical/WalletHeader.tsx`, `wallet.ts`, `wallet-header.css`) no cabeçalho canônico desktop e mobile.
- Consolidado `DepositPanel` e rota `/wallet/deposit` (`apps/player/src/app/wallet/deposit/page.tsx`) operando exclusivamente em modo demonstrativo (`REAL_MONEY_ENABLED = FALSE`).
- Implementados todos os 5 estados visuais exigidos:
  - `WALLET_LOADING`
  - `WALLET_AVAILABLE`
  - `WALLET_UNAVAILABLE`
  - `WALLET_ERROR`
  - `hidden` via `useBalanceHidden` (ocultação de saldo preservada no header, dropdown desktop e bottom sheet mobile).

## Resiliência e Isolamento Financeiro

- Quando o Financial Core (`:3599`) está indisponível, o componente exibe `Indisponível` sem recorrer a falso saldo `R$ 0,00` e sem expor mensagens internas (`HS256` / variáveis env).
- Vitest: `tests/unit/wallet-header.test.tsx` (`4/4` testes passando).
- Playwright: validado dropdown desktop (`04-wallet-header-dropdown-desktop.png`, `desktopState: "WALLET_UNAVAILABLE"`, `usesFakeZeroOnError: false`) e bottom sheet mobile em `390x844` (`04b-wallet-mobile-sheet.png`, `mobileBottomSheetVisible: true`).
- Escopo pendente fora do Terminal B: unificação definitiva do endpoint de saldo live entre PAM, Financial Core e pool RGS em `services/*` (handoff para Terminal A).
