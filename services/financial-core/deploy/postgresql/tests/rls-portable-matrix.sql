-- CORE_ZERO 15A.3: Matriz SQL portatil de isolamento RLS e reutilizacao de sessao (executada como cz_fc_runtime).
\set ON_ERROR_STOP 1

-- P01: Sem contexto transacional, default deny retorna 0 linhas em wallets/accounts/presentation
SELECT CASE WHEN count(*) = 0 THEN 'P01_DEFAULT_DENY|PASS|wallets=0' ELSE 'P01_DEFAULT_DENY|FAIL|wallets=' || count(*) END
FROM public.wallets;

-- P02: Identidade A (synth-player-01) enxerga apenas a propria wallet e 0 da identidade B (synth-player-02)
BEGIN READ ONLY;
SELECT fc_sec.set_tx_context('player', 'synth-player-01');
SELECT CASE
  WHEN count(*) = 1
   AND count(*) FILTER (WHERE owner_id = 'synth-player-01') = 1
   AND count(*) FILTER (WHERE owner_id = 'synth-player-02') = 0
  THEN 'P02_PLAYER_A_ISOLATION|PASS|own=1,other=0'
  ELSE 'P02_PLAYER_A_ISOLATION|FAIL|total=' || count(*)
END
FROM public.wallets;
COMMIT;

-- P03: Identidade B (synth-player-02) enxerga apenas a propria wallet e 0 da identidade A (synth-player-01)
BEGIN READ ONLY;
SELECT fc_sec.set_tx_context('player', 'synth-player-02');
SELECT CASE
  WHEN count(*) = 1
   AND count(*) FILTER (WHERE owner_id = 'synth-player-02') = 1
   AND count(*) FILTER (WHERE owner_id = 'synth-player-01') = 0
  THEN 'P03_PLAYER_B_ISOLATION|PASS|own=1,other=0'
  ELSE 'P03_PLAYER_B_ISOLATION|FAIL|total=' || count(*)
END
FROM public.wallets;
COMMIT;

-- P04: Limpeza automatica de SET LOCAL ao encerrar transacao (reutilizacao segura de conexao)
SELECT CASE
  WHEN COALESCE(current_setting('app.actor_role', true), '') = ''
   AND COALESCE(current_setting('app.actor_id', true), '') = ''
  THEN 'P04_TX_CONTEXT_CLEAN|PASS|role=,id='
  ELSE 'P04_TX_CONTEXT_CLEAN|FAIL|leak=' || COALESCE(current_setting('app.actor_role', true), '')
END;

-- P05: Contexto administrativo autoriza leitura de contas, enquanto apos COMMIT volta ao default deny
BEGIN READ ONLY;
SELECT fc_sec.set_tx_context('admin', 'qa-admin-15a3');
SELECT CASE
  WHEN count(*) >= 3 THEN 'P05_ADMIN_CONTEXT_READ|PASS|accounts=' || count(*)
  ELSE 'P05_ADMIN_CONTEXT_READ|FAIL|accounts=' || count(*)
END
FROM public.accounts;
COMMIT;

SELECT CASE
  WHEN (SELECT count(*) FROM public.accounts) = 0
  THEN 'P06_POST_ADMIN_DEFAULT_DENY|PASS|accounts=0'
  ELSE 'P06_POST_ADMIN_DEFAULT_DENY|FAIL|leaked_rows'
END;
