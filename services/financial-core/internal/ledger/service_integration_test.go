package ledger_test

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/core-zero/financial-core/internal/cache"
	"github.com/core-zero/financial-core/internal/domain"
	"github.com/core-zero/financial-core/internal/ledger"
	"github.com/core-zero/financial-core/internal/telemetry"
	"github.com/core-zero/financial-core/internal/testutil"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
	"pgregory.net/rapid"
)

func setupService(t *testing.T, maxConns int32) (*testutil.Env, *ledger.Service) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	t.Cleanup(cancel)

	env, err := testutil.StartEnv(ctx, maxConns)
	if err != nil {
		t.Fatalf("StartEnv failed: %v", err)
	}
	t.Cleanup(env.Close)

	tel, err := telemetry.New("core-zero-test", env.Pool)
	if err != nil {
		t.Fatalf("telemetry.New failed: %v", err)
	}
	t.Cleanup(func() { _ = tel.Shutdown(context.Background()) })

	var cc *cache.Client
	if env.RedisAddr != "" {
		cc = cache.New(env.RedisAddr, 5*time.Minute)
		t.Cleanup(func() { _ = cc.Close() })
	}

	svc := ledger.NewService(env.Pool, cc, tel)
	if err := svc.SeedSystemAccounts(ctx); err != nil {
		t.Fatalf("SeedSystemAccounts failed: %v", err)
	}
	t.Logf("environment started in mode=%s redis=%s", env.Mode, env.RedisAddr)
	return env, svc
}

func createAndFundPlayer(t *testing.T, svc *ledger.Service, owner string, amount int64) ledger.WalletDTO {
	t.Helper()
	ctx := context.Background()
	wRes, err := svc.CreateWallet(ctx, ledger.CreateWalletRequest{
		OwnerID:        owner,
		Currency:       domain.DefaultCurrency,
		IdempotencyKey: "cw-" + owner + "-" + uuid.NewString(),
		Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
	})
	if err != nil {
		t.Fatalf("CreateWallet(%s): %v", owner, err)
	}
	if amount > 0 {
		if _, err := svc.GrantCredits(ctx, ledger.GrantCreditsRequest{
			WalletID:       wRes.Value.ID,
			Amount:         amount,
			ReferenceID:    "grant-" + owner,
			IdempotencyKey: "gr-" + owner + "-" + uuid.NewString(),
			Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
		}); err != nil {
			t.Fatalf("GrantCredits(%s): %v", owner, err)
		}
	}
	w, err := svc.GetWallet(ctx, wRes.Value.ID)
	if err != nil {
		t.Fatalf("GetWallet(%s): %v", owner, err)
	}
	return w
}

