# Riscos residuais

| # | Risco | Severidade | Mitigação / dono |
|---|---|---|---|
| R1 | Permissões interinas (`settings:*`, `approvals:decide`, `dashboard:read`, `audit:read`) até integrar SECURITY-03 | média | Fail-closed + maker-checker no servidor; troca de 1 linha documentada em 03 (Terminal A) |
| R2 | Categorias, capas e identidade visual são geridas/validadas no CMS mas **não** são consumidas pelo Player | baixa | Intencional: catálogo e marca dependem de aprovação do proprietário; ligação fica para missão futura |
| R3 | Imagem arquivada pode permanecer até 1 h no cache HTTP do navegador | baixa | `max-age=3600`; o HTML deixa de referenciá-la na publicação |
| R4 | Opt-in de analytics vinculado à conta (`analytics_opt_in`) não integrado; hoje só GPC/DNT desligam | média | Área de privacidade/preferências pertence ao Terminal B — handoff |
| R5 | Analytics em SQLite local; sem agregação multi-instância | baixa (demo local) | Trocar storage antes de qualquer ambiente com mais de uma réplica |
| R6 | Limpeza de órfãos é manual (sem cron) | baixa | Endpoint autorizado e auditado; agendar em missão de SRE |
| R7 | Rate limit da ingestão é global em memória (por processo) | baixa | Suficiente para loopback; usar Redis em ambiente real |
| R8 | Amostra de Web Vitals pequena (execução E2E) | informativo | Medidas de bundle são determinísticas; vitals só indicativos |
| R9 | Rótulos da navegação ("Leitura") não alterados para não sobrescrever o AppShell compartilhado | baixa | Manifesto `03b-admin-navigation-routes.json` |
