package ledger

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"strings"
	"time"

	"github.com/core-zero/financial-core/internal/db"
	"github.com/core-zero/financial-core/internal/domain"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

const (
	maxTxRetries        = 4
	retryBaseBackoff    = 5 * time.Millisecond
	retryMaxBackoff     = 100 * time.Millisecond
	maxIdempotencyBytes = 255
)

func cryptoRandInt64N(max int64) int64 {
	if max <= 1 {
		return 0
	}
	v, err := rand.Int(rand.Reader, big.NewInt(max))
	if err != nil {
		return max / 2
	}
	return v.Int64()
}

func validateIdempotencyKey(raw string) (string, error) {
	key := strings.TrimSpace(raw)
	if key == "" {
		return "", domain.ErrIdempotencyKeyRequired
	}
	if len(key) > maxIdempotencyBytes {
		return "", fmt.Errorf("%w: idempotency key exceeds %d bytes", domain.ErrInvalidInput, maxIdempotencyBytes)
	}
	for i := 0; i < len(key); i++ {
		if key[i] < 0x20 || key[i] == 0x7f {
			return "", fmt.Errorf("%w: idempotency key contains control characters", domain.ErrInvalidInput)
		}
	}
	return key, nil
}

// withTx executa fn em READ COMMITTED com retry por full jitter apenas para 40001 e 40P01.
func (s *Service) withTx(ctx context.Context, opts pgx.TxOptions, fn func(ctx context.Context, q *db.Queries) error) error {
	return s.withRawTx(ctx, opts, nil, func(ctx context.Context, _ pgx.Tx, q *db.Queries) error {
		return fn(ctx, q)
	})
}

// withActorReadTx executa consulta somente leitura com contexto RLS do ator no PostgreSQL.
func (s *Service) withActorReadTx(ctx context.Context, actor Actor, fn func(ctx context.Context, q *db.Queries) error) error {
	return s.withTx(WithDBActor(ctx, actor), pgx.TxOptions{
		IsoLevel:   pgx.ReadCommitted,
		AccessMode: pgx.ReadOnly,
	}, fn)
}

func (s *Service) withRawTx(
	ctx context.Context,
	opts pgx.TxOptions,
	extraRetryable func(error) bool,
	fn func(ctx context.Context, tx pgx.Tx, q *db.Queries) error,
) error {
	dbActor, ok := dbActorFromContext(ctx)
	if !ok {
		return fmt.Errorf("%w: missing explicit DB RLS actor in context", domain.ErrUnauthorizedOwnership)
	}
	if _, roleOK := normalizeDBRole(dbActor.Type); !roleOK {
		return fmt.Errorf("%w: invalid DB RLS actor role %q", domain.ErrUnauthorizedOwnership, dbActor.Type)
	}
	if _, idOK := sanitizeDBActorID(dbActor.ID); !idOK {
		return fmt.Errorf("%w: missing DB RLS actor id", domain.ErrUnauthorizedOwnership)
	}

	var lastErr error
	for attempt := 0; attempt <= maxTxRetries; attempt++ {
		if ctx.Err() != nil {
			return ctx.Err()
		}

		tx, err := s.pool.BeginTx(ctx, opts)
		if err != nil {
			return err
		}

		dbActor, ok := dbActorFromContext(ctx)
		if !ok {
			_ = tx.Rollback(ctx)
			return fmt.Errorf("%w: missing explicit DB RLS actor in context", domain.ErrUnauthorizedOwnership)
		}
		if ctxErr := applyTxRLSContext(ctx, tx, dbActor); ctxErr != nil {
			_ = tx.Rollback(ctx)
			return mapPgError(ctxErr)
		}

		qtx := s.queries.WithTx(tx)
		err = fn(ctx, tx, qtx)
		if err == nil {
			if commitErr := tx.Commit(ctx); commitErr != nil {
				err = commitErr
			} else {
				return nil
			}
		} else {
			_ = tx.Rollback(ctx)
		}

		lastErr = err
		retry := isRetryablePgError(err) || (extraRetryable != nil && extraRetryable(err))
		if !retry || attempt == maxTxRetries {
			return mapPgError(err)
		}

		// Full jitter criptográfico respeitando deadline do contexto.
		exp := retryBaseBackoff << attempt
		if exp > retryMaxBackoff {
			exp = retryMaxBackoff
		}
		sleepDur := time.Duration(cryptoRandInt64N(int64(exp) + 1))
		timer := time.NewTimer(sleepDur)
		select {
		case <-ctx.Done():
			timer.Stop()
			return ctx.Err()
		case <-timer.C:
		}
	}
	return mapPgError(lastErr)
}

