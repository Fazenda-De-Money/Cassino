package ledger_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/core-zero/financial-core/internal/api"
	"github.com/core-zero/financial-core/internal/auth"
	"github.com/core-zero/financial-core/internal/domain"
	"github.com/core-zero/financial-core/internal/ledger"
	"github.com/core-zero/financial-core/internal/testutil"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

func logMatrixResult(t *testing.T, id, expected, actual string, pass bool) {
	t.Helper()
	status := "PASS"
	if !pass {
		status = "FAIL"
	}
	t.Logf("%s | EXPECTED=%s | ACTUAL=%s | %s", id, expected, actual, status)
	if !pass {
		t.Fatalf("%s falhou: EXPECTED=%s ACTUAL=%s", id, expected, actual)
	}
}

func pgErrCode(err error) (string, bool) {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		return pgErr.Code, true
	}
	return "", false
}

func mustOK(t *testing.T, err error, msg string) {
	t.Helper()
	if err != nil {
		t.Fatalf("%s: %v", msg, err)
	}
}

func queryIntInTx(t *testing.T, ctx context.Context, pool *pgxpool.Pool, setupSQL, query string, args ...any) int {
	t.Helper()
	tx, err := pool.Begin(ctx)
	mustOK(t, err, "begin tx")
	defer func() { _ = tx.Rollback(ctx) }()
	if setupSQL != "" {
		_, err := tx.Exec(ctx, setupSQL)
		mustOK(t, err, "setup tx")
	}
	var val int
	mustOK(t, tx.QueryRow(ctx, query, args...).Scan(&val), "query int")
	return val
}

func execInActorTx(ctx context.Context, pool *pgxpool.Pool, role, actorID, query string, args ...any) (int64, error) {
	tx, err := pool.Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if role != "" {
		if _, err := tx.Exec(ctx, `SELECT fc_sec.set_tx_context($1, $2)`, role, actorID); err != nil {
			return 0, err
		}
	}
	tag, err := tx.Exec(ctx, query, args...)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), tx.Commit(ctx)
}

func doMatrixHTTP(t *testing.T, method, url, bearer string, body any) (int, string) {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			t.Fatalf("encode body: %v", err)
		}
	}
	req, err := http.NewRequest(method, url, &buf)
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if bearer != "" {
		req.Header.Set("Authorization", "Bearer "+bearer)
	}
	resp, err := (&http.Client{Timeout: 5 * time.Second}).Do(req)
	if err != nil {
		t.Fatalf("http %s %s: %v", method, url, err)
	}
	defer func() { _ = resp.Body.Close() }()
	var payload map[string]string
	_ = json.NewDecoder(resp.Body).Decode(&payload)
	return resp.StatusCode, payload["code"]
}

func mustOpenRole(t *testing.T, ctx context.Context, env *testutil.HardenedEnv, role string, maxConns int32) *pgxpool.Pool {
	t.Helper()
	p, err := env.OpenRolePool(ctx, role, maxConns)
	if err != nil {
		t.Fatalf("OpenRolePool(%s): %v", role, err)
	}
	return p
}

