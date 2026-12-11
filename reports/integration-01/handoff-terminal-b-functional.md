# Handoff → Terminal B (funcional)

O frontend de B está preservado: shell canônico, carteira no header, retorno canônico e Backoffice redesenhado. O E2E dá 28/28.

## Alterado na integração (revisar)
1. `658b1b34` e `2e56bed8`: CSRF nos 3 jogos, política de senha igual ao PAM e cache da carteira por identidade.
2. `b0feef0c`: `/design-lab` = 404 em produção. Para usar, rode com `DESIGN_LAB=1`.
3. `872b7494`: nome acessível do saldo (`sr-only` "Carteira demonstrativa, saldo …") e do avatar.

## Pendências de B
1. INT-PERF-01: em `/catalog`, ler `searchParams` no Server Component. O LCP mediano hoje é 4,9 s no perfil mobile.
2. INT-MED-05: os 6 cards `/jogos/arcade/*` abrem iframe 404. Ocultar ou mostrar estado indisponível até validar a licença e o bundle.
3. INT-LOW-04: tirar a Trajetória Crash do catálogo ou rotulá-la como indisponível. Remover a "Banca" local e a referência ao Aviador.
4. Avisos de lint (50) sem erro; F02B-SAST-001 (Aviador).
