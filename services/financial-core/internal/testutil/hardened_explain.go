package testutil

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/core-zero/financial-core/internal/auth"
	"github.com/core-zero/financial-core/internal/domain"
	"github.com/core-zero/financial-core/internal/ledger"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type ExplainPair struct {
	Baseline []string `json:"baseline_no_rls"`
	Hardened []string `json:"hardened_force_rls"`
}

// SeedBenchmarkDataset cria carteiras sintéticas, revogações, lançamentos e reservas e executa ANALYZE.
func SeedBenchmarkDataset(ctx context.Context, adminPool *pgxpool.Pool, svc *ledger.Service, revStore *auth.PGRevocationStore, nWallets int) ([]string, []uuid.UUID, error) {
	owners, wallets := make([]string, nWallets), make([]uuid.UUID, nWallets)
	for i := 0; i < nWallets; i++ {
		owners[i] = fmt.Sprintf("bench-p-%02d", i)
		w, err := svc.CreateWallet(ctx, ledger.CreateWalletRequest{OwnerID: owners[i], Currency: domain.DefaultCurrency, IdempotencyKey: fmt.Sprintf("seed-cw-%d", i), Actor: ledger.Actor{Type: auth.RoleAdmin, ID: "bench-seed"}})
		if err != nil {
			return nil, nil, err
		}
		wallets[i] = w.Value.ID
		if _, err := svc.GrantCredits(ctx, ledger.GrantCreditsRequest{WalletID: w.Value.ID, Amount: 1_000_000, ReferenceID: fmt.Sprintf("seed-gr-%d", i), IdempotencyKey: fmt.Sprintf("seed-gr-%d", i), Actor: ledger.Actor{Type: auth.RoleAdmin, ID: "bench-seed"}}); err != nil {
			return nil, nil, err
		}
	}
	for i := 0; i < 500; i++ {
		exp := time.Now().UTC().Add(1 * time.Hour)
		if i%2 == 0 {
			exp = time.Now().UTC().Add(-1 * time.Hour)
		}
		if err := revStore.Revoke(ctx, auth.RevocationRecord{JTI: fmt.Sprintf("seed-rev-%d", i), Subject: owners[i%nWallets], Reason: "seed", ExpiresAt: exp}); err != nil {
			return nil, nil, err
		}
	}
	for i := 0; i < 500; i++ {
		p := (i % (nWallets / 2)) * 2
		if _, err := svc.Transfer(ctx, ledger.TransferRequest{FromWalletID: wallets[p], ToWalletID: wallets[p+1], Amount: 10, Currency: domain.DefaultCurrency, ReferenceID: fmt.Sprintf("seed-tx-%d", i), IdempotencyKey: fmt.Sprintf("seed-tx-%d", i), Actor: ledger.Actor{Type: auth.RolePlayer, ID: owners[p]}}); err != nil {
			return nil, nil, err
		}
	}
	for i := 0; i < 100; i++ {
		p := (i % (nWallets / 2)) * 2
		if _, err := svc.Reserve(ctx, ledger.ReserveRequest{SourceWalletID: wallets[p], DestinationWalletID: wallets[p+1], Amount: 10, Currency: domain.DefaultCurrency, ReferenceID: fmt.Sprintf("seed-rs-%d", i), IdempotencyKey: fmt.Sprintf("seed-rs-%d", i), Actor: ledger.Actor{Type: auth.RolePlayer, ID: owners[p]}}); err != nil {
			return nil, nil, err
		}
	}
	_, _ = adminPool.Exec(ctx, "ANALYZE")
	return owners, wallets, nil
}

// CollectExplainPlans captura EXPLAIN (ANALYZE, BUFFERS) comparando baseline (postgres) vs hardened (cz_fc_runtime).
func CollectExplainPlans(ctx context.Context, basePool, rtPool *pgxpool.Pool, owner string, walletID uuid.UUID) map[string]ExplainPair {
	var txID, resvID uuid.UUID
	_ = basePool.QueryRow(ctx, "SELECT transaction_id FROM ledger_entries WHERE wallet_id = $1 LIMIT 1", walletID).Scan(&txID)
	_ = basePool.QueryRow(ctx, "SELECT id FROM wallet_reservations WHERE source_wallet_id = $1 LIMIT 1", walletID).Scan(&resvID)
	queries := []struct {
		name, role, actor, sql string
		args                   []any
	}{
		{"revoked_tokens_lookup", auth.RoleService, "auth-revocation", "SELECT EXISTS(SELECT 1 FROM public.revoked_tokens WHERE jti = $1 AND expires_at > now())", []any{"seed-rev-1"}},
		{"wallet_select_player", auth.RolePlayer, owner, "SELECT w.id, w.available_balance FROM wallets w JOIN accounts a ON a.id = w.account_id WHERE w.id = $1", []any{walletID}},
		{"lock_wallets_service", auth.RoleService, "ledger-internal", "SELECT w.id, w.available_balance FROM wallets w JOIN accounts a ON a.id = w.account_id WHERE w.id = ANY($1::uuid[]) ORDER BY w.id FOR NO KEY UPDATE OF w", []any{[]uuid.UUID{walletID}}},
		{"ledger_entries_player", auth.RolePlayer, owner, "SELECT e.id, e.amount FROM ledger_entries e JOIN ledger_transactions t ON t.id = e.transaction_id WHERE e.wallet_id = $1 ORDER BY e.id DESC LIMIT 50", []any{walletID}},
		{"ledger_tx_player", auth.RolePlayer, owner, "SELECT id, transaction_type FROM ledger_transactions WHERE id = $1", []any{txID}},
		{"wallet_reservation_player", auth.RolePlayer, owner, "SELECT id, status FROM wallet_reservations WHERE id = $1", []any{resvID}},
	}
	out := make(map[string]ExplainPair, len(queries))
	for _, q := range queries {
		out[q.name] = ExplainPair{Baseline: runExplain(ctx, basePool, q.role, q.actor, false, q.sql, q.args...), Hardened: runExplain(ctx, rtPool, q.role, q.actor, true, q.sql, q.args...)}
	}
	return out
}

func runExplain(ctx context.Context, pool *pgxpool.Pool, role, actor string, setCtx bool, sql string, args ...any) []string {
	tx, err := pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return []string{err.Error()}
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if setCtx {
		if _, err := tx.Exec(ctx, "SELECT fc_sec.set_tx_context($1, $2)", role, actor); err != nil {
			return []string{err.Error()}
		}
	}
	rows, err := tx.Query(ctx, "EXPLAIN (ANALYZE, BUFFERS) "+sql, args...)
	if err != nil {
		return []string{err.Error()}
	}
	defer rows.Close()
	var lines []string
	for rows.Next() {
		var l string
		if rows.Scan(&l) == nil && !strings.HasPrefix(l, "Query Identifier:") {
			lines = append(lines, l)
		}
	}
	return lines
}
