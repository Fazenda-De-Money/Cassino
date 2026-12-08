package securitylab_test

import (
	"context"
	"errors"
	"os/exec"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/core-zero/financial-core/security-lab/rls"
	"github.com/jackc/pgx/v5"
)

func assertEmptySnapshot(t *testing.T, snap rls.PoolSettingsSnapshot, step string) {
	t.Helper()
	if snap.ActorID != "" || snap.ActorRole != "" || snap.SessionAud != "" || snap.MFAVerified != "" {
		t.Fatalf("context leaked after %s: %+v", step, snap)
	}
}

func TestPoolNoContextLeakageSingleConn(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	pool := newLabPool(t, labDSN("SEC_LAB_APP_DSN", "cz_app_runtime", ""), 1)

	playerA := rls.TxContext{ActorID: "player_a", ActorRole: rls.RolePlayer, SessionAud: rls.AudPlayerBFF}
	playerB := rls.TxContext{ActorID: "player_b", ActorRole: rls.RolePlayer, SessionAud: rls.AudPlayerBFF}
	adminCtx := rls.TxContext{ActorID: "access_admin_01", ActorRole: rls.RoleAccessAdmin, SessionAud: rls.AudAdminAPI, MFAVerified: true}

	// 1. PLAYER_A commit -> pool deve voltar limpo para ANONYMOUS
	if err := rls.WithTxContext(ctx, pool, playerA, func(tx pgx.Tx) error {
		var owner string
		if err := tx.QueryRow(ctx, `SELECT owner_id FROM sec_lab.player_profiles`).Scan(&owner); err != nil || owner != "player_a" {
			t.Fatalf("expected player_a, got %q err=%v", owner, err)
		}
		return nil
	}); err != nil {
		t.Fatalf("playerA tx failed: %v", err)
	}
	snap, err := rls.InspectPoolSettings(ctx, pool)
	if err != nil {
		t.Fatalf("inspect after playerA failed: %v", err)
	}
	assertEmptySnapshot(t, snap, "playerA COMMIT")

	// 2. ANONYMOUS na mesma conexão reutilizada -> 0 linhas
	if err := rls.WithAnonymousTx(ctx, pool, func(tx pgx.Tx) error {
		n, err := queryCount(ctx, tx, `SELECT count(*) FROM sec_lab.player_profiles`)
		if err != nil || n != 0 {
			t.Fatalf("anonymous saw %d rows after playerA (err=%v)", n, err)
		}
		return nil
	}); err != nil {
		t.Fatalf("anonymous tx failed: %v", err)
	}

	// 3. PLAYER_B -> ACCESS_ADMIN com ROLLBACK forçado -> verificar limpeza pós-ROLLBACK
	if err := rls.WithTxContext(ctx, pool, playerB, func(tx pgx.Tx) error {
		var owner string
		if err := tx.QueryRow(ctx, `SELECT owner_id FROM sec_lab.player_profiles`).Scan(&owner); err != nil || owner != "player_b" {
			t.Fatalf("expected player_b, got %q err=%v", owner, err)
		}
		return nil
	}); err != nil {
		t.Fatalf("playerB tx failed: %v", err)
	}

	err = rls.WithTxContext(ctx, pool, adminCtx, func(tx pgx.Tx) error {
		if n, err := queryCount(ctx, tx, `SELECT count(*) FROM sec_lab.admin_records`); err != nil || n != 2 {
			t.Fatalf("expected 2 admin_records, got %d err=%v", n, err)
		}
		return errTestRollback
	})
	if !errors.Is(err, errTestRollback) {
		t.Fatalf("expected intentional rollback, got %v", err)
	}

	snap, err = rls.InspectPoolSettings(ctx, pool)
	if err != nil {
		t.Fatalf("inspect after admin ROLLBACK failed: %v", err)
	}
	assertEmptySnapshot(t, snap, "ACCESS_ADMIN ROLLBACK")
}

