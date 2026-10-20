package engine

import (
	"context"
	"errors"
	"fmt"
	"hash/fnv"
	"strings"
	"sync"
	"time"
	"unicode"

	"core-zero/internal/audit"
	"core-zero/internal/model"
	"core-zero/internal/rng"
	"core-zero/internal/wallet"
)

const roundLockShards = 256

var (
	ErrMissingField      = errors.New("engine: required field missing")
	ErrInvalidIdentifier = errors.New("engine: identifier invalid or contains forbidden characters")
	ErrRoundInProgress   = errors.New("engine: round is already in progress or pending recovery")
	ErrSettlementFail    = errors.New("engine: settlement failed after outcome persisted; reconciliation required")
)

// PlayRequest representa uma solicitação isolada de execução de rodada (sem autoridade de resultado pelo frontend).
type PlayRequest struct {
	RoundID      string         `json:"round_id"`
	SessionID    string         `json:"session_id"`
	PlayerID     string         `json:"player_id"`
	ModelID      string         `json:"model_id"`
	ModelVersion string         `json:"model_version"`
	SeedID       string         `json:"seed_id"`
	Stake        int64          `json:"stake"`
	BetParams    map[string]any `json:"bet_params"`
}

// RecoveryReport resume o resultado da recuperação de rodadas interrompidas.
type RecoveryReport struct {
	Inspected             int      `json:"inspected"`
	Settled               int      `json:"settled"`
	Cancelled             int      `json:"cancelled"`
	ReconciliationPending int      `json:"reconciliation_pending"`
	RecoveredRoundIDs     []string `json:"recovered_round_ids"`
}

// Engine orquestra RNG criptográfico, registro imutável de modelos, carteira, WAL e auditoria.
// Recebe explicitamente *rng.CryptoProvider para impedir qualquer injeção de semente de teste no runtime.
type Engine struct {
	rng        *rng.CryptoProvider
	registry   *model.Registry
	wallet     wallet.Adapter
	store      *RoundStore
	audit      *audit.Logger
	roundLocks [roundLockShards]sync.Mutex
}

// NewEngine cria o motor de execução de produção.
func NewEngine(rngProvider *rng.CryptoProvider, reg *model.Registry, wal wallet.Adapter, store *RoundStore, auditLog *audit.Logger) (*Engine, error) {
	if rngProvider == nil || reg == nil || wal == nil || store == nil || auditLog == nil {
		return nil, errors.New("engine: all dependencies must be non-nil")
	}
	return &Engine{
		rng:      rngProvider,
		registry: reg,
		wallet:   wal,
		store:    store,
		audit:    auditLog,
	}, nil
}

func (e *Engine) lockRound(roundID string) func() {
	h := fnv.New32a()
	_, _ = h.Write([]byte(roundID))
	mu := &e.roundLocks[h.Sum32()&(roundLockShards-1)]
	mu.Lock()
	return mu.Unlock
}

func validateIdentifier(id string) error {
	if len(id) == 0 || len(id) > 128 {
		return ErrInvalidIdentifier
	}
	for _, r := range id {
		if unicode.IsSpace(r) || unicode.IsControl(r) || r == '|' {
			return ErrInvalidIdentifier
		}
	}
	return nil
}

