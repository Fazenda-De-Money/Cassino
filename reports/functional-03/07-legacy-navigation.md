# 07 — Navegação Canônica e Eliminação de Resíduos Legados

## Fluxos Testados
- Todas as **15 demonstrações autorizadas** acessadas via Catálogo, Home, Favoritos, Recentes e acesso direto com refresh e retorno pelo botão interno (`useGameReturnHref()`) e botão voltar do navegador.
- Nenhum fluxo retornou a shells antigos nem a `/design-lab` (`404` real em produção confirmado).
- Tentativa de open redirect (`?from=https://evil.test`) neutralizada para `/catalog`.

## Resíduos Legados Verificados (§14)
- Zero referências em runtime à porta `3700` do servidor legado investigado pelo Terminal A.
- Zero service workers registrados no build do Player.
- Texto enganoso de "Banca" / "Aviador" em `/demos/crash` removido do fluxo do usuário com `QuarantinedDemoNotice`.
- Favicon (`icon.png`, `apple-icon.png`), metadados e logo oficial Esmeralda Bet consistentes. Ocorrências técnicas restantes limitam-se à área interna `/diagnostics` e rodapés explícitos de ambiente demonstrativo `FCRED`.