func TestPoolConcurrentAlternationNoLeakage(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	pool := newLabPool(t, labDSN("SEC_LAB_APP_DSN", "cz_app_runtime", ""), 2)

	const workers = 16
	const iters = 25
	var wg sync.WaitGroup
	errs := make(chan error, workers*iters)

	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func(workerID int) {
			defer wg.Done()
			for i := 0; i < iters; i++ {
				switch (workerID + i) % 3 {
				case 0:
					tc := rls.TxContext{ActorID: "player_a", ActorRole: rls.RolePlayer, SessionAud: rls.AudPlayerBFF}
					if err := rls.WithTxContext(ctx, pool, tc, func(tx pgx.Tx) error {
						var owner string
						if err := tx.QueryRow(ctx, `SELECT owner_id FROM sec_lab.player_profiles`).Scan(&owner); err != nil {
							return err
						}
						if owner != "player_a" {
							return errors.New("leaked non-player_a owner: " + owner)
						}
						return nil
					}); err != nil {
						errs <- err
						return
					}
				case 1:
					tc := rls.TxContext{ActorID: "player_b", ActorRole: rls.RolePlayer, SessionAud: rls.AudPlayerBFF}
					if err := rls.WithTxContext(ctx, pool, tc, func(tx pgx.Tx) error {
						var owner string
						if err := tx.QueryRow(ctx, `SELECT owner_id FROM sec_lab.player_profiles`).Scan(&owner); err != nil {
							return err
						}
						if owner != "player_b" {
							return errors.New("leaked non-player_b owner: " + owner)
						}
						return nil
					}); err != nil {
						errs <- err
						return
					}
				default:
					if err := rls.WithAnonymousTx(ctx, pool, func(tx pgx.Tx) error {
						n, err := queryCount(ctx, tx, `SELECT count(*) FROM sec_lab.player_profiles`)
						if err != nil {
							return err
						}
						if n != 0 {
							return errors.New("anonymous saw rows under concurrent pool load")
						}
						return nil
					}); err != nil {
						errs <- err
						return
					}
				}
			}
		}(w)
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		t.Fatalf("concurrent pool isolation failure: %v", err)
	}
}

func TestSessionSetVsSetLocalContrast(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	pool := newLabPool(t, labDSN("SEC_LAB_APP_DSN", "cz_app_runtime", ""), 1)

	// Prova negativa: set_config(..., is_local=false) VAZA no pool para a próxima chamada
	if _, err := pool.Exec(ctx, `SELECT pg_catalog.set_config('app.actor_id', 'player_a', false)`); err != nil {
		t.Fatalf("session set_config failed: %v", err)
	}
	leakedSnap, err := rls.InspectPoolSettings(ctx, pool)
	if err != nil {
		t.Fatalf("inspect leaked setting failed: %v", err)
	}
	if leakedSnap.ActorID != "player_a" {
		t.Fatalf("expected session-level set_config to demonstrate leakage, got %q", leakedSnap.ActorID)
	}
	// Limpeza explícita antes de provar SET LOCAL
	if _, err := pool.Exec(ctx, `RESET ALL`); err != nil {
		t.Fatalf("reset all failed: %v", err)
	}

	// Prova positiva: sec_app.set_tx_context (is_local=true) zera após COMMIT
	playerB := rls.TxContext{ActorID: "player_b", ActorRole: rls.RolePlayer, SessionAud: rls.AudPlayerBFF}
	if err := rls.WithTxContext(ctx, pool, playerB, func(tx pgx.Tx) error { return nil }); err != nil {
		t.Fatalf("playerB local tx failed: %v", err)
	}
	cleanSnap, err := rls.InspectPoolSettings(ctx, pool)
	if err != nil {
		t.Fatalf("inspect clean setting failed: %v", err)
	}
	assertEmptySnapshot(t, cleanSnap, "SET LOCAL COMMIT")
}

func TestBackupAndRestorePreservesRLS(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	scriptPath, err := filepath.Abs(filepath.Join("..", "rls", "lab_lifecycle.sh"))
	if err != nil {
		t.Fatalf("resolve script path: %v", err)
	}
	for _, action := range []string{"backup", "restore-verify"} {
		cmd := exec.CommandContext(ctx, scriptPath, action)
		out, err := cmd.CombinedOutput()
		if err != nil {
			t.Fatalf("%s failed: %v\n%s", action, err, string(out))
		}
	}

	restoredPool := newLabPool(t, labDSN("SEC_LAB_RESTORED_APP_DSN", "cz_app_runtime", "corezero_sec_lab_restored"), 2)
	playerA := rls.TxContext{ActorID: "player_a", ActorRole: rls.RolePlayer, SessionAud: rls.AudPlayerBFF}
	if err := rls.WithTxContext(ctx, restoredPool, playerA, func(tx pgx.Tx) error {
		nA, err := queryCount(ctx, tx, `SELECT count(*) FROM sec_lab.player_profiles WHERE owner_id = 'player_a'`)
		nB, errB := queryCount(ctx, tx, `SELECT count(*) FROM sec_lab.player_profiles WHERE owner_id = 'player_b'`)
		if err != nil || errB != nil || nA != 1 || nB != 0 {
			t.Fatalf("restored DB isolation failed: nA=%d nB=%d err=%v/%v", nA, nB, err, errB)
		}
		return nil
	}); err != nil {
		t.Fatalf("restored playerA check failed: %v", err)
	}

	expectRejectedWithCtx(t, ctx, restoredPool, &playerA,
		`INSERT INTO sec_lab.lab_ledger_entries (tx_id, wallet_id, owner_id, direction, amount, balance_after) VALUES ('f0000000-0000-4000-8000-000000000001', '91111111-1111-4111-8111-111111111111', 'player_a', 'CREDIT', 500, 51500)`,
		"restored DB direct ledger INSERT")
}
