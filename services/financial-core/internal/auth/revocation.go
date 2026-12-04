package auth

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrTokenRevoked          = errors.New("token has been revoked")
	ErrRevocationUnavailable = errors.New("revocation store unavailable")
)

// RevocationRecord representa uma entrada autoritativa de revogação por JTI no PostgreSQL.
type RevocationRecord struct {
	JTI       string
	Subject   string
	Reason    string
	RevokedBy string
	ExpiresAt time.Time
}

// RevocationChecker consulta e registra revogações sem depender exclusivamente do Redis.
type RevocationChecker interface {
	IsRevoked(ctx context.Context, jti string) (bool, error)
	Revoke(ctx context.Context, rec RevocationRecord) error
}

// PGRevocationStore persiste e consulta revogações na tabela public.revoked_tokens sob contexto RLS.
type PGRevocationStore struct {
	pool *pgxpool.Pool
}

func NewPGRevocationStore(pool *pgxpool.Pool) *PGRevocationStore {
	return &PGRevocationStore{pool: pool}
}

func (s *PGRevocationStore) IsRevoked(ctx context.Context, jti string) (bool, error) {
	if s == nil || s.pool == nil {
		return false, ErrRevocationUnavailable
	}
	trimmed := strings.TrimSpace(jti)
	if trimmed == "" {
		return false, nil
	}
	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted, AccessMode: pgx.ReadOnly})
	if err != nil {
		return false, errors.Join(ErrRevocationUnavailable, err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx, `SELECT fc_sec.set_tx_context($1, $2)`, RoleService, "auth-revocation"); err != nil {
		return false, errors.Join(ErrRevocationUnavailable, err)
	}
	var revoked bool
	if err := tx.QueryRow(
		ctx,
		`SELECT EXISTS(SELECT 1 FROM public.revoked_tokens WHERE jti = $1 AND expires_at > now())`,
		trimmed,
	).Scan(&revoked); err != nil {
		return false, errors.Join(ErrRevocationUnavailable, err)
	}
	if err := tx.Commit(ctx); err != nil {
		return false, errors.Join(ErrRevocationUnavailable, err)
	}
	return revoked, nil
}

func (s *PGRevocationStore) Revoke(ctx context.Context, rec RevocationRecord) error {
	if s == nil || s.pool == nil {
		return ErrRevocationUnavailable
	}
	trimmed := strings.TrimSpace(rec.JTI)
	if trimmed == "" {
		return ErrMissingJTI
	}
	exp := rec.ExpiresAt.UTC()
	if exp.IsZero() {
		exp = time.Now().UTC().Add(24 * time.Hour)
	}
	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return errors.Join(ErrRevocationUnavailable, err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx, `SELECT fc_sec.set_tx_context($1, $2)`, RoleAdmin, sanitizeRevoker(rec.RevokedBy)); err != nil {
		return errors.Join(ErrRevocationUnavailable, err)
	}
	if _, err := tx.Exec(
		ctx,
		`INSERT INTO public.revoked_tokens (jti, subject, reason, revoked_by, expires_at)
		 VALUES ($1, $2, $3, $4, $5)
		 ON CONFLICT (jti) DO UPDATE
		 SET reason = EXCLUDED.reason,
		     revoked_by = EXCLUDED.revoked_by,
		     revoked_at = now(),
		     expires_at = GREATEST(public.revoked_tokens.expires_at, EXCLUDED.expires_at)`,
		trimmed, strings.TrimSpace(rec.Subject), strings.TrimSpace(rec.Reason), sanitizeRevoker(rec.RevokedBy), exp,
	); err != nil {
		return errors.Join(ErrRevocationUnavailable, err)
	}
	return tx.Commit(ctx)
}

func sanitizeRevoker(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return "admin"
	}
	if len(trimmed) > 64 {
		return trimmed[:64]
	}
	return trimmed
}