// PlayRound executa o ciclo completo de uma rodada garantindo atomicidade, imutabilidade do sorteio e recuperação segura.
func (e *Engine) PlayRound(ctx context.Context, req PlayRequest) (*RoundRecord, error) {
	if req.RoundID == "" || req.SessionID == "" || req.PlayerID == "" || req.ModelID == "" || req.SeedID == "" {
		return nil, ErrMissingField
	}
	if err := validateIdentifier(req.RoundID); err != nil {
		return nil, err
	}
	if err := validateIdentifier(req.SessionID); err != nil {
		return nil, err
	}
	if err := validateIdentifier(req.PlayerID); err != nil || strings.HasPrefix(req.PlayerID, "system:") {
		return nil, ErrInvalidIdentifier
	}
	if err := validateIdentifier(req.SeedID); err != nil {
		return nil, err
	}
	if err := model.ValidateStake(req.Stake); err != nil {
		return nil, err
	}

	m, err := e.registry.Get(req.ModelID, req.ModelVersion)
	if err != nil {
		return nil, err
	}
	modelID, modelVersion, specDigest := m.Identity()
	cleanParams := NormalizeBetParams(req.BetParams)
	validatedParams, err := m.ValidateParams(cleanParams)
	if err != nil {
		return nil, err
	}

	unlock := e.lockRound(req.RoundID)
	defer unlock()

	paramsDigest := ComputeParamsDigest(req.SessionID, req.PlayerID, modelID, modelVersion, req.SeedID, req.Stake, cleanParams)
	if existing, ok := e.store.Get(req.RoundID); ok {
		if existing.ParamsDigest != paramsDigest {
			return nil, ErrDuplicateRoundConflict
		}
		if existing.State == StateSettled || existing.State == StateCancelled {
			return existing, nil
		}
		if existing.State == StateOutcomeGenerated || existing.State == StateReconciliationRequired {
			return e.settlePersistedRound(ctx, existing)
		}
		return existing, ErrRoundInProgress
	}

	if err := e.rng.ValidateActiveSeedForSession(req.SessionID, req.SeedID); err != nil {
		return nil, err
	}

	now := time.Now().UTC().Format(time.RFC3339Nano)
	rec := &RoundRecord{
		RoundID:         req.RoundID,
		SessionID:       req.SessionID,
		PlayerID:        req.PlayerID,
		ModelID:         modelID,
		ModelVersion:    modelVersion,
		ModelSpecDigest: specDigest,
		Stake:           req.Stake,
		BetParams:       cleanParams,
		ParamsDigest:    paramsDigest,
		State:           StateCreated,
		SeedID:          req.SeedID,
		CreatedAtUTC:    now,
		UpdatedAtUTC:    now,
	}
	if err := e.store.Save(rec); err != nil {
		return nil, err
	}
	if _, err := e.audit.Append("ROUND_CREATED", rec.RoundID, rec.SessionID, map[string]any{
		"player_id":         rec.PlayerID,
		"model_id":          rec.ModelID,
		"model_version":     rec.ModelVersion,
		"model_spec_digest": rec.ModelSpecDigest,
		"stake":             rec.Stake,
		"seed_id":           rec.SeedID,
	}); err != nil {
		return rec, err
	}

	// 1. Reserva de créditos virtuais antes do sorteio (No Money, No Honey).
	resReceipt, err := e.wallet.Reserve(ctx, wallet.ReserveRequest{
		IdempotencyKey: "reserve:" + rec.RoundID,
		PlayerID:       rec.PlayerID,
		RoundID:        rec.RoundID,
		Amount:         rec.Stake,
	})
	if err != nil {
		rec.State = StateCancelled
		rec.LastError = err.Error()
		rec.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
		_ = e.store.Save(rec)
		_, _ = e.audit.Append("ROUND_CANCELLED", rec.RoundID, rec.SessionID, map[string]any{"reason": err.Error()})
		return rec, err
	}

	rec.ReservationID = resReceipt.ReservationID
	rec.State = StateReserved
	rec.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
	if err := e.store.Save(rec); err != nil {
		_, _ = e.wallet.CancelReserve(ctx, wallet.CancelRequest{
			IdempotencyKey: "cancel:" + rec.RoundID,
			ReservationID:  resReceipt.ReservationID,
			PlayerID:       rec.PlayerID,
			RoundID:        rec.RoundID,
			Reason:         "wal save failed after reserve: " + err.Error(),
		})
		return rec, err
	}
	if _, err := e.audit.Append("ROUND_RESERVED", rec.RoundID, rec.SessionID, map[string]any{
		"reservation_id": rec.ReservationID,
		"stake":          rec.Stake,
	}); err != nil {
		return rec, err
	}

	// 2. Aloca stream criptográfico (nonce único para a sessão dona da semente) e avalia modelo puro (Blind Math).
	alloc, err := e.rng.AllocateRoundStream(rec.SessionID, rec.SeedID)
	if err != nil {
		return e.cancelReservedRound(ctx, rec, "rng allocation failed: "+err.Error(), err)
	}
	outcome, err := m.Evaluate(alloc.Stream, validatedParams)
	if err != nil {
		return e.cancelReservedRound(ctx, rec, "model evaluation failed: "+err.Error(), err)
	}
	payout, err := model.ComputePayout(rec.Stake, outcome.MultiplierNum, outcome.MultiplierDen)
	if err != nil {
		return e.cancelReservedRound(ctx, rec, "payout compute failed: "+err.Error(), err)
	}

	// 3. Persiste o resultado IMUTÁVEL antes de liquidar (crash-safe: nunca haverá re-sorteio).
	rec.ServerSeedHash = alloc.ServerSeedHash
	rec.ClientSeed = alloc.ClientSeed
	rec.Nonce = alloc.Nonce
	rec.Outcome = &outcome
	rec.Payout = payout
	rec.OutcomeIntegrityHash = ComputeOutcomeIntegrityHash(rec)
	rec.State = StateOutcomeGenerated
	rec.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
	if err := e.store.Save(rec); err != nil {
		return rec, err
	}
	if _, err := e.audit.Append("ROUND_OUTCOME_GENERATED", rec.RoundID, rec.SessionID, map[string]any{
		"server_seed_hash":       rec.ServerSeedHash,
		"client_seed":            rec.ClientSeed,
		"nonce":                  rec.Nonce,
		"outcome":                rec.Outcome,
		"payout":                 rec.Payout,
		"outcome_integrity_hash": rec.OutcomeIntegrityHash,
	}); err != nil {
		return rec, err
	}

	// 4. Liquidação no ledger com idempotency key determinística.
	return e.settlePersistedRound(ctx, rec)
}

