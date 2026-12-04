package ledger

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"time"

	"github.com/core-zero/financial-core/internal/db"
	"github.com/core-zero/financial-core/internal/domain"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// RunReconciliation executa verificação contábil completa em snapshot REPEATABLE READ READ ONLY
// e persiste o resultado em reconciliation_runs + outbox + audit.
func (s *Service) RunReconciliation(ctx context.Context, actor Actor) (ReconciliationReport, error) {
	ctx, finish := s.observe(ctx, "reconciliation")
	var retErr error
	defer func() { finish(retErr) }()

	actor = normalizeActor(actor)
	startedAt := time.Now().UTC()

	var (
		totals       db.GetLedgerGlobalTotalsRow
		unbalanced   []db.FindUnbalancedTransactionsRow
		snapshots    []db.ReconcileWalletSnapshotsRow
		reservations int64
		invalidCapt  []db.FindInvalidCapturedReservationsRow
	)

	err := s.withTx(WithDBActor(ctx, Actor{Type: "reconciler", ID: actor.ID}), pgx.TxOptions{
		IsoLevel:   pgx.RepeatableRead,
		AccessMode: pgx.ReadOnly,
	}, func(ctx context.Context, q *db.Queries) error {
		var qErr error
		totals, qErr = q.GetLedgerGlobalTotals(ctx)
		if qErr != nil {
			return qErr
		}
		unbalanced, qErr = q.FindUnbalancedTransactions(ctx)
		if qErr != nil {
			return qErr
		}
		snapshots, qErr = q.ReconcileWalletSnapshots(ctx)
		if qErr != nil {
			return qErr
		}
		reservations, qErr = q.CountReservationsTotal(ctx)
		if qErr != nil {
			return qErr
		}
		invalidCapt, qErr = q.FindInvalidCapturedReservations(ctx)
		return qErr
	})
	if err != nil {
		retErr = err
		return ReconciliationReport{}, err
	}

	discrepancies := make([]Discrepancy, 0)
	if totals.TotalDebits != totals.TotalCredits {
		discrepancies = append(discrepancies, Discrepancy{
			Kind:       "global_debit_credit_mismatch",
			EntityType: "ledger",
			EntityID:   "global",
			Expected:   totals.TotalDebits,
			Actual:     totals.TotalCredits,
			Detail:     "sum(debits) != sum(credits)",
		})
	}

	for _, u := range unbalanced {
		discrepancies = append(discrepancies, Discrepancy{
			Kind:       "unbalanced_transaction",
			EntityType: "ledger_transaction",
			EntityID:   u.TransactionID.String(),
			Expected:   u.DebitSum,
			Actual:     u.CreditSum,
			Detail:     fmt.Sprintf("entry_count=%d debits=%d credits=%d", u.EntryCount, u.DebitSum, u.CreditSum),
		})
	}

	for _, w := range snapshots {
		if w.PostedBalance != w.ExpectedPostedBalance {
			discrepancies = append(discrepancies, Discrepancy{
				Kind:       "wallet_posted_balance_mismatch",
				EntityType: "wallet",
				EntityID:   w.WalletID.String(),
				Expected:   w.ExpectedPostedBalance,
				Actual:     w.PostedBalance,
				Detail:     fmt.Sprintf("account_type=%s", w.AccountType),
			})
		}
		if w.ReservedBalance != w.ExpectedReservedBalance {
			discrepancies = append(discrepancies, Discrepancy{
				Kind:       "wallet_reserved_balance_mismatch",
				EntityType: "wallet",
				EntityID:   w.WalletID.String(),
				Expected:   w.ExpectedReservedBalance,
				Actual:     w.ReservedBalance,
				Detail:     "reserved_balance != sum(pending reservations)",
			})
		}
		expectedAvail, sErr := domain.SafeSub(w.PostedBalance, w.ReservedBalance)
		if sErr != nil || w.AvailableBalance != expectedAvail {
			discrepancies = append(discrepancies, Discrepancy{
				Kind:       "wallet_available_invariant_mismatch",
				EntityType: "wallet",
				EntityID:   w.WalletID.String(),
				Expected:   expectedAvail,
				Actual:     w.AvailableBalance,
				Detail:     "available_balance != posted_balance - reserved_balance",
			})
		}
		if w.OwnerType == string(domain.OwnerPlayer) && (w.AvailableBalance < 0 || w.ReservedBalance < 0) {
			discrepancies = append(discrepancies, Discrepancy{
				Kind:       "player_negative_balance",
				EntityType: "wallet",
				EntityID:   w.WalletID.String(),
				Expected:   0,
				Actual:     w.AvailableBalance,
				Detail:     "player wallet has negative balance",
			})
		}
	}

	for _, r := range invalidCapt {
		discrepancies = append(discrepancies, Discrepancy{
			Kind:       "invalid_captured_reservation",
			EntityType: "wallet_reservation",
			EntityID:   r.ID.String(),
			Expected:   1,
			Actual:     r.CapturedAmount,
			Detail:     "captured reservation missing ledger_transaction_id or captured_amount <= 0",
		})
	}

	finishedAt := time.Now().UTC()
	durationMs := finishedAt.Sub(startedAt).Milliseconds()
	status := "PASSED"
	if len(discrepancies) > 0 {
		status = "FAILED"
	}

	discBytes, err := json.Marshal(discrepancies)
	if err != nil {
		retErr = err
		return ReconciliationReport{}, err
	}

	var discCount int32
	for range discrepancies {
		if discCount == math.MaxInt32 {
			break
		}
		discCount++
	}
	runID := uuid.New()
	var report ReconciliationReport
	retErr = s.withTx(WithDBActor(ctx, Actor{Type: "reconciler", ID: actor.ID}), pgx.TxOptions{IsoLevel: pgx.ReadCommitted}, func(ctx context.Context, q *db.Queries) error {
		row, err := q.InsertReconciliationRun(ctx, db.InsertReconciliationRunParams{
			ID:                  runID,
			Status:              status,
			WalletsChecked:      int64(len(snapshots)),
			TransactionsChecked: totals.TransactionsChecked,
			ReservationsChecked: reservations,
			TotalDebits:         totals.TotalDebits,
			TotalCredits:        totals.TotalCredits,
			DiscrepancyCount:    discCount,
			Discrepancies:       discBytes,
			DurationMs:          durationMs,
			StartedAt:           startedAt,
			FinishedAt:          &finishedAt,
		})
		if err != nil {
			return err
		}

		report = ReconciliationReport{
			ID:                  row.ID,
			Status:              row.Status,
			WalletsChecked:      row.WalletsChecked,
			TransactionsChecked: row.TransactionsChecked,
			ReservationsChecked: row.ReservationsChecked,
			TotalDebits:         row.TotalDebits,
			TotalCredits:        row.TotalCredits,
			DiscrepancyCount:    row.DiscrepancyCount,
			Discrepancies:       discrepancies,
			DurationMs:          row.DurationMs,
			StartedAt:           row.StartedAt,
			FinishedAt:          row.FinishedAt,
		}

		return insertOutboxAndAudit(ctx, q, outboxAuditInput{
			AggregateType: "reconciliation_run",
			AggregateID:   report.ID,
			EventType:     "reconciliation.completed",
			Payload:       report,
			Actor:         actor,
			Action:        "reconciliation.completed",
			EntityType:    "reconciliation_run",
			EntityID:      report.ID.String(),
			AfterState:    report,
			Metadata:      map[string]any{"status": status},
		})
	})

	if retErr == nil {
		s.tel.ObserveReconciliationDiscrepancies(ctx, int64(len(discrepancies)))
	}
	return report, retErr
}