func TestNativePGSecurityMatrixA01ToA20(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	env, err := testutil.StartHardenedEnv(ctx, 8)
	mustOK(t, err, "StartHardenedEnv")
	defer env.Close()

	roPool := mustOpenRole(t, ctx, env, "cz_fc_readonly", 4)
	bkpPool := mustOpenRole(t, ctx, env, "cz_fc_backup", 4)
	monPool := mustOpenRole(t, ctx, env, "cz_fc_monitor", 4)

	svc := ledger.NewService(env.RuntimePool, nil, nil)
	mustOK(t, svc.SeedSystemAccounts(ctx), "SeedSystemAccounts")
	wA, err := svc.CreateWallet(ctx, ledger.CreateWalletRequest{OwnerID: "player-a", IdempotencyKey: "npg-a", Actor: ledger.Actor{Type: auth.RolePlayer, ID: "player-a"}})
	mustOK(t, err, "CreateWallet A")
	wB, err := svc.CreateWallet(ctx, ledger.CreateWalletRequest{OwnerID: "player-b", IdempotencyKey: "npg-b", Actor: ledger.Actor{Type: auth.RolePlayer, ID: "player-b"}})
	mustOK(t, err, "CreateWallet B")
	_, err = svc.GrantCredits(ctx, ledger.GrantCreditsRequest{WalletID: wA.Value.ID, Amount: 5000, ReferenceID: "npg-seed", IdempotencyKey: "npg-seed", Actor: ledger.Actor{Type: auth.RoleAdmin, ID: "ops"}})
	mustOK(t, err, "GrantCredits A")

	const jwtSecret = "npg-matrix-jwt-secret-32-bytes-ok"
	revStore := auth.NewPGRevocationStore(env.RuntimePool)
	srv := api.NewServer(svc, env.RuntimePool, nil, nil, nil, api.AuthConfig{
		TokenSecret: jwtSecret, TokenIssuer: auth.DefaultIssuer, TokenAudience: auth.AudienceFinancialCore,
		RequireJTI: true, EnforceScopes: true, RevocationStore: revStore,
	})
	ts := httptest.NewServer(srv.Handler())
	defer ts.Close()

	verifier := auth.NewVerifier(jwtSecret, auth.DefaultIssuer, auth.AudienceFinancialCore)
	verifier.SetRequireJTI(true)
	now := time.Now().UTC()
	sign := func(c auth.Claims) string {
		if c.Issuer == "" {
			c.Issuer = auth.DefaultIssuer
		}
		if c.Audience == "" {
			c.Audience = auth.AudienceFinancialCore
		}
		if c.IssuedAt == 0 {
			c.IssuedAt = now.Unix()
		}
		if c.ExpiresAt == 0 {
			c.ExpiresAt = now.Add(5 * time.Minute).Unix()
		}
		tok, sErr := auth.SignHS256(jwtSecret, c)
		if sErr != nil {
			t.Fatalf("SignHS256: %v", sErr)
		}
		return tok
	}

	t.Run("A01_unauthenticated_http_rejected", func(t *testing.T) {
		st, code := doMatrixHTTP(t, http.MethodGet, ts.URL+"/v1/wallets/"+wA.Value.ID.String(), "", nil)
		logMatrixResult(t, "A01", "HTTP 401 unauthorized", fmt.Sprintf("HTTP %d %s", st, code), st == http.StatusUnauthorized && code == "unauthorized")
	})
	t.Run("A02_missing_actor_role_returns_zero_rows", func(t *testing.T) {
		var rtCnt, roCnt int
		err1 := env.RuntimePool.QueryRow(ctx, `SELECT count(*) FROM public.wallets`).Scan(&rtCnt)
		err2 := roPool.QueryRow(ctx, `SELECT count(*) FROM public.wallets`).Scan(&roCnt)
		logMatrixResult(t, "A02", "0 rows (runtime+readonly)", fmt.Sprintf("rt=%d ro=%d err=%v/%v", rtCnt, roCnt, err1, err2), err1 == nil && err2 == nil && rtCnt == 0 && roCnt == 0)
	})
	t.Run("A03_invalid_identity_rejected", func(t *testing.T) {
		_, errRole := execInActorTx(ctx, env.RuntimePool, "", "", `SELECT fc_sec.set_tx_context('invalid_role', 'x')`)
		_, errEmpty := execInActorTx(ctx, env.RuntimePool, "", "", `SELECT fc_sec.set_tx_context('player', '   ')`)
		c1, ok1 := pgErrCode(errRole)
		c2, ok2 := pgErrCode(errEmpty)
		logMatrixResult(t, "A03", "PgError 22023 invalid role & empty id", fmt.Sprintf("role=%s empty=%s", c1, c2), ok1 && ok2 && c1 == "22023" && c2 == "22023")
	})
	t.Run("A04_player_a_reads_own_wallet", func(t *testing.T) {
		got, gErr := svc.GetWalletForActor(ctx, wA.Value.ID, ledger.Actor{Type: auth.RolePlayer, ID: "player-a"})
		logMatrixResult(t, "A04", "wallet A owned by player-a", fmt.Sprintf("id=%s owner=%s err=%v", got.ID, got.OwnerID, gErr), gErr == nil && got.ID == wA.Value.ID && got.OwnerID == "player-a")
	})
	t.Run("A05_player_a_denied_wallet_b", func(t *testing.T) {
		_, gErr := svc.GetWalletForActor(ctx, wB.Value.ID, ledger.Actor{Type: auth.RolePlayer, ID: "player-a"})
		logMatrixResult(t, "A05", "ErrWalletNotFound", fmt.Sprintf("%v", gErr), errors.Is(gErr, domain.ErrWalletNotFound))
	})
	t.Run("A06_player_b_denied_wallet_a", func(t *testing.T) {
		_, gErr := svc.GetWalletForActor(ctx, wA.Value.ID, ledger.Actor{Type: auth.RolePlayer, ID: "player-b"})
		logMatrixResult(t, "A06", "ErrWalletNotFound", fmt.Sprintf("%v", gErr), errors.Is(gErr, domain.ErrWalletNotFound))
	})
	t.Run("A07_tamper_owner_id_blocked", func(t *testing.T) {
		_, tErr := execInActorTx(ctx, env.RuntimePool, auth.RoleService, "svc-a07", `UPDATE public.wallets SET owner_id = 'player-b' WHERE id = $1`, wA.Value.ID)
		code, ok := pgErrCode(tErr)
		logMatrixResult(t, "A07", "PgError 42501 owner_id update", fmt.Sprintf("code=%s", code), ok && code == "42501")
	})
	t.Run("A08_role_escalation_blocked", func(t *testing.T) {
		stmts := []string{`SET ROLE cz_fc_owner`, `SET ROLE postgres`, `ALTER ROLE cz_fc_runtime WITH SUPERUSER`}
		codes := make([]string, 0, len(stmts))
		allDenied := true
		for _, q := range stmts {
			_, sErr := env.RuntimePool.Exec(ctx, q)
			c, ok := pgErrCode(sErr)
			codes = append(codes, c)
			allDenied = allDenied && ok
		}
		logMatrixResult(t, "A08", "all role escalations denied", strings.Join(codes, ","), allDenied)
	})
	t.Run("A09_monitor_and_backup_least_privilege", func(t *testing.T) {
		_, mSelErr := monPool.Exec(ctx, `SELECT count(*) FROM public.wallets`)
		_, mExecErr := monPool.Exec(ctx, `SELECT fc_sec.set_tx_context('service', 'evil')`)
		_, bDelErr := bkpPool.Exec(ctx, `DELETE FROM public.wallets`)
		c1, ok1 := pgErrCode(mSelErr)
		c2, ok2 := pgErrCode(mExecErr)
		c3, ok3 := pgErrCode(bDelErr)
		logMatrixResult(t, "A09", "42501 monitor SELECT/EXEC & backup DELETE", fmt.Sprintf("%s/%s/%s", c1, c2, c3), ok1 && ok2 && ok3 && c1 == "42501" && c2 == "42501" && c3 == "42501")
	})
	t.Run("A10_no_view_bypass_or_schema_migrations_read", func(t *testing.T) {
		_, vErr := env.RuntimePool.Exec(ctx, `CREATE VIEW public.evil_wallets_v AS SELECT * FROM public.wallets`)
		_, smErr := env.RuntimePool.Exec(ctx, `SELECT count(*) FROM public.schema_migrations`)
		var views int
		qErr := env.Pool.QueryRow(ctx, `
			SELECT count(*)
			FROM pg_catalog.pg_views v
			JOIN pg_catalog.pg_namespace n ON n.nspname = v.schemaname
			JOIN pg_catalog.pg_class c ON c.relnamespace = n.oid AND c.relname = v.viewname AND c.relkind = 'v'
			WHERE v.schemaname IN ('public','presentation')
			  AND NOT EXISTS (
			    SELECT 1 FROM pg_catalog.pg_depend d
			    WHERE d.classid = 'pg_catalog.pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e'
			  )`).Scan(&views)
		c1, ok1 := pgErrCode(vErr)
		c2, ok2 := pgErrCode(smErr)
		logMatrixResult(t, "A10", "42501 VIEW/schema_migrations & 0 views", fmt.Sprintf("view=%s sm=%s views=%d", c1, c2, views), ok1 && ok2 && c1 == "42501" && c2 == "42501" && qErr == nil && views == 0)
	})
	t.Run("A11_player_insert_denied", func(t *testing.T) {
		_, e1 := execInActorTx(ctx, env.RuntimePool, auth.RolePlayer, "player-a", `INSERT INTO public.wallets (id, account_id, owner_id, owner_type, currency) VALUES ($1,$2,'player-a','player','FCRED')`, uuid.New(), uuid.New())
		_, e2 := execInActorTx(ctx, env.RuntimePool, auth.RolePlayer, "player-a", `INSERT INTO public.accounts (id, code, name, account_type) VALUES ($1,'evil-a11','evil','ASSET')`, uuid.New())
		_, e3 := execInActorTx(ctx, env.RuntimePool, auth.RolePlayer, "player-a", `INSERT INTO presentation.demo_catalog_entries (id, slug, name, category, local_route) VALUES ($1,'evil-a11','evil','cat','/evil')`, uuid.New())
		c1, ok1 := pgErrCode(e1)
		c2, ok2 := pgErrCode(e2)
		c3, ok3 := pgErrCode(e3)
		logMatrixResult(t, "A11", "42501 INSERT wallets/accounts/presentation", fmt.Sprintf("%s/%s/%s", c1, c2, c3), ok1 && ok2 && ok3 && c1 == "42501" && c2 == "42501" && c3 == "42501")
	})
	t.Run("A12_invalid_update_denied", func(t *testing.T) {
		_, roErr := roPool.Exec(ctx, `UPDATE public.wallets SET available_balance = 9999`)
		cRo, okRo := pgErrCode(roErr)
		rows, plErr := execInActorTx(ctx, env.RuntimePool, auth.RolePlayer, "player-a", `UPDATE public.wallets SET available_balance = 9999 WHERE id = $1`, wA.Value.ID)
		wCheck, _ := svc.GetWalletForActor(ctx, wA.Value.ID, ledger.Actor{Type: auth.RolePlayer, ID: "player-a"})
		logMatrixResult(t, "A12", "readonly 42501 & player 0 rows", fmt.Sprintf("ro=%s plRows=%d bal=%d", cRo, rows, wCheck.AvailableBalance), okRo && cRo == "42501" && (plErr != nil || rows == 0) && wCheck.AvailableBalance == 5000)
	})
	t.Run("A13_unauthorized_delete_denied", func(t *testing.T) {
		demoID := uuid.New()
		if _, err := execInActorTx(ctx, env.RuntimePool, auth.RoleService, "svc-a13", `INSERT INTO presentation.demo_catalog_entries (id, slug, name, category, local_route) VALUES ($1,'a13-demo','A13','cat','/a13')`, demoID); err != nil {
			t.Fatalf("seed demo a13: %v", err)
		}
		_, d1 := execInActorTx(ctx, env.RuntimePool, auth.RolePlayer, "player-a", `DELETE FROM public.ledger_entries`)
		_, d2 := execInActorTx(ctx, env.RuntimePool, auth.RolePlayer, "player-a", `DELETE FROM public.audit_events`)
		rows3, d3 := execInActorTx(ctx, env.RuntimePool, auth.RolePlayer, "player-a", `DELETE FROM presentation.demo_catalog_entries WHERE id = $1`, demoID)
		c1, ok1 := pgErrCode(d1)
		c2, ok2 := pgErrCode(d2)
		logMatrixResult(t, "A13", "42501 ledger/audit & 0 rows presentation", fmt.Sprintf("le=%s ae=%s presRows=%d", c1, c2, rows3), ok1 && ok2 && c1 == "42501" && c2 == "42501" && (d3 != nil || rows3 == 0))
	})
	t.Run("A14_maxconns1_pool_reuse_no_leak", func(t *testing.T) {
		onePool := mustOpenRole(t, ctx, env, "cz_fc_runtime", 1)
		oneSvc := ledger.NewService(onePool, nil, nil)
		var wg sync.WaitGroup
		errCh := make(chan error, 16)
		for i := 0; i < 16; i++ {
			wg.Add(1)
			go func(idx int) {
				defer wg.Done()
				id, owner := wA.Value.ID, "player-a"
				if idx%2 == 1 {
					id, owner = wB.Value.ID, "player-b"
				}
				if w, gErr := oneSvc.GetWalletForActor(ctx, id, ledger.Actor{Type: auth.RolePlayer, ID: owner}); gErr != nil || w.OwnerID != owner {
					errCh <- fmt.Errorf("%s mismatch: %v", owner, gErr)
				}
			}(i)
		}
		wg.Wait()
		close(errCh)
		var leakRole string
		gucErr := onePool.QueryRow(ctx, `SELECT COALESCE(current_setting('app.actor_role', true), '')`).Scan(&leakRole)
		logMatrixResult(t, "A14", "0 concurrency errs & empty GUC", fmt.Sprintf("errs=%d leak=%q", len(errCh), leakRole), len(errCh) == 0 && gucErr == nil && leakRole == "")
	})
	t.Run("A15_precommit_cancel_rollback_clean_context", func(t *testing.T) {
		svc.SetPreCommitHook(func(context.Context, string) error { return context.Canceled })
		_, gErr := svc.GrantCredits(ctx, ledger.GrantCreditsRequest{WalletID: wA.Value.ID, Amount: 777, ReferenceID: "a15-rb", IdempotencyKey: "a15-rb", Actor: ledger.Actor{Type: auth.RoleAdmin, ID: "ops"}})
		svc.SetPreCommitHook(nil)
		wCheck, _ := svc.GetWalletForActor(ctx, wA.Value.ID, ledger.Actor{Type: auth.RolePlayer, ID: "player-a"})
		var leakRole string
		_ = env.RuntimePool.QueryRow(ctx, `SELECT COALESCE(current_setting('app.actor_role', true), '')`).Scan(&leakRole)
		logMatrixResult(t, "A15", "canceled, balance=5000, empty GUC", fmt.Sprintf("err=%v bal=%d guc=%q", gErr, wCheck.AvailableBalance, leakRole), errors.Is(gErr, context.Canceled) && wCheck.AvailableBalance == 5000 && leakRole == "")
	})
	t.Run("A16_session_revocation_enforced", func(t *testing.T) {
		tokRev := sign(auth.Claims{Subject: "player-a", Role: auth.RolePlayer, TokenID: "jti-a16", Scopes: auth.DefaultScopesForRole(auth.RolePlayer)})
		stBefore, _ := doMatrixHTTP(t, http.MethodGet, ts.URL+"/v1/wallets/"+wA.Value.ID.String(), tokRev, nil)
		rErr := revStore.Revoke(ctx, auth.RevocationRecord{JTI: "jti-a16", Subject: "player-a", Reason: "a16"})
		revoked, isErr := revStore.IsRevoked(ctx, "jti-a16")
		stAfter, codeAfter := doMatrixHTTP(t, http.MethodGet, ts.URL+"/v1/wallets/"+wA.Value.ID.String(), tokRev, nil)
		logMatrixResult(t, "A16", "200->Revoke->IsRevoked->401 token_revoked", fmt.Sprintf("%d->%v->%d %s", stBefore, revoked, stAfter, codeAfter), stBefore == http.StatusOK && rErr == nil && isErr == nil && revoked && stAfter == http.StatusUnauthorized && codeAfter == "token_revoked")
	})
	t.Run("A17_expired_token_rejected", func(t *testing.T) {
		expTok := sign(auth.Claims{Subject: "player-a", Role: auth.RolePlayer, TokenID: "jti-a17", IssuedAt: now.Add(-10 * time.Minute).Unix(), ExpiresAt: now.Add(-2 * time.Minute).Unix()})
		_, vErr := verifier.Verify(expTok)
		logMatrixResult(t, "A17", "ErrInvalidToken", fmt.Sprintf("%v", vErr), errors.Is(vErr, auth.ErrInvalidToken))
	})
	t.Run("A18_wrong_audience_rejected", func(t *testing.T) {
		audTok := sign(auth.Claims{Subject: "player-a", Audience: auth.AudienceGameEngine, Role: auth.RolePlayer, TokenID: "jti-a18"})
		_, vErr := verifier.Verify(audTok)
		logMatrixResult(t, "A18", "ErrInvalidToken", fmt.Sprintf("%v", vErr), errors.Is(vErr, auth.ErrInvalidToken))
	})
	t.Run("A19_insufficient_scope_rejected", func(t *testing.T) {
		roTok := sign(auth.Claims{Subject: "player-a", Role: auth.RolePlayer, TokenID: "jti-a19", Scopes: []string{auth.ScopeWalletRead}})
		hasTransfer := auth.HasScope([]string{auth.ScopeWalletRead}, auth.ScopeLedgerTransfer)
		st, code := doMatrixHTTP(t, http.MethodPost, ts.URL+"/v1/transfers", roTok, map[string]any{"from_wallet_id": wA.Value.ID, "to_wallet_id": wB.Value.ID, "amount": 10, "currency": "FCRED", "reference_id": "a19"})
		logMatrixResult(t, "A19", "HasScope=false & HTTP 403 insufficient_scope", fmt.Sprintf("has=%v HTTP %d %s", hasTransfer, st, code), !hasTransfer && st == http.StatusForbidden && code == "insufficient_scope")
	})
	t.Run("A20_dependency_failure_fail_closed", func(t *testing.T) {
		tokValid := sign(auth.Claims{Subject: "player-a", Role: auth.RolePlayer, TokenID: "jti-a20", Scopes: auth.DefaultScopesForRole(auth.RolePlayer)})
		env.RuntimePool.Close()
		_, revErr := revStore.IsRevoked(ctx, "jti-a20")
		st, code := doMatrixHTTP(t, http.MethodGet, ts.URL+"/v1/wallets/"+wA.Value.ID.String(), tokValid, nil)
		errMsg := strings.ReplaceAll(fmt.Sprintf("%v", revErr), "\n", "; ")
		logMatrixResult(t, "A20", "ErrRevocationUnavailable & HTTP 503", fmt.Sprintf("err=%s HTTP %d %s", errMsg, st, code), errors.Is(revErr, auth.ErrRevocationUnavailable) && st == http.StatusServiceUnavailable && code == "revocation_unavailable")
	})
}

