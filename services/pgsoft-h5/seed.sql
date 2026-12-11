-- Seed do agente demo — o `apidb.sql` só traz o esquema (como no dump
-- original do John), então o agente nunca vem junto. Sem ele o
-- `game_launch` devolve "Agent Token não cadastrado".
--
-- Os campos prob* são os botões de RTP do painel do John (ver
-- `attagent` em `src/functions/apifunctions.ts`): `adicionarZeroAntes`
-- transforma 50 em 0.5. Os valores abaixo são os de demonstração —
-- ajuste pelo painel, não pelo banco.
--
-- O `callbackurl` termina em `/` de propósito: `callbackgame` concatena
-- `gold_api/game_callback` direto na string.

INSERT IGNORE INTO agents
  (id, agentCode, saldo, agentToken, secretKey,
   probganho, probbonus, probganhortp, probganhoinfluencer,
   probbonusinfluencer, probganhoaposta, probganhosaldo, callbackurl)
VALUES
  (1, 'demo', 0, 'demo-token', 'demo-secret',
   50, 15, 50, 50, 15, 50, 50, 'http://localhost/');