func (s *Service) GetReconciliationRun(ctx context.Context, runID uuid.UUID) (ReconciliationReport, error) {
	var row db.ReconciliationRun
	err := s.withActorReadTx(ctx, Actor{Type: "reconciler", ID: "reconciliation-reader"}, func(ctx context.Context, q *db.Queries) error {
		var qErr error
		row, qErr = q.GetReconciliationRunByID(ctx, runID)
		return qErr
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ReconciliationReport{}, fmt.Errorf("%w: reconciliation run", domain.ErrTransactionNotFound)
		}
		return ReconciliationReport{}, err
	}
	return reconciliationRowToReport(row)
}

func (s *Service) ListReconciliationRuns(ctx context.Context, limit int32) ([]ReconciliationReport, error) {
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	var rows []db.ReconciliationRun
	err := s.withActorReadTx(ctx, Actor{Type: "reconciler", ID: "reconciliation-reader"}, func(ctx context.Context, q *db.Queries) error {
		var qErr error
		rows, qErr = q.ListRecentReconciliationRuns(ctx, limit)
		return qErr
	})
	if err != nil {
		return nil, err
	}
	out := make([]ReconciliationReport, 0, len(rows))
	for _, r := range rows {
		rep, err := reconciliationRowToReport(r)
		if err != nil {
			return nil, err
		}
		out = append(out, rep)
	}
	return out, nil
}

func reconciliationRowToReport(row db.ReconciliationRun) (ReconciliationReport, error) {
	var discs []Discrepancy
	if len(row.Discrepancies) > 0 {
		if err := json.Unmarshal(row.Discrepancies, &discs); err != nil {
			return ReconciliationReport{}, err
		}
	}
	if discs == nil {
		discs = []Discrepancy{}
	}
	return ReconciliationReport{
		ID:                  row.ID,
		Status:              row.Status,
		WalletsChecked:      row.WalletsChecked,
		TransactionsChecked: row.TransactionsChecked,
		ReservationsChecked: row.ReservationsChecked,
		TotalDebits:         row.TotalDebits,
		TotalCredits:        row.TotalCredits,
		DiscrepancyCount:    row.DiscrepancyCount,
		Discrepancies:       discs,
		DurationMs:          row.DurationMs,
		StartedAt:           row.StartedAt,
		FinishedAt:          row.FinishedAt,
	}, nil
}
