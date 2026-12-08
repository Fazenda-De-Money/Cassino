package engine

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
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

// RecoverySnapshot apresenta a contagem atual de rodadas pendentes e em reconciliação.
type RecoverySnapshot struct {
	TotalRounds                 int      `json:"total_rounds"`
	PendingCount                int      `json:"pending_count"`
	ReconciliationRequiredCount int      `json:"reconciliation_required_count"`
	CreatedCount                int      `json:"created_count"`
	ReservedCount               int      `json:"reserved_count"`
	OutcomeGeneratedCount       int      `json:"outcome_generated_count"`
	InFlightCount               int      `json:"in_flight_count"`
	PendingRoundIDs             []string `json:"pending_round_ids"`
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
	crash      crashRegistry
	clock      func() time.Time // relógio dos voos crash (substituível apenas em testes internos)
}

// NewEngine cria o motor de execução de produção.
func NewEngine(rngProvider *rng.CryptoProvider, reg *model.Registry, wal wallet.Adapter, store *RoundStore, auditLog *audit.Logger) (*Engine, error) {
	if rngProvider == nil || reg == nil || wal == nil || store == nil || auditLog == nil {
		return nil, errors.New("engine: all dependencies must be non-nil")
	}
	e := &Engine{
		rng:      rngProvider,
		registry: reg,
		wallet:   wal,
		store:    store,
		audit:    auditLog,
		crash:    newCrashRegistry(),
		clock:    time.Now,
	}
	e.adoptInFlightCrashRounds()
	return e, nil
}

type (
	auditRoundCreatedPayload struct {
		PlayerID        string `json:"player_id"`
		ModelID         string `json:"model_id"`
		ModelVersion    string `json:"model_version"`
		ModelSpecDigest string `json:"model_spec_digest"`
		Stake           int64  `json:"stake"`
		SeedID          string `json:"seed_id"`
	}
	auditRoundReservedPayload struct {
		ReservationID string `json:"reservation_id"`
		Stake         int64  `json:"stake"`
	}
	auditRoundOutcomePayload struct {
		ServerSeedHash       string         `json:"server_seed_hash"`
		ClientSeed           string         `json:"client_seed"`
		Nonce                uint64         `json:"nonce"`
		Outcome              *model.Outcome `json:"outcome"`
		Payout               int64          `json:"payout"`
		OutcomeIntegrityHash string         `json:"outcome_integrity_hash"`
	}
	auditRoundSettledPayload struct {
		OperationID string `json:"operation_id"`
		Replayed    bool   `json:"replayed"`
		Payout      int64  `json:"payout"`
	}
	auditRoundReasonPayload struct {
		Reason string `json:"reason"`
	}
	auditRoundReconciliationPayload struct {
		Error  string `json:"error"`
		Nonce  uint64 `json:"nonce,omitempty"`
		Payout int64  `json:"payout,omitempty"`
	}
	auditRoundRecoveredCancelPayload struct {
		PriorState   RoundState `json:"prior_state"`
		RemoteStatus string     `json:"remote_status,omitempty"`
	}
	auditRoundRecoveredSettledPayload struct {
		Nonce  uint64 `json:"nonce"`
		Payout int64  `json:"payout"`
	}
)

func appendCreatedAuditPayload(rec *RoundRecord) (json.RawMessage, bool) {
	bp := auditPayloadPool.Get().(*[]byte)
	b := (*bp)[:0]
	var ok bool
	b = append(b, `{"player_id":`...)
	if b, ok = appendJSONASCIIString(b, rec.PlayerID); ok {
		b = append(b, `,"model_id":`...)
		if b, ok = appendJSONASCIIString(b, rec.ModelID); ok {
			b = append(b, `,"model_version":`...)
			if b, ok = appendJSONASCIIString(b, rec.ModelVersion); ok {
				b = append(b, `,"model_spec_digest":`...)
				if b, ok = appendJSONASCIIString(b, rec.ModelSpecDigest); ok {
					b = append(b, `,"stake":`...)
					b = strconv.AppendInt(b, rec.Stake, 10)
					b = append(b, `,"seed_id":`...)
					if b, ok = appendJSONASCIIString(b, rec.SeedID); ok {
						b = append(b, '}')
						out := append([]byte(nil), b...)
						*bp = b
						auditPayloadPool.Put(bp)
						return json.RawMessage(out), true
					}
				}
			}
		}
	}
	auditPayloadPool.Put(bp)
	return nil, false
}