func isRetryablePgError(err error) bool {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) {
		return false
	}
	return pgErr.Code == "40001" || pgErr.Code == "40P01"
}

func mapPgError(err error) error {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) {
		return err
	}
	switch pgErr.Code {
	case "23505":
		switch pgErr.ConstraintName {
		case "wallets_owner_currency_uniq":
			return domain.ErrWalletAlreadyExists
		case "idx_ledger_transactions_reversed_uniq":
			return domain.ErrAlreadyReversed
		}
	case "23514":
		if pgErr.ConstraintName == "wallets_player_available_non_negative" || pgErr.ConstraintName == "wallets_reserved_non_negative" {
			return domain.ErrInsufficientFunds
		}
	case "42501":
		return domain.ErrUnauthorizedOwnership
	case "22021", "22P05", "22P02":
		return fmt.Errorf("%w: invalid encoded text or escape sequence", domain.ErrInvalidInput)
	}
	return err
}

// executeIdempotent garante execução exatamente-uma-vez por (operation, idempotencyKey) dentro da mesma transação ACID.
func executeIdempotent[T any](
	ctx context.Context,
	s *Service,
	operation string,
	idempotencyKey string,
	canonicalReq any,
	statusCode int32,
	fn func(ctx context.Context, q *db.Queries) (T, uuid.UUID, error),
) (IdempotentResult[T], error) {
	return executeIdempotentWithPreCheck(ctx, s, operation, idempotencyKey, canonicalReq, statusCode, nil, fn)
}

func executeIdempotentWithPreCheck[T any](
	ctx context.Context,
	s *Service,
	operation string,
	idempotencyKey string,
	canonicalReq any,
	statusCode int32,
	preCheck func(ctx context.Context, q *db.Queries) error,
	fn func(ctx context.Context, q *db.Queries) (T, uuid.UUID, error),
) (IdempotentResult[T], error) {
	var zero IdempotentResult[T]
	key, err := validateIdempotencyKey(idempotencyKey)
	if err != nil {
		return zero, err
	}

	reqHash, err := domain.CanonicalRequestHash(canonicalReq)
	if err != nil {
		return zero, err
	}

	var out IdempotentResult[T]
	err = s.withTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted}, func(ctx context.Context, q *db.Queries) error {
		if preCheck != nil {
			if pErr := preCheck(ctx, q); pErr != nil {
				return pErr
			}
		}
		_, err := q.TryInsertIdempotencyKey(ctx, db.TryInsertIdempotencyKeyParams{
			Operation:   operation,
			Key:         key,
			RequestHash: reqHash,
		})
		if err != nil {
			if !errors.Is(err, pgx.ErrNoRows) {
				return err
			}
			// Já existia: bloqueia a linha até a transação concorrente concluir.
			existing, getErr := q.GetIdempotencyKeyForUpdate(ctx, db.GetIdempotencyKeyForUpdateParams{
				Operation: operation,
				Key:       key,
			})
			if getErr != nil {
				return getErr
			}
			if existing.RequestHash != reqHash {
				return domain.ErrIdempotencyConflict
			}
			if existing.Status != "COMPLETED" {
				return domain.ErrIdempotencyInProgress
			}
			var cached T
			if uErr := json.Unmarshal(existing.ResponseBody, &cached); uErr != nil {
				return fmt.Errorf("unmarshal idempotent response: %w", uErr)
			}
			out = IdempotentResult[T]{Value: cached, Replayed: true}
			return nil
		}

		res, resourceID, opErr := fn(ctx, q)
		if opErr != nil {
			return opErr
		}

		if hook := s.getPreCommitHook(); hook != nil {
			if hErr := hook(ctx, operation); hErr != nil {
				return hErr
			}
		}

		bodyBytes, mErr := json.Marshal(res)
		if mErr != nil {
			return fmt.Errorf("marshal idempotent response: %w", mErr)
		}

		if cErr := q.CompleteIdempotencyKeyExec(ctx, db.CompleteIdempotencyKeyExecParams{
			Operation:      operation,
			Key:            key,
			ResponseStatus: statusCode,
			ResponseBody:   bodyBytes,
			ResourceID:     &resourceID,
		}); cErr != nil {
			return cErr
		}

		out = IdempotentResult[T]{Value: res, Replayed: false}
		return nil
	})
	if err != nil {
		return zero, err
	}
	return out, nil
}