func TestLedgerFullLifecycleAndReconciliation(t *testing.T) {
	_, svc := setupService(t, 32)
	ctx := context.Background()

	p1 := createAndFundPlayer(t, svc, "player-1", 1000)
	p2 := createAndFundPlayer(t, svc, "player-2", 200)
	house, err := svc.GetWalletByOwner(ctx, ledger.SystemHouseOwnerID, domain.DefaultCurrency)
	if err != nil {
		t.Fatalf("GetWalletByOwner(house): %v", err)
	}

	// 1. Transferência interna
	trRes, err := svc.Transfer(ctx, ledger.TransferRequest{
		FromWalletID:   p1.ID,
		ToWalletID:     p2.ID,
		Amount:         300,
		ReferenceID:    "bet-p2p-1",
		Description:    "transferencia interna",
		IdempotencyKey: "tr-1",
		Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
	})
	if err != nil {
		t.Fatalf("Transfer failed: %v", err)
	}

	// 2. Reserva + captura parcial (200 reservados, 120 capturados -> 80 devolvidos ao available)
	resv, err := svc.Reserve(ctx, ledger.ReserveRequest{
		SourceWalletID:      p1.ID,
		DestinationWalletID: house.ID,
		Amount:              200,
		ReferenceID:         "spin-100",
		TTLSeconds:          60,
		IdempotencyKey:      "resv-1",
		Actor:               ledger.Actor{Type: "service", ID: "test-suite"},
	})
	if err != nil {
		t.Fatalf("Reserve failed: %v", err)
	}

	w1AfterResv, _ := svc.GetWallet(ctx, p1.ID)
	if w1AfterResv.AvailableBalance != 500 || w1AfterResv.ReservedBalance != 200 || w1AfterResv.PostedBalance != 700 {
		t.Fatalf("unexpected balances after reserve: %+v", w1AfterResv)
	}

	partial := int64(120)
	capRes, err := svc.CaptureReservation(ctx, ledger.CaptureReservationRequest{
		ReservationID:  resv.Value.ID,
		Amount:         &partial,
		Description:    "captura parcial",
		IdempotencyKey: "cap-1",
		Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
	})
	if err != nil {
		t.Fatalf("CaptureReservation failed: %v", err)
	}
	if capRes.Value.Status != "CAPTURED" || capRes.Value.CapturedAmount != 120 {
		t.Fatalf("unexpected captured reservation: %+v", capRes.Value)
	}

	// 3. Reserva + Release (100 reservados e devolvidos)
	resv2, err := svc.Reserve(ctx, ledger.ReserveRequest{
		SourceWalletID:      p1.ID,
		DestinationWalletID: house.ID,
		Amount:              100,
		ReferenceID:         "spin-101",
		TTLSeconds:          60,
		IdempotencyKey:      "resv-2",
		Actor:               ledger.Actor{Type: "service", ID: "test-suite"},
	})
	if err != nil {
		t.Fatalf("Reserve 2 failed: %v", err)
	}
	relRes, err := svc.ReleaseReservation(ctx, ledger.ReleaseReservationRequest{
		ReservationID:  resv2.Value.ID,
		Reason:         "jogo cancelado",
		IdempotencyKey: "rel-2",
		Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
	})
	if err != nil || relRes.Value.Status != "RELEASED" {
		t.Fatalf("ReleaseReservation failed: %v %+v", err, relRes.Value)
	}

	// 4. Estorno compensatório da transferência p1->p2 (300)
	revRes, err := svc.ReverseTransaction(ctx, ledger.ReverseTransactionRequest{
		TransactionID:  trRes.Value.ID,
		Reason:         "estorno operacional",
		IdempotencyKey: "rev-1",
		Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
	})
	if err != nil {
		t.Fatalf("ReverseTransaction failed: %v", err)
	}
	if revRes.Value.TransactionType != "REVERSAL" || *revRes.Value.ReversedTransactionID != trRes.Value.ID {
		t.Fatalf("unexpected reversal tx: %+v", revRes.Value)
	}

	// 5. Bloqueio de duplo estorno
	if _, err := svc.ReverseTransaction(ctx, ledger.ReverseTransactionRequest{
		TransactionID:  trRes.Value.ID,
		Reason:         "duplo estorno",
		IdempotencyKey: "rev-2",
		Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
	}); !errors.Is(err, domain.ErrAlreadyReversed) {
		t.Fatalf("expected ErrAlreadyReversed, got %v", err)
	}

	// Saldo final esperado de p1: 1000 - 300 (tr) - 120 (cap) + 300 (rev) = 880 available, 0 reserved
	w1Final, _ := svc.GetWallet(ctx, p1.ID)
	w2Final, _ := svc.GetWallet(ctx, p2.ID)
	houseFinal, _ := svc.GetWallet(ctx, house.ID)
	if w1Final.AvailableBalance != 880 || w1Final.ReservedBalance != 0 {
		t.Fatalf("unexpected p1 final balance: %+v", w1Final)
	}
	if w2Final.AvailableBalance != 200 || w2Final.ReservedBalance != 0 {
		t.Fatalf("unexpected p2 final balance: %+v", w2Final)
	}
	if houseFinal.AvailableBalance != 120 {
		t.Fatalf("unexpected house final balance: %+v", houseFinal)
	}

	// 6. Histórico paginado por cursor
	page1, err := svc.ListWalletEntries(ctx, p1.ID, nil, 2)
	if err != nil || len(page1.Items) != 2 || !page1.HasMore || page1.NextCursor == nil {
		t.Fatalf("unexpected page1: %+v err=%v", page1, err)
	}
	page2, err := svc.ListWalletEntries(ctx, p1.ID, page1.NextCursor, 10)
	if err != nil || len(page2.Items) == 0 || page2.HasMore {
		t.Fatalf("unexpected page2: %+v err=%v", page2, err)
	}

	// 7. Reconciliação completa deve passar com 0 divergências
	rep, err := svc.RunReconciliation(ctx, ledger.Actor{Type: "service", ID: "lifecycle"})
	if err != nil {
		t.Fatalf("RunReconciliation failed: %v", err)
	}
	if rep.Status != "PASSED" || rep.DiscrepancyCount != 0 || rep.TotalDebits != rep.TotalCredits {
		t.Fatalf("reconciliation failed: %+v", rep)
	}
}