func appendReservedAuditPayload(resID string, stake int64) (json.RawMessage, bool) {
	bp := auditPayloadPool.Get().(*[]byte)
	b := (*bp)[:0]
	var ok bool
	b = append(b, `{"reservation_id":`...)
	if b, ok = appendJSONASCIIString(b, resID); ok {
		b = append(b, `,"stake":`...)
		b = strconv.AppendInt(b, stake, 10)
		b = append(b, '}')
		out := append([]byte(nil), b...)
		*bp = b
		auditPayloadPool.Put(bp)
		return json.RawMessage(out), true
	}
	auditPayloadPool.Put(bp)
	return nil, false
}

func appendOutcomeAuditPayload(rec *RoundRecord) (json.RawMessage, bool) {
	bp := auditPayloadPool.Get().(*[]byte)
	b := (*bp)[:0]
	var ok bool
	b = append(b, `{"server_seed_hash":`...)
	if b, ok = appendJSONASCIIString(b, rec.ServerSeedHash); ok {
		b = append(b, `,"client_seed":`...)
		if b, ok = appendJSONASCIIString(b, rec.ClientSeed); ok {
			b = append(b, `,"nonce":`...)
			b = strconv.AppendUint(b, rec.Nonce, 10)
			b = append(b, `,"outcome":`...)
			if b, ok = appendOutcomeFast(b, rec.Outcome); ok {
				b = append(b, `,"payout":`...)
				b = strconv.AppendInt(b, rec.Payout, 10)
				b = append(b, `,"outcome_integrity_hash":`...)
				if b, ok = appendJSONASCIIString(b, rec.OutcomeIntegrityHash); ok {
					b = append(b, '}')
					out := append([]byte(nil), b...)
					*bp = b
					auditPayloadPool.Put(bp)
					return json.RawMessage(out), true
				}
			}
		}
	}
	auditPayloadPool.Put(bp)
	return nil, false
}

func appendSettledAuditPayload(opID string, replayed bool, payout int64) (json.RawMessage, bool) {
	bp := auditPayloadPool.Get().(*[]byte)
	b := (*bp)[:0]
	var ok bool
	b = append(b, `{"operation_id":`...)
	if b, ok = appendJSONASCIIString(b, opID); ok {
		b = append(b, `,"replayed":`...)
		b = strconv.AppendBool(b, replayed)
		b = append(b, `,"payout":`...)
		b = strconv.AppendInt(b, payout, 10)
		b = append(b, '}')
		out := append([]byte(nil), b...)
		*bp = b
		auditPayloadPool.Put(bp)
		return json.RawMessage(out), true
	}
	auditPayloadPool.Put(bp)
	return nil, false
}

var auditPayloadPool = sync.Pool{
	New: func() any {
		b := make([]byte, 0, 512)
		return &b
	},
}

func (e *Engine) lockRound(roundID string) func() {
	var h uint32 = 2166136261
	for i := 0; i < len(roundID); i++ {
		h ^= uint32(roundID[i])
		h *= 16777619
	}
	mu := &e.roundLocks[h&(roundLockShards-1)]
	mu.Lock()
	return mu.Unlock
}

// GetRound retorna cópia segura de uma rodada persistida.
func (e *Engine) GetRound(roundID string) (*RoundRecord, bool) {
	return e.store.Get(roundID)
}

// PersistenceHealthCheck valida a saúde operacional de RoundStore e SeedWALStore.
func (e *Engine) PersistenceHealthCheck() error {
	if err := e.store.HealthCheck(); err != nil {
		return err
	}
	return e.rng.WALHealthCheck()
}