func TestNativePGDefaultPrivilegesAndPresentationSchema(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()

	env, err := testutil.StartHardenedEnv(ctx, 8)
	mustOK(t, err, "StartHardenedEnv")
	defer env.Close()
	roPool := mustOpenRole(t, ctx, env, "cz_fc_readonly", 4)
	monPool := mustOpenRole(t, ctx, env, "cz_fc_monitor", 4)
	_, err = env.Pool.Exec(ctx, `GRANT CREATE ON SCHEMA public TO cz_fc_migrator`)
	mustOK(t, err, "grant create public")
	defer func() {
		_, _ = env.Pool.Exec(context.Background(), `REVOKE CREATE ON SCHEMA public FROM cz_fc_migrator`)
	}()

	for _, schema := range []string{"public", "presentation"} {
		tbl := schema + ".qa_defpriv_probe"
		_, err := env.MigratorPool.Exec(ctx, "CREATE TABLE "+tbl+"(id int)")
		mustOK(t, err, "create "+tbl)
		_, monSelErr := monPool.Exec(ctx, "SELECT count(*) FROM "+tbl)
		_, monInsErr := monPool.Exec(ctx, "INSERT INTO "+tbl+" VALUES (1)")
		var pubSel, monHasIns bool
		mustOK(t, env.Pool.QueryRow(ctx, `SELECT has_table_privilege('public', $1, 'SELECT'), has_table_privilege('cz_fc_monitor', $1, 'INSERT')`, tbl).Scan(&pubSel, &monHasIns), "check privileges")
		_, err = env.MigratorPool.Exec(ctx, "DROP TABLE "+tbl)
		mustOK(t, err, "drop "+tbl)
		cSel, okSel := pgErrCode(monSelErr)
		cIns, okIns := pgErrCode(monInsErr)
		logMatrixResult(t, "DEFPRIV_"+schema, "monitor 42501 & PUBLIC/monitor false", fmt.Sprintf("sel=%s ins=%s pubSel=%v monIns=%v", cSel, cIns, pubSel, monHasIns), okSel && okIns && cSel == "42501" && cIns == "42501" && !pubSel && !monHasIns)
	}

	demoID, assetID, validSHA := uuid.New(), uuid.New(), strings.Repeat("a", 64)
	_, err = execInActorTx(ctx, env.RuntimePool, auth.RoleService, "svc-pres", `INSERT INTO presentation.demo_catalog_entries (id, slug, name, category, local_route, thumbnail_path, is_catalog_v1) VALUES ($1,'qa-demo','QA Demo','arcade','/demos/qa','thumbs/qa.png',false)`, demoID)
	mustOK(t, err, "valid demo insert")
	_, err = execInActorTx(ctx, env.RuntimePool, auth.RoleService, "svc-pres", `INSERT INTO presentation.asset_references (id, demo_entry_id, asset_key, asset_kind, relative_path, sha256_hex, byte_size) VALUES ($1,$2,'hero','image','sprites/hero.png',$3,1024)`, assetID, demoID, validSHA)
	mustOK(t, err, "valid asset insert")

	badChecks := []struct {
		name, sql string
		args      []any
	}{
		{"is_catalog_v1_true", `INSERT INTO presentation.demo_catalog_entries (id, slug, name, category, local_route, is_catalog_v1) VALUES ($1,'bad-v1','Bad','cat','/demos/bad',true)`, []any{uuid.New()}},
		{"bad_sha256_hex", `INSERT INTO presentation.asset_references (id, demo_entry_id, asset_key, asset_kind, relative_path, sha256_hex, byte_size) VALUES ($1,$2,'k1','image','sprites/a.png','not-hex',10)`, []any{uuid.New(), demoID}},
		{"rel_path_dotdot", `INSERT INTO presentation.asset_references (id, demo_entry_id, asset_key, asset_kind, relative_path, sha256_hex, byte_size) VALUES ($1,$2,'k2','image','../secret.png',$3,10)`, []any{uuid.New(), demoID, validSHA}},
		{"rel_path_leading_slash", `INSERT INTO presentation.asset_references (id, demo_entry_id, asset_key, asset_kind, relative_path, sha256_hex, byte_size) VALUES ($1,$2,'k3','image','/abs/a.png',$3,10)`, []any{uuid.New(), demoID, validSHA}},
	}
	for _, tc := range badChecks {
		_, cErr := execInActorTx(ctx, env.RuntimePool, auth.RoleService, "svc-pres", tc.sql, tc.args...)
		code, ok := pgErrCode(cErr)
		logMatrixResult(t, "PRES_"+tc.name, "CHECK violation 23514", fmt.Sprintf("code=%s", code), ok && code == "23514")
	}

	pDemoCnt := queryIntInTx(t, ctx, env.RuntimePool, `SELECT fc_sec.set_tx_context('player', 'player-pres')`, `SELECT count(*) FROM presentation.demo_catalog_entries WHERE id = $1`, demoID)
	pAssetCnt := queryIntInTx(t, ctx, env.RuntimePool, `SELECT fc_sec.set_tx_context('player', 'player-pres')`, `SELECT count(*) FROM presentation.asset_references WHERE id = $1`, assetID)
	_, pInsErr := execInActorTx(ctx, env.RuntimePool, auth.RolePlayer, "player-pres", `INSERT INTO presentation.demo_catalog_entries (id, slug, name, category, local_route) VALUES ($1,'p-ins','P','cat','/p')`, uuid.New())
	pUpdRows, pUpdErr := execInActorTx(ctx, env.RuntimePool, auth.RolePlayer, "player-pres", `UPDATE presentation.demo_catalog_entries SET name = 'hacked' WHERE id = $1`, demoID)
	pDelRows, pDelErr := execInActorTx(ctx, env.RuntimePool, auth.RolePlayer, "player-pres", `DELETE FROM presentation.demo_catalog_entries WHERE id = $1`, demoID)
	cPIns, okPIns := pgErrCode(pInsErr)
	logMatrixResult(t, "PRES_player_rls", "SELECT=1, INSERT=42501, UPDATE/DELETE=0", fmt.Sprintf("sel=%d/%d ins=%s upd=%d del=%d", pDemoCnt, pAssetCnt, cPIns, pUpdRows, pDelRows),
		pDemoCnt == 1 && pAssetCnt == 1 && okPIns && cPIns == "42501" && (pUpdErr != nil || pUpdRows == 0) && (pDelErr != nil || pDelRows == 0))

	roDemoCnt := queryIntInTx(t, ctx, roPool, `SELECT set_config('app.actor_role', 'readonly', true)`, `SELECT count(*) FROM presentation.demo_catalog_entries WHERE id = $1`, demoID)
	_, roInsErr := roPool.Exec(ctx, `INSERT INTO presentation.demo_catalog_entries (id, slug, name, category, local_route) VALUES ($1,'ro-ins','RO','cat','/ro')`, uuid.New())
	cRoIns, okRoIns := pgErrCode(roInsErr)
	logMatrixResult(t, "PRES_readonly_rls", "SELECT=1 & INSERT=42501", fmt.Sprintf("sel=%d ins=%s", roDemoCnt, cRoIns), roDemoCnt == 1 && okRoIns && cRoIns == "42501")
}