func (e *Engine) cancelReservedRound(ctx context.Context, rec *RoundRecord, reason string, cause error) (*RoundRecord, error) {
	if _, err := e.wallet.CancelReserve(ctx, wallet.CancelRequest{
		IdempotencyKey: "cancel:" + rec.RoundID,
		ReservationID:  rec.ReservationID,
		PlayerID:       rec.PlayerID,
		RoundID:        rec.RoundID,
		Reason:         reason,
	}); err != nil {
		rec.LastError = fmt.Sprintf("%s; cancel failed: %v", reason, err)
		rec.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
		_ = e.store.Save(rec)
		if cause != nil {
			return rec, cause
		}
		return rec, err
	}
	rec.State = StateCancelled
	rec.LastError = reason
	rec.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
	if err := e.store.Save(rec); err != nil {
		return rec, err
	}
	_, _ = e.audit.Append("ROUND_CANCELLED", rec.RoundID, rec.SessionID, map[string]any{"reason": reason})
	return rec, cause
}

func (e *Engine) settlePersistedRound(ctx context.Context, rec *RoundRecord) (*RoundRecord, error) {
	if rec.Outcome == nil || rec.OutcomeIntegrityHash != ComputeOutcomeIntegrityHash(rec) {
		return rec, ErrTamperedRecord
	}
	receipt, err := e.wallet.Settle(ctx, wallet.SettleRequest{
		IdempotencyKey: "settle:" + rec.RoundID,
		ReservationID:  rec.ReservationID,
		PlayerID:       rec.PlayerID,
		RoundID:        rec.RoundID,
		Stake:          rec.Stake,
		Payout:         rec.Payout,
	})
	if err != nil {
		rec.State = StateReconciliationRequired
		rec.LastError = err.Error()
		rec.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
		_ = e.store.Save(rec)
		_, _ = e.audit.Append("ROUND_RECONCILIATION_REQUIRED", rec.RoundID, rec.SessionID, map[string]any{
			"error":  err.Error(),
			"nonce":  rec.Nonce,
			"payout": rec.Payout,
		})
		return rec, fmt.Errorf("%w: %v", ErrSettlementFail, err)
	}

	rec.State = StateSettled
	rec.LastError = ""
	rec.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
	if err := e.store.Save(rec); err != nil {
		return rec, err
	}
	if _, err := e.audit.Append("ROUND_SETTLED", rec.RoundID, rec.SessionID, map[string]any{
		"operation_id": receipt.OperationID,
		"replayed":     receipt.Replayed,
		"payout":       rec.Payout,
	}); err != nil {
		return rec, err
	}
	return rec, nil
}

// RecoverPendingRounds retoma rodadas interrompidas sem nunca gerar um novo sorteio para resultados já persistidos.
func (e *Engine) RecoverPendingRounds(ctx context.Context) (RecoveryReport, error) {
	var rep RecoveryReport
	pending := e.store.PendingRounds()
	rep.Inspected = len(pending)

	for _, rec := range pending {
		unlock := e.lockRound(rec.RoundID)
		current, ok := e.store.Get(rec.RoundID)
		if !ok {
			unlock()
			continue
		}

		switch current.State {
		case StateCreated:
			_, cancelErr := e.wallet.CancelReserve(ctx, wallet.CancelRequest{
				IdempotencyKey: "cancel:" + current.RoundID,
				ReservationID:  current.ReservationID,
				PlayerID:       current.PlayerID,
				RoundID:        current.RoundID,
				Reason:         "recovered from CREATED state",
			})
			if cancelErr != nil && !errors.Is(cancelErr, wallet.ErrReservationNotFound) {
				current.LastError = "created recovery cancel failed: " + cancelErr.Error()
				current.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
				_ = e.store.Save(current)
				rep.ReconciliationPending++
			} else {
				current.State = StateCancelled
				current.LastError = "recovered before wallet reservation confirmation"
				current.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
				if err := e.store.Save(current); err != nil {
					unlock()
					return rep, err
				}
				_, _ = e.audit.Append("ROUND_RECOVERED_CANCELLED", current.RoundID, current.SessionID, map[string]any{"prior_state": StateCreated})
				rep.Cancelled++
				rep.RecoveredRoundIDs = append(rep.RecoveredRoundIDs, current.RoundID)
			}

		case StateReserved:
			if _, err := e.cancelReservedRound(ctx, current, "recovered before outcome generation", nil); err != nil {
				rep.ReconciliationPending++
			} else {
				_, _ = e.audit.Append("ROUND_RECOVERED_CANCELLED", current.RoundID, current.SessionID, map[string]any{"prior_state": StateReserved})
				rep.Cancelled++
				rep.RecoveredRoundIDs = append(rep.RecoveredRoundIDs, current.RoundID)
			}

		case StateOutcomeGenerated, StateReconciliationRequired:
			settled, err := e.settlePersistedRound(ctx, current)
			if err != nil {
				rep.ReconciliationPending++
			} else if settled.State == StateSettled {
				_, _ = e.audit.Append("ROUND_RECOVERED_SETTLED", settled.RoundID, settled.SessionID, map[string]any{
					"nonce":  settled.Nonce,
					"payout": settled.Payout,
				})
				rep.Settled++
				rep.RecoveredRoundIDs = append(rep.RecoveredRoundIDs, settled.RoundID)
			}
		}
		unlock()
	}
	return rep, nil
}