func TestDatabasePhysicalInvariantsAndImmutability(t *testing.T) {
	env, svc := setupService(t, 16)
	ctx := context.Background()

	p1 := createAndFundPlayer(t, svc, "immut-p1", 500)
	p2 := createAndFundPlayer(t, svc, "immut-p2", 100)
	txRes, err := svc.Transfer(ctx, ledger.TransferRequest{
		FromWalletID:   p1.ID,
		ToWalletID:     p2.ID,
		Amount:         100,
		ReferenceID:    "ref-immut",
		IdempotencyKey: "immut-tr-1",
		Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
	})
	if err != nil {
		t.Fatal(err)
	}

	// 1. UPDATE e DELETE em ledger_transactions, ledger_entries e audit_events devem falhar no PostgreSQL
	for _, stmt := range []string{
		fmt.Sprintf("UPDATE ledger_transactions SET description = 'hack' WHERE id = '%s'", txRes.Value.ID),
		fmt.Sprintf("DELETE FROM ledger_transactions WHERE id = '%s'", txRes.Value.ID),
		fmt.Sprintf("UPDATE ledger_entries SET amount = 999999 WHERE transaction_id = '%s'", txRes.Value.ID),
		fmt.Sprintf("DELETE FROM ledger_entries WHERE transaction_id = '%s'", txRes.Value.ID),
		"UPDATE audit_events SET action = 'tampered' WHERE id = (SELECT id FROM audit_events LIMIT 1)",
		"DELETE FROM audit_events WHERE id = (SELECT id FROM audit_events LIMIT 1)",
	} {
		if _, err := env.Pool.Exec(ctx, stmt); err == nil {
			t.Fatalf("expected immutability trigger error for SQL: %s", stmt)
		}
	}

	// 2. Inserir ledger_entry tardia em transação já commitada deve falhar
	_, err = env.Pool.Exec(ctx, `
		INSERT INTO ledger_entries (entry_uid, transaction_id, account_id, wallet_id, direction, amount, currency, balance_after)
		VALUES ($1, $2, $3, $4, 'DEBIT', 10, 'FCRED', 0)
	`, uuid.New(), txRes.Value.ID, p1.AccountID, p1.ID)
	if err == nil {
		t.Fatalf("expected enforce_same_xact_entry trigger to block late entry append")
	}

	// 3. Transação desbalanceada deve falhar no COMMIT pelo CONSTRAINT TRIGGER DEFERRABLE
	tx, err := env.Pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	badTxID := uuid.New()
	if _, err := tx.Exec(ctx, `
		INSERT INTO ledger_transactions (id, transaction_type, reference_id, idempotency_key)
		VALUES ($1, 'TRANSFER', 'bad', 'bad-key')
	`, badTxID); err != nil {
		t.Fatal(err)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO ledger_entries (entry_uid, transaction_id, account_id, wallet_id, direction, amount, currency, balance_after)
		VALUES ($1, $2, $3, $4, 'DEBIT', 50, 'FCRED', 0),
		       ($5, $2, $6, $7, 'CREDIT', 49, 'FCRED', 0)
	`, uuid.New(), badTxID, p1.AccountID, p1.ID, uuid.New(), p2.AccountID, p2.ID); err != nil {
		t.Fatal(err)
	}
	if err := tx.Commit(ctx); err == nil {
		t.Fatalf("expected unbalanced ledger transaction to fail on COMMIT")
	}

	// 4. Saldo negativo direto em carteira PLAYER deve falhar pelo CHECK constraint
	_, err = env.Pool.Exec(ctx, "UPDATE wallets SET available_balance = -1 WHERE id = $1", p1.ID)
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != "23514" {
		t.Fatalf("expected CHECK violation 23514 for negative player balance, got %v", err)
	}
}

func TestRollbackAndFailureDuringTransaction(t *testing.T) {
	env, svc := setupService(t, 16)
	ctx := context.Background()

	p1 := createAndFundPlayer(t, svc, "rb-p1", 500)
	p2 := createAndFundPlayer(t, svc, "rb-p2", 100)

	simulatedErr := errors.New("simulated crash before commit")
	var failOnce atomic.Bool
	failOnce.Store(true)
	svc.SetPreCommitHook(func(_ context.Context, op string) error {
		if op == "transfer" && failOnce.Swap(false) {
			return simulatedErr
		}
		return nil
	})
	defer svc.SetPreCommitHook(nil)

	// Tentativa 1: falha pré-commit após updates e inserts -> tudo deve sofrer rollback
	_, err := svc.Transfer(ctx, ledger.TransferRequest{
		FromWalletID:   p1.ID,
		ToWalletID:     p2.ID,
		Amount:         250,
		ReferenceID:    "rb-ref-1",
		IdempotencyKey: "rb-key-1",
		Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
	})
	if !errors.Is(err, simulatedErr) {
		t.Fatalf("expected simulatedErr, got %v", err)
	}

	w1, _ := svc.GetWallet(ctx, p1.ID)
	w2, _ := svc.GetWallet(ctx, p2.ID)
	if w1.AvailableBalance != 500 || w2.AvailableBalance != 100 {
		t.Fatalf("balances mutated despite rollback: p1=%d p2=%d", w1.AvailableBalance, w2.AvailableBalance)
	}
	var count int
	if err := env.Pool.QueryRow(ctx, "SELECT COUNT(*) FROM ledger_transactions WHERE reference_id = 'rb-ref-1'").Scan(&count); err != nil {
		t.Fatal(err)
	}
	if count != 0 {
		t.Fatalf("expected 0 transactions after rollback, got %d", count)
	}

	// Tentativa 2 (retry com a mesma chave): deve concluir com sucesso e sem duplicação
	res, err := svc.Transfer(ctx, ledger.TransferRequest{
		FromWalletID:   p1.ID,
		ToWalletID:     p2.ID,
		Amount:         250,
		ReferenceID:    "rb-ref-1",
		IdempotencyKey: "rb-key-1",
		Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
	})
	if err != nil || res.Replayed {
		t.Fatalf("expected clean retry execution, got replayed=%v err=%v", res.Replayed, err)
	}

	w1, _ = svc.GetWallet(ctx, p1.ID)
	w2, _ = svc.GetWallet(ctx, p2.ID)
	if w1.AvailableBalance != 250 || w2.AvailableBalance != 350 {
		t.Fatalf("unexpected balances after retry: p1=%d p2=%d", w1.AvailableBalance, w2.AvailableBalance)
	}
}

func TestIdempotencyDuplicationAndConflict(t *testing.T) {
	_, svc := setupService(t, 64)
	ctx := context.Background()

	p1 := createAndFundPlayer(t, svc, "idem-p1", 1000)
	p2 := createAndFundPlayer(t, svc, "idem-p2", 0)

	const workers = 100
	var wg sync.WaitGroup
	results := make([]uuid.UUID, workers)
	errs := make([]error, workers)

	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			res, err := svc.Transfer(ctx, ledger.TransferRequest{
				FromWalletID:   p1.ID,
				ToWalletID:     p2.ID,
				Amount:         200,
				ReferenceID:    "idem-dup-ref",
				IdempotencyKey: "idem-dup-key",
				Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
			})
			errs[idx] = err
			if err == nil {
				results[idx] = res.Value.ID
			}
		}(i)
	}
	wg.Wait()

	txID := results[0]
	for i := 0; i < workers; i++ {
		if errs[i] != nil {
			t.Fatalf("worker %d failed: %v", i, errs[i])
		}
		if results[i] != txID || txID == uuid.Nil {
			t.Fatalf("expected identical txID across all replays, got %s vs %s", results[i], txID)
		}
	}

	w1, _ := svc.GetWallet(ctx, p1.ID)
	w2, _ := svc.GetWallet(ctx, p2.ID)
	if w1.AvailableBalance != 800 || w2.AvailableBalance != 200 {
		t.Fatalf("duplicate transfer applied! p1=%d p2=%d", w1.AvailableBalance, w2.AvailableBalance)
	}

	// Mesma chave com payload diferente DEVE retornar conflito
	_, err := svc.Transfer(ctx, ledger.TransferRequest{
		FromWalletID:   p1.ID,
		ToWalletID:     p2.ID,
		Amount:         201,
		ReferenceID:    "idem-dup-ref",
		IdempotencyKey: "idem-dup-key",
		Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
	})
	if !errors.Is(err, domain.ErrIdempotencyConflict) {
		t.Fatalf("expected ErrIdempotencyConflict, got %v", err)
	}
}

func TestConcurrencyProgressiveTiers(t *testing.T) {
	_, svc := setupService(t, 128)
	ctx := context.Background()

	// Tier 1: 100 concorrentes tentando gastar mais do que existe em hot wallet (anti double-spend)
	t.Run("100_concurrent_hot_wallet_double_spend", func(t *testing.T) {
		src := createAndFundPlayer(t, svc, "hot-src-100", 500)
		dst := createAndFundPlayer(t, svc, "hot-dst-100", 0)

		const n = 100
		var wg sync.WaitGroup
		var okCount, insuffCount, otherErr int64
		for i := 0; i < n; i++ {
			wg.Add(1)
			go func(idx int) {
				defer wg.Done()
				_, err := svc.Transfer(ctx, ledger.TransferRequest{
					FromWalletID:   src.ID,
					ToWalletID:     dst.ID,
					Amount:         10,
					ReferenceID:    fmt.Sprintf("hot-100-%d", idx),
					IdempotencyKey: fmt.Sprintf("hot-100-k-%d", idx),
					Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
				})
				switch {
				case err == nil:
					atomic.AddInt64(&okCount, 1)
				case errors.Is(err, domain.ErrInsufficientFunds):
					atomic.AddInt64(&insuffCount, 1)
				default:
					atomic.AddInt64(&otherErr, 1)
				}
			}(i)
		}
		wg.Wait()

		if otherErr != 0 || okCount != 50 || insuffCount != 50 {
			t.Fatalf("expected 50 ok, 50 insufficient, 0 other; got ok=%d insuff=%d other=%d", okCount, insuffCount, otherErr)
		}
		sW, _ := svc.GetWallet(ctx, src.ID)
		dW, _ := svc.GetWallet(ctx, dst.ID)
		if sW.AvailableBalance != 0 || dW.AvailableBalance != 500 {
			t.Fatalf("unexpected balances: src=%d dst=%d", sW.AvailableBalance, dW.AvailableBalance)
		}
	})

	// Tier 2: 500 concorrentes bilaterais (A->B vs B->A) para provar ausência de deadlocks e conservação
	t.Run("500_concurrent_bidirectional_anti_deadlock", func(t *testing.T) {
		a := createAndFundPlayer(t, svc, "bidir-a-500", 100_000)
		b := createAndFundPlayer(t, svc, "bidir-b-500", 100_000)

		const n = 500
		var wg sync.WaitGroup
		var errCount atomic.Int64
		for i := 0; i < n; i++ {
			wg.Add(1)
			go func(idx int) {
				defer wg.Done()
				from, to := a.ID, b.ID
				if idx%2 == 1 {
					from, to = b.ID, a.ID
				}
				if _, err := svc.Transfer(ctx, ledger.TransferRequest{
					FromWalletID:   from,
					ToWalletID:     to,
					Amount:         7,
					ReferenceID:    fmt.Sprintf("bidir-500-%d", idx),
					IdempotencyKey: fmt.Sprintf("bidir-500-k-%d", idx),
					Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
				}); err != nil {
					errCount.Add(1)
				}
			}(i)
		}
		wg.Wait()

		if errCount.Load() != 0 {
			t.Fatalf("expected 0 errors in bidirectional 500 concurrent transfers, got %d", errCount.Load())
		}
		wa, _ := svc.GetWallet(ctx, a.ID)
		wb, _ := svc.GetWallet(ctx, b.ID)
		if wa.AvailableBalance+wb.AvailableBalance != 200_000 {
			t.Fatalf("conservation violated: %d + %d != 200000", wa.AvailableBalance, wb.AvailableBalance)
		}
	})

	// Tier 3: 1.000 concorrentes (multi-wallet + corrida de captura vs cancelamento na mesma reserva)
	t.Run("1000_concurrent_mixed_and_reservation_race", func(t *testing.T) {
		house, err := svc.GetWalletByOwner(ctx, ledger.SystemHouseOwnerID, domain.DefaultCurrency)
		if err != nil {
			t.Fatal(err)
		}

		// Corrida direta: 20 goroutines tentando capturar e cancelar a MESMA reserva
		rOwner := createAndFundPlayer(t, svc, "race-resv-owner", 1000)
		rRes, err := svc.Reserve(ctx, ledger.ReserveRequest{
			SourceWalletID:      rOwner.ID,
			DestinationWalletID: house.ID,
			Amount:              400,
			ReferenceID:         "race-resv",
			TTLSeconds:          120,
			IdempotencyKey:      "race-resv-init",
			Actor:               ledger.Actor{Type: "service", ID: "test-suite"},
		})
		if err != nil {
			t.Fatal(err)
		}

		var raceWG sync.WaitGroup
		var winners atomic.Int64
		for i := 0; i < 20; i++ {
			raceWG.Add(1)
			go func(idx int) {
				defer raceWG.Done()
				if idx%2 == 0 {
					if _, err := svc.CaptureReservation(ctx, ledger.CaptureReservationRequest{
						ReservationID:  rRes.Value.ID,
						IdempotencyKey: fmt.Sprintf("race-cap-%d", idx),
						Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
					}); err == nil {
						winners.Add(1)
					}
				} else {
					if _, err := svc.ReleaseReservation(ctx, ledger.ReleaseReservationRequest{
						ReservationID:  rRes.Value.ID,
						IdempotencyKey: fmt.Sprintf("race-rel-%d", idx),
						Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
					}); err == nil {
						winners.Add(1)
					}
				}
			}(i)
		}
		raceWG.Wait()
		if winners.Load() != 1 {
			t.Fatalf("expected exactly 1 resolution winner on reservation race, got %d", winners.Load())
		}

		// 1.000 transferências concorrentes em 40 carteiras
		const numWallets = 40
		wallets := make([]ledger.WalletDTO, numWallets)
		for i := 0; i < numWallets; i++ {
			wallets[i] = createAndFundPlayer(t, svc, fmt.Sprintf("tier3-w-%d", i), 10_000)
		}

		const nOps = 1000
		var wg sync.WaitGroup
		var unexpectedErr atomic.Int64
		for i := 0; i < nOps; i++ {
			wg.Add(1)
			go func(idx int) {
				defer wg.Done()
				from := wallets[idx%numWallets]
				to := wallets[(idx*7+3)%numWallets]
				if from.ID == to.ID {
					to = wallets[(idx+1)%numWallets]
				}
				if _, err := svc.Transfer(ctx, ledger.TransferRequest{
					FromWalletID:   from.ID,
					ToWalletID:     to.ID,
					Amount:         5,
					ReferenceID:    fmt.Sprintf("t3-%d", idx),
					IdempotencyKey: fmt.Sprintf("t3-k-%d", idx),
					Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
				}); err != nil {
					unexpectedErr.Add(1)
				}
			}(i)
		}
		wg.Wait()
		if unexpectedErr.Load() != 0 {
			t.Fatalf("expected 0 errors in 1000 concurrent transfers, got %d", unexpectedErr.Load())
		}

		var total int64
		for i := 0; i < numWallets; i++ {
			w, err := svc.GetWallet(ctx, wallets[i].ID)
			if err != nil {
				t.Fatal(err)
			}
			total += w.AvailableBalance
		}
		if total != numWallets*10_000 {
			t.Fatalf("conservation failed across 40 wallets: got %d want %d", total, numWallets*10_000)
		}
	})

	// Tier 4: 10.000 operações acumuladas + reconciliação global zerada
	t.Run("10000_accumulated_operations_and_reconciliation", func(t *testing.T) {
		const numWallets = 32
		wallets := make([]ledger.WalletDTO, numWallets)
		for i := 0; i < numWallets; i++ {
			wallets[i] = createAndFundPlayer(t, svc, fmt.Sprintf("t10k-w-%d", i), 50_000)
		}

		const totalOps = 10_000
		const concurrency = 64
		jobs := make(chan int, totalOps)
		for i := 0; i < totalOps; i++ {
			jobs <- i
		}
		close(jobs)

		var wg sync.WaitGroup
		var errs atomic.Int64
		for w := 0; w < concurrency; w++ {
			wg.Add(1)
			go func() {
				defer wg.Done()
				for idx := range jobs {
					from := wallets[idx%numWallets]
					to := wallets[(idx+5)%numWallets]
					if _, err := svc.Transfer(ctx, ledger.TransferRequest{
						FromWalletID:   from.ID,
						ToWalletID:     to.ID,
						Amount:         3,
						ReferenceID:    fmt.Sprintf("t10k-%d", idx),
						IdempotencyKey: fmt.Sprintf("t10k-k-%d", idx),
						Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
					}); err != nil {
						errs.Add(1)
					}
				}
			}()
		}
		wg.Wait()
		if errs.Load() != 0 {
			t.Fatalf("expected 0 errors in 10000 operations, got %d", errs.Load())
		}

		rep, err := svc.RunReconciliation(ctx, ledger.Actor{Type: "service", ID: "10k"})
		if err != nil {
			t.Fatalf("RunReconciliation failed: %v", err)
		}
		if rep.Status != "PASSED" || rep.DiscrepancyCount != 0 || rep.TotalDebits != rep.TotalCredits {
			t.Fatalf("reconciliation after 10k ops failed: %+v", rep)
		}
	})
}

func TestRedisUnavailabilityResilience(t *testing.T) {
	env, svc := setupService(t, 16)
	ctx := context.Background()

	p1 := createAndFundPlayer(t, svc, "redis-p1", 500)
	p2 := createAndFundPlayer(t, svc, "redis-p2", 100)

	// Popula cache e confirma que leitura funciona
	if _, err := svc.GetWallet(ctx, p1.ID); err != nil {
		t.Fatal(err)
	}

	// Derruba Redis propositalmente
	if err := env.StopRedis(); err != nil {
		t.Fatalf("StopRedis failed: %v", err)
	}

	// Todas as operações financeiras devem continuar funcionando normalmente sem Redis
	if _, err := svc.Transfer(ctx, ledger.TransferRequest{
		FromWalletID:   p1.ID,
		ToWalletID:     p2.ID,
		Amount:         125,
		ReferenceID:    "no-redis-tr",
		IdempotencyKey: "no-redis-k1",
		Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
	}); err != nil {
		t.Fatalf("Transfer failed with Redis down: %v", err)
	}

	w1, err := svc.GetWallet(ctx, p1.ID)
	if err != nil || w1.AvailableBalance != 375 {
		t.Fatalf("GetWallet failed with Redis down: %+v err=%v", w1, err)
	}
	rep, err := svc.RunReconciliation(ctx, ledger.Actor{Type: "service", ID: "redis-down"})
	if err != nil || rep.Status != "PASSED" || rep.DiscrepancyCount != 0 {
		t.Fatalf("Reconciliation failed with Redis down: %+v err=%v", rep, err)
	}
}

func TestOutboxRelayRetryReplayAndExpiration(t *testing.T) {
	env, svc := setupService(t, 16)
	ctx := context.Background()

	p1 := createAndFundPlayer(t, svc, "outbox-p1", 500)
	house, err := svc.GetWalletByOwner(ctx, ledger.SystemHouseOwnerID, domain.DefaultCurrency)
	if err != nil {
		t.Fatal(err)
	}

	// Reserva com TTL=1s e expiração controlada via SQL no passado para determinismo sem sleep longo
	rRes, err := svc.Reserve(ctx, ledger.ReserveRequest{
		SourceWalletID:      p1.ID,
		DestinationWalletID: house.ID,
		Amount:              150,
		ReferenceID:         "exp-1",
		TTLSeconds:          1,
		IdempotencyKey:      "exp-k-1",
		Actor:               ledger.Actor{Type: "service", ID: "test-suite"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := env.Pool.Exec(ctx, "UPDATE wallet_reservations SET expires_at = now() - interval '5 seconds' WHERE id = $1", rRes.Value.ID); err != nil {
		t.Fatal(err)
	}
	expiredCount, err := svc.ExpireReservations(ctx, 50)
	if err != nil || expiredCount != 1 {
		t.Fatalf("expected 1 expired reservation, got %d err=%v", expiredCount, err)
	}
	w1, _ := svc.GetWallet(ctx, p1.ID)
	if w1.AvailableBalance != 500 || w1.ReservedBalance != 0 {
		t.Fatalf("expected balance restored after expiry, got %+v", w1)
	}

	// Outbox relay: falha na 1a tentativa e publica na 2a após next_attempt_at
	var failFirst atomic.Bool
	failFirst.Store(true)
	var delivered []int64
	relay := ledger.NewOutboxRelay(svc, ledger.PublisherFunc(func(_ context.Context, evt ledger.OutboxEventDTO) error {
		if failFirst.Swap(false) {
			return errors.New("broker timeout")
		}
		delivered = append(delivered, evt.ID)
		return nil
	}), 50)

	pub1, fail1, err := relay.DispatchOnce(ctx)
	if err != nil || fail1 != 1 || pub1 == 0 {
		t.Fatalf("expected partial failure on first dispatch, got pub=%d fail=%d err=%v", pub1, fail1, err)
	}

	if _, err := env.Pool.Exec(ctx, "UPDATE outbox_events SET next_attempt_at = now() - interval '1 second' WHERE status = 'FAILED'"); err != nil {
		t.Fatal(err)
	}
	pub2, fail2, err := relay.DispatchOnce(ctx)
	if err != nil || fail2 != 0 || pub2 != 1 {
		t.Fatalf("expected retry recovery of 1 event, got pub=%d fail=%d err=%v", pub2, fail2, err)
	}

	// Event replay monotônico estrito
	var replayedIDs []int64
	_, count, err := svc.ReplayEvents(ctx, 0, 10, func(_ context.Context, evt ledger.OutboxEventDTO) error {
		replayedIDs = append(replayedIDs, evt.ID)
		return nil
	})
	if err != nil || count == 0 {
		t.Fatalf("ReplayEvents failed: count=%d err=%v", count, err)
	}
	for i := 1; i < len(replayedIDs); i++ {
		if replayedIDs[i] <= replayedIDs[i-1] {
			t.Fatalf("out-of-order replay IDs: %v", replayedIDs)
		}
	}
}

func TestReconciliationDetectsDivergence(t *testing.T) {
	env, svc := setupService(t, 16)
	ctx := context.Background()

	p1 := createAndFundPlayer(t, svc, "recon-p1", 400)

	// Simula corrupção externa em wallets.reserved_balance para provar que a reconciliação detecta a falha
	if _, err := env.Pool.Exec(ctx, "UPDATE wallets SET reserved_balance = reserved_balance + 50 WHERE id = $1", p1.ID); err != nil {
		t.Fatal(err)
	}

	rep, err := svc.RunReconciliation(ctx, ledger.Actor{Type: "service", ID: "recon-detect"})
	if err != nil {
		t.Fatal(err)
	}
	if rep.Status != "FAILED" || rep.DiscrepancyCount == 0 {
		t.Fatalf("expected reconciliation to detect discrepancy, got %+v", rep)
	}

	// Restaura estado e confirma PASSED novamente
	if _, err := env.Pool.Exec(ctx, "UPDATE wallets SET reserved_balance = reserved_balance - 50 WHERE id = $1", p1.ID); err != nil {
		t.Fatal(err)
	}
	repClean, err := svc.RunReconciliation(ctx, ledger.Actor{Type: "service", ID: "recon-clean"})
	if err != nil {
		t.Fatal(err)
	}
	if repClean.Status != "PASSED" || repClean.DiscrepancyCount != 0 {
		t.Fatalf("expected clean reconciliation after restore, got %+v", repClean)
	}
}

func TestPropertyStatefulModelVsPostgres(t *testing.T) {
	_, svc := setupService(t, 32)
	ctx := context.Background()

	pA := createAndFundPlayer(t, svc, "prop-a", 1000)
	pB := createAndFundPlayer(t, svc, "prop-b", 1000)
	house, err := svc.GetWalletByOwner(ctx, ledger.SystemHouseOwnerID, domain.DefaultCurrency)
	if err != nil {
		t.Fatal(err)
	}

	modelAvail := map[uuid.UUID]int64{pA.ID: 1000, pB.ID: 1000}
	modelResv := map[uuid.UUID]int64{pA.ID: 0, pB.ID: 0}
	type pendingRes struct {
		id  uuid.UUID
		src uuid.UUID
		amt int64
	}
	var pendings []pendingRes

	rapid.Check(t, func(rt *rapid.T) {
		op := rapid.IntRange(0, 4).Draw(rt, "op")
		switch op {
		case 0: // Grant
			target := pA.ID
			if rapid.Bool().Draw(rt, "isB") {
				target = pB.ID
			}
			amt := rapid.Int64Range(1, 200).Draw(rt, "grantAmt")
			if _, err := svc.GrantCredits(ctx, ledger.GrantCreditsRequest{
				WalletID:       target,
				Amount:         amt,
				ReferenceID:    "prop-g-" + uuid.NewString(),
				IdempotencyKey: "prop-gk-" + uuid.NewString(),
				Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
			}); err != nil {
				rt.Fatalf("Grant failed: %v", err)
			}
			modelAvail[target] += amt

		case 1: // Transfer
			from, to := pA.ID, pB.ID
			if rapid.Bool().Draw(rt, "swap") {
				from, to = pB.ID, pA.ID
			}
			amt := rapid.Int64Range(1, 500).Draw(rt, "trAmt")
			_, err := svc.Transfer(ctx, ledger.TransferRequest{
				FromWalletID:   from,
				ToWalletID:     to,
				Amount:         amt,
				ReferenceID:    "prop-t-" + uuid.NewString(),
				IdempotencyKey: "prop-tk-" + uuid.NewString(),
				Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
			})
			if modelAvail[from] >= amt {
				if err != nil {
					rt.Fatalf("expected transfer to succeed, got %v", err)
				}
				modelAvail[from] -= amt
				modelAvail[to] += amt
			} else if !errors.Is(err, domain.ErrInsufficientFunds) {
				rt.Fatalf("expected ErrInsufficientFunds, got %v", err)
			}

		case 2: // Reserve
			src := pA.ID
			if rapid.Bool().Draw(rt, "resB") {
				src = pB.ID
			}
			amt := rapid.Int64Range(1, 300).Draw(rt, "resAmt")
			res, err := svc.Reserve(ctx, ledger.ReserveRequest{
				SourceWalletID:      src,
				DestinationWalletID: house.ID,
				Amount:              amt,
				ReferenceID:         "prop-r-" + uuid.NewString(),
				TTLSeconds:          300,
				IdempotencyKey:      "prop-rk-" + uuid.NewString(),
				Actor:               ledger.Actor{Type: "service", ID: "test-suite"},
			})
			if modelAvail[src] >= amt {
				if err != nil {
					rt.Fatalf("expected reserve to succeed, got %v", err)
				}
				modelAvail[src] -= amt
				modelResv[src] += amt
				pendings = append(pendings, pendingRes{id: res.Value.ID, src: src, amt: amt})
			} else if !errors.Is(err, domain.ErrInsufficientFunds) {
				rt.Fatalf("expected ErrInsufficientFunds on reserve, got %v", err)
			}

		case 3: // Capture (parcial ou total)
			if len(pendings) == 0 {
				return
			}
			r := pendings[0]
			pendings = pendings[1:]
			capAmt := rapid.Int64Range(1, r.amt).Draw(rt, "capAmt")
			if _, err := svc.CaptureReservation(ctx, ledger.CaptureReservationRequest{
				ReservationID:  r.id,
				Amount:         &capAmt,
				IdempotencyKey: "prop-ck-" + uuid.NewString(),
				Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
			}); err != nil {
				rt.Fatalf("Capture failed: %v", err)
			}
			modelResv[r.src] -= r.amt
			modelAvail[r.src] += (r.amt - capAmt)

		case 4: // Release
			if len(pendings) == 0 {
				return
			}
			r := pendings[0]
			pendings = pendings[1:]
			if _, err := svc.ReleaseReservation(ctx, ledger.ReleaseReservationRequest{
				ReservationID:  r.id,
				IdempotencyKey: "prop-relk-" + uuid.NewString(),
				Actor:          ledger.Actor{Type: "service", ID: "test-suite"},
			}); err != nil {
				rt.Fatalf("Release failed: %v", err)
			}
			modelResv[r.src] -= r.amt
			modelAvail[r.src] += r.amt
		}

		for _, id := range []uuid.UUID{pA.ID, pB.ID} {
			w, err := svc.GetWallet(ctx, id)
			if err != nil {
				rt.Fatal(err)
			}
			if w.AvailableBalance != modelAvail[id] || w.ReservedBalance != modelResv[id] {
				rt.Fatalf("state mismatch for %s: db=(%d,%d) model=(%d,%d)",
					id, w.AvailableBalance, w.ReservedBalance, modelAvail[id], modelResv[id])
			}
		}
	})

	rep, err := svc.RunReconciliation(ctx, ledger.Actor{Type: "service", ID: "rapid-stateful"})
	if err != nil || rep.Status != "PASSED" || rep.DiscrepancyCount != 0 {
		t.Fatalf("final reconciliation failed: %+v err=%v", rep, err)
	}
}