// RecoveryStatus retorna o panorama instantâneo de rodadas pendentes/em reconciliação.
func (e *Engine) RecoveryStatus() RecoverySnapshot {
	all := e.store.AllRounds()
	snap := RecoverySnapshot{
		TotalRounds:     len(all),
		PendingRoundIDs: make([]string, 0),
	}
	for _, r := range all {
		switch r.State {
		case StateCreated:
			snap.PendingCount++
			snap.CreatedCount++
			snap.PendingRoundIDs = append(snap.PendingRoundIDs, r.RoundID)
		case StateReserved:
			snap.PendingCount++
			snap.ReservedCount++
			snap.PendingRoundIDs = append(snap.PendingRoundIDs, r.RoundID)
		case StateOutcomeGenerated:
			snap.PendingCount++
			snap.OutcomeGeneratedCount++
			snap.PendingRoundIDs = append(snap.PendingRoundIDs, r.RoundID)
		case StateReconciliationRequired:
			snap.PendingCount++
			snap.ReconciliationRequiredCount++
			snap.PendingRoundIDs = append(snap.PendingRoundIDs, r.RoundID)
		case StateInFlight:
			// Voo crash em andamento é estado operacional normal, não pendência de recovery.
			snap.InFlightCount++
		}
	}
	return snap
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
	if modelID == model.CrashModelID {
		return nil, fmt.Errorf("%w: crash usa cash-out diferido (StartCrashRound)", model.ErrInvalidParams)
	}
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
	if opened, err := e.openReservedRound(ctx, rec); err != nil {
		return opened, err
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
	var outcomePayload any
	if raw, ok := appendOutcomeAuditPayload(rec); ok {
		outcomePayload = raw
	} else {
		outcomePayload = auditRoundOutcomePayload{
			ServerSeedHash:       rec.ServerSeedHash,
			ClientSeed:           rec.ClientSeed,
			Nonce:                rec.Nonce,
			Outcome:              rec.Outcome,
			Payout:               rec.Payout,
			OutcomeIntegrityHash: rec.OutcomeIntegrityHash,
		}
	}
	if _, err := e.audit.Append("ROUND_OUTCOME_GENERATED", rec.RoundID, rec.SessionID, outcomePayload); err != nil {
		return rec, err
	}

	// 4. Liquidação no ledger com idempotency key determinística.
	return e.settlePersistedRound(ctx, rec)
}

// openReservedRound persiste CREATED, reserva a aposta no Financial Core e persiste RESERVED (saga comum a todos os modelos).
func (e *Engine) openReservedRound(ctx context.Context, rec *RoundRecord) (*RoundRecord, error) {
	if err := e.store.Save(rec); err != nil {
		return nil, err
	}
	var createdPayload any
	if raw, ok := appendCreatedAuditPayload(rec); ok {
		createdPayload = raw
	} else {
		createdPayload = auditRoundCreatedPayload{
			PlayerID:        rec.PlayerID,
			ModelID:         rec.ModelID,
			ModelVersion:    rec.ModelVersion,
			ModelSpecDigest: rec.ModelSpecDigest,
			Stake:           rec.Stake,
			SeedID:          rec.SeedID,
		}
	}
	if _, err := e.audit.Append("ROUND_CREATED", rec.RoundID, rec.SessionID, createdPayload); err != nil {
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
		_, _ = e.audit.Append("ROUND_CANCELLED", rec.RoundID, rec.SessionID, auditRoundReasonPayload{Reason: err.Error()})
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
	var reservedPayload any
	if raw, ok := appendReservedAuditPayload(rec.ReservationID, rec.Stake); ok {
		reservedPayload = raw
	} else {
		reservedPayload = auditRoundReservedPayload{
			ReservationID: rec.ReservationID,
			Stake:         rec.Stake,
		}
	}
	if _, err := e.audit.Append("ROUND_RESERVED", rec.RoundID, rec.SessionID, reservedPayload); err != nil {
		return rec, err
	}
	return rec, nil
}

func (e *Engine) cancelReservedRound(ctx context.Context, rec *RoundRecord, reason string, cause error) (*RoundRecord, error) {
	if _, err := e.wallet.CancelReserve(ctx, wallet.CancelRequest{
		IdempotencyKey: "cancel:" + rec.RoundID,
		ReservationID:  rec.ReservationID,
		PlayerID:       rec.PlayerID,
		RoundID:        rec.RoundID,
		Reason:         reason,
	}); err != nil {
		if errors.Is(err, wallet.ErrReservationNotFound) || errors.Is(err, wallet.ErrRemoteNotFound) {
			rec.State = StateCancelled
			rec.LastError = reason + " (reservation absent on wallet)"
			rec.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
			_ = e.store.Save(rec)
			_, _ = e.audit.Append("ROUND_CANCELLED", rec.RoundID, rec.SessionID, auditRoundReasonPayload{Reason: rec.LastError})
			return rec, cause
		}
		rec.State = StateReconciliationRequired
		rec.LastError = fmt.Sprintf("%s; cancel failed: %v", reason, err)
		rec.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
		_ = e.store.Save(rec)
		_, _ = e.audit.Append("ROUND_RECONCILIATION_REQUIRED", rec.RoundID, rec.SessionID, auditRoundReconciliationPayload{Error: rec.LastError})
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
	_, _ = e.audit.Append("ROUND_CANCELLED", rec.RoundID, rec.SessionID, auditRoundReasonPayload{Reason: reason})
	return rec, cause
}

func (e *Engine) settlePersistedRound(ctx context.Context, rec *RoundRecord) (*RoundRecord, error) {
	if rec.Outcome == nil || rec.OutcomeIntegrityHash != ComputeOutcomeIntegrityHash(rec) {
		return rec, ErrTamperedRecord
	}
	if _, err := e.registry.GetPinned(rec.ModelID, rec.ModelVersion, rec.ModelSpecDigest); err != nil {
		return rec, fmt.Errorf("%w: %v", ErrTamperedRecord, err)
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
		_, _ = e.audit.Append("ROUND_RECONCILIATION_REQUIRED", rec.RoundID, rec.SessionID, auditRoundReconciliationPayload{
			Error:  err.Error(),
			Nonce:  rec.Nonce,
			Payout: rec.Payout,
		})
		return rec, fmt.Errorf("%w: %v", ErrSettlementFail, err)
	}

	rec.State = StateSettled
	rec.LastError = ""
	rec.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
	if err := e.store.Save(rec); err != nil {
		return rec, err
	}
	var settledPayload any
	if raw, ok := appendSettledAuditPayload(receipt.OperationID, receipt.Replayed, rec.Payout); ok {
		settledPayload = raw
	} else {
		settledPayload = auditRoundSettledPayload{
			OperationID: receipt.OperationID,
			Replayed:    receipt.Replayed,
			Payout:      rec.Payout,
		}
	}
	if _, err := e.audit.Append("ROUND_SETTLED", rec.RoundID, rec.SessionID, settledPayload); err != nil {
		return rec, err
	}
	return rec, nil
}

// RecoverPendingRounds consulta o estado remoto/local antes de recuperar rodadas interrompidas,
// nunca sorteando novamente um resultado já persistido.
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

		switch {
		case current.State == StateCreated:
			e.recoverCreatedRound(ctx, current, &rep)

		case current.State == StateReserved || (current.State == StateReconciliationRequired && current.Outcome == nil):
			e.recoverPreOutcomeRound(ctx, current, &rep)

		case (current.State == StateOutcomeGenerated || current.State == StateReconciliationRequired) && current.Outcome != nil:
			e.recoverPostOutcomeRound(ctx, current, &rep)

		case current.State == StateInFlight:
			e.recoverInFlightRound(ctx, current, &rep)
		}
		unlock()
	}
	return rep, nil
}

func (e *Engine) recoverCreatedRound(ctx context.Context, current *RoundRecord, rep *RecoveryReport) {
	_, cancelErr := e.wallet.CancelReserve(ctx, wallet.CancelRequest{
		IdempotencyKey: "cancel:" + current.RoundID,
		ReservationID:  current.ReservationID,
		PlayerID:       current.PlayerID,
		RoundID:        current.RoundID,
		Reason:         "recovered from CREATED state",
	})
	if cancelErr != nil && !errors.Is(cancelErr, wallet.ErrReservationNotFound) && !errors.Is(cancelErr, wallet.ErrRemoteNotFound) {
		current.State = StateReconciliationRequired
		current.LastError = "created recovery cancel failed: " + cancelErr.Error()
		current.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
		_ = e.store.Save(current)
		rep.ReconciliationPending++
		return
	}
	current.State = StateCancelled
	current.LastError = "recovered before wallet reservation confirmation"
	current.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
	if err := e.store.Save(current); err != nil {
		rep.ReconciliationPending++
		return
	}
	_, _ = e.audit.Append("ROUND_RECOVERED_CANCELLED", current.RoundID, current.SessionID, auditRoundRecoveredCancelPayload{PriorState: StateCreated})
	rep.Cancelled++
	rep.RecoveredRoundIDs = append(rep.RecoveredRoundIDs, current.RoundID)
}

func (e *Engine) recoverPreOutcomeRound(ctx context.Context, current *RoundRecord, rep *RecoveryReport) {
	prior := current.State
	if current.ReservationID != "" {
		info, err := e.wallet.GetReservation(ctx, current.ReservationID)
		if err == nil {
			switch info.Status {
			case wallet.ReservationReleased, wallet.ReservationExpired:
				current.State = StateCancelled
				current.LastError = "remote reservation already " + string(info.Status)
				current.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
				if saveErr := e.store.Save(current); saveErr != nil {
					rep.ReconciliationPending++
					return
				}
				_, _ = e.audit.Append("ROUND_RECOVERED_CANCELLED", current.RoundID, current.SessionID, auditRoundRecoveredCancelPayload{PriorState: prior, RemoteStatus: string(info.Status)})
				rep.Cancelled++
				rep.RecoveredRoundIDs = append(rep.RecoveredRoundIDs, current.RoundID)
				return
			case wallet.ReservationCaptured:
				current.State = StateReconciliationRequired
				current.LastError = "remote reservation captured without persisted outcome"
				current.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
				_ = e.store.Save(current)
				rep.ReconciliationPending++
				return
			}
		} else if errors.Is(err, wallet.ErrReservationNotFound) || errors.Is(err, wallet.ErrRemoteNotFound) {
			current.State = StateCancelled
			current.LastError = "remote reservation not found during pre-outcome recovery"
			current.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
			if saveErr := e.store.Save(current); saveErr != nil {
				rep.ReconciliationPending++
				return
			}
			_, _ = e.audit.Append("ROUND_RECOVERED_CANCELLED", current.RoundID, current.SessionID, auditRoundRecoveredCancelPayload{PriorState: prior})
			rep.Cancelled++
			rep.RecoveredRoundIDs = append(rep.RecoveredRoundIDs, current.RoundID)
			return
		} else {
			current.State = StateReconciliationRequired
			current.LastError = "remote reservation lookup failed: " + err.Error()
			current.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
			_ = e.store.Save(current)
			rep.ReconciliationPending++
			return
		}
	}

	if _, err := e.cancelReservedRound(ctx, current, "recovered before outcome generation", nil); err != nil {
		rep.ReconciliationPending++
		return
	}
	_, _ = e.audit.Append("ROUND_RECOVERED_CANCELLED", current.RoundID, current.SessionID, auditRoundRecoveredCancelPayload{PriorState: prior})
	rep.Cancelled++
	rep.RecoveredRoundIDs = append(rep.RecoveredRoundIDs, current.RoundID)
}

func (e *Engine) recoverPostOutcomeRound(ctx context.Context, current *RoundRecord, rep *RecoveryReport) {
	if current.ReservationID != "" {
		info, err := e.wallet.GetReservation(ctx, current.ReservationID)
		if err == nil && (info.Status == wallet.ReservationExpired || info.Status == wallet.ReservationReleased) {
			current.State = StateReconciliationRequired
			current.LastError = "remote reservation " + string(info.Status) + " after outcome generated"
			current.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
			_ = e.store.Save(current)
			rep.ReconciliationPending++
			return
		}
	}
	settled, err := e.settlePersistedRound(ctx, current)
	if err != nil {
		rep.ReconciliationPending++
		return
	}
	if settled.State == StateSettled {
		_, _ = e.audit.Append("ROUND_RECOVERED_SETTLED", settled.RoundID, settled.SessionID, auditRoundRecoveredSettledPayload{
			Nonce:  settled.Nonce,
			Payout: settled.Payout,
		})
		rep.Settled++
		rep.RecoveredRoundIDs = append(rep.RecoveredRoundIDs, settled.RoundID)
	}
}
