package engine

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"core-zero/internal/model"
	"core-zero/internal/rng"
)

// WithoutCrashFlight executa fn só se a sessão não tiver voo ativo, bloqueando decolagens da sessão enquanto fn
// roda. Rotacionar a semente durante um voo revelaria o server seed e, com ele, o ponto de queda.
func (e *Engine) WithoutCrashFlight(sessionID string, fn func() error) error {
	e.crash.mu.Lock()
	defer e.crash.mu.Unlock()
	if _, busy := e.crash.bySession[sessionID]; busy {
		return ErrCrashRoundInFlight
	}
	return fn()
}

// StartCrashRound reserva a aposta, compromete o nonce e decola o voo. A resposta nunca contém o ponto de queda.
func (e *Engine) StartCrashRound(ctx context.Context, req CrashBetRequest) (*RoundRecord, error) {
	if req.RoundID == "" || req.SessionID == "" || req.PlayerID == "" || req.SeedID == "" {
		return nil, ErrMissingField
	}
	for _, id := range []string{req.RoundID, req.SessionID, req.SeedID} {
		if err := validateIdentifier(id); err != nil {
			return nil, err
		}
	}
	if err := validateIdentifier(req.PlayerID); err != nil || strings.HasPrefix(req.PlayerID, "system:") {
		return nil, ErrInvalidIdentifier
	}
	if err := model.ValidateStake(req.Stake); err != nil {
		return nil, err
	}
	if req.AutoCashoutX100 != 0 && (req.AutoCashoutX100 < model.CrashMinCashoutX100 || req.AutoCashoutX100 > model.CrashMaxX100) {
		return nil, fmt.Errorf("%w: auto_cashout_x100 out of [%d,%d]", model.ErrInvalidParams, model.CrashMinCashoutX100, model.CrashMaxX100)
	}
	m, err := e.registry.Get(model.CrashModelID, model.CrashModelVersion)
	if err != nil {
		return nil, err
	}
	modelID, modelVersion, specDigest := m.Identity()
	betParams := map[string]any{}
	if req.AutoCashoutX100 > 0 {
		betParams["auto_cashout_x100"] = req.AutoCashoutX100
	}

	unlock := e.lockRound(req.RoundID)
	defer unlock()

	paramsDigest := ComputeParamsDigest(req.SessionID, req.PlayerID, modelID, modelVersion, req.SeedID, req.Stake, betParams)
	if existing, ok := e.store.Get(req.RoundID); ok {
		if existing.ParamsDigest != paramsDigest {
			return nil, ErrDuplicateRoundConflict
		}
		switch {
		case existing.State == StateSettled || existing.State == StateCancelled || existing.State == StateInFlight:
			return existing, nil
		case existing.Outcome != nil:
			return e.settlePersistedRound(ctx, existing)
		}
		return existing, ErrRoundInProgress
	}

	if err := e.crash.claimSession(req.SessionID, req.RoundID); err != nil {
		return nil, err
	}
	flying := false
	defer func() {
		if !flying {
			e.crash.releaseSession(req.SessionID, req.RoundID)
		}
	}()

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
		BetParams:       betParams,
		ParamsDigest:    paramsDigest,
		State:           StateCreated,
		SeedID:          req.SeedID,
		CreatedAtUTC:    now,
		UpdatedAtUTC:    now,
	}
	if opened, err := e.openReservedRound(ctx, rec); err != nil {
		return opened, err
	}

	alloc, err := e.rng.AllocateRoundStream(rec.SessionID, rec.SeedID)
	if err != nil {
		return e.cancelReservedRound(ctx, rec, "rng allocation failed: "+err.Error(), err)
	}
	crashX100, err := e.crashPointFromStream(m, alloc.Stream)
	if err != nil {
		return e.cancelReservedRound(ctx, rec, "crash point evaluation failed: "+err.Error(), err)
	}

	startedAt := e.clock()
	flight := rec.Clone()
	flight.ServerSeedHash = alloc.ServerSeedHash
	flight.ClientSeed = alloc.ClientSeed
	flight.Nonce = alloc.Nonce
	flight.Flight = &CrashFlight{Curve: CrashCurveID, StartedAtUnixMs: startedAt.UnixMilli(), AutoCashoutX100: req.AutoCashoutX100}
	flight.State = StateInFlight
	flight.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
	if err := e.store.Save(flight); err != nil {
		// O ponto de queda nunca saiu do processo: estornar a reserva não permite re-sorteio.
		return e.cancelReservedRound(ctx, rec, "flight persist failed: "+err.Error(), err)
	}
	e.crash.put(newCrashFlight(flight, startedAt, crashX100))
	flying = true
	_, _ = e.audit.Append("ROUND_FLIGHT_STARTED", flight.RoundID, flight.SessionID, map[string]any{
		"server_seed_hash":   flight.ServerSeedHash,
		"client_seed":        flight.ClientSeed,
		"nonce":              flight.Nonce,
		"curve":              CrashCurveID,
		"started_at_unix_ms": flight.Flight.StartedAtUnixMs,
		"auto_cashout_x100":  flight.Flight.AutoCashoutX100,
	})
	return flight, nil
}

// crashPointFromStream avalia o modelo sem cash-out apenas para conhecer o ponto de queda do nonce.
func (e *Engine) crashPointFromStream(m model.MathModel, stream rng.Stream) (int64, error) {
	validated, err := m.ValidateParams(map[string]any{})
	if err != nil {
		return 0, err
	}
	probe, err := m.Evaluate(stream, validated)
	if err != nil {
		return 0, err
	}
	_, crashX100, _, err := model.ParseCrashValue(probe.Value)
	return crashX100, err
}

// ensureCrashFlight devolve o voo vivo da rodada, reconstruindo-o pelo nonce comprometido após restart.
func (e *Engine) ensureCrashFlight(rec *RoundRecord) (*crashFlight, error) {
	if f := e.crash.get(rec.RoundID); f != nil {
		return f, nil
	}
	if rec.Flight == nil || rec.Nonce == 0 {
		return nil, ErrCrashFlightUnavailable
	}
	m, err := e.registry.GetPinned(rec.ModelID, rec.ModelVersion, rec.ModelSpecDigest)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrCrashFlightUnavailable, err)
	}
	alloc, err := e.rng.ReplayAllocatedStream(rec.SessionID, rec.SeedID, rec.Nonce)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrCrashFlightUnavailable, err)
	}
	if alloc.ServerSeedHash != rec.ServerSeedHash || alloc.ClientSeed != rec.ClientSeed {
		return nil, fmt.Errorf("%w: seed commitment mismatch for round %s", ErrTamperedRecord, rec.RoundID)
	}
	crashX100, err := e.crashPointFromStream(m, alloc.Stream)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrCrashFlightUnavailable, err)
	}
	f := newCrashFlight(rec, time.UnixMilli(rec.Flight.StartedAtUnixMs), crashX100)
	e.crash.put(f)
	return f, nil
}

// adoptInFlightCrashRounds recoloca na memória os voos persistidos (restart) para a varredura resolvê-los.
func (e *Engine) adoptInFlightCrashRounds() {
	for _, rec := range e.store.PendingRounds() {
		if rec.State == StateInFlight {
			_, _ = e.ensureCrashFlight(rec)
		}
	}
}

// finishCrashFlight avalia o outcome com o cash-out decidido, sela OUTCOME_GENERATED e liquida. Exige lockRound.
func (e *Engine) finishCrashFlight(ctx context.Context, rec *RoundRecord, f *crashFlight, d crashDecision) (*RoundRecord, error) {
	m, err := e.registry.GetPinned(rec.ModelID, rec.ModelVersion, rec.ModelSpecDigest)
	if err != nil {
		return rec, fmt.Errorf("%w: %v", ErrTamperedRecord, err)
	}
	params := map[string]any{}
	if d.cashoutX100 > 0 {
		params["cashout_x100"] = d.cashoutX100
	}
	validated, err := m.ValidateParams(params)
	if err != nil {
		return rec, err
	}
	alloc, err := e.rng.ReplayAllocatedStream(rec.SessionID, rec.SeedID, rec.Nonce)
	if err != nil {
		return rec, fmt.Errorf("%w: %v", ErrCrashFlightUnavailable, err)
	}
	outcome, err := m.Evaluate(alloc.Stream, validated)
	if err != nil {
		return rec, err
	}
	if _, crashX100, _, perr := model.ParseCrashValue(outcome.Value); perr != nil || crashX100 != f.crashX100 {
		return rec, fmt.Errorf("%w: replayed crash point diverges for round %s", ErrTamperedRecord, rec.RoundID)
	}
	payout, err := model.ComputePayout(rec.Stake, outcome.MultiplierNum, outcome.MultiplierDen)
	if err != nil {
		return rec, err
	}

	next := rec.Clone()
	next.Outcome = &outcome
	next.Payout = payout
	next.Flight.Resolution = d.resolution
	next.Flight.CashoutX100 = d.cashoutX100
	next.Flight.ResolvedAtUnixMs = next.Flight.StartedAtUnixMs + d.atMs
	next.OutcomeIntegrityHash = ComputeOutcomeIntegrityHash(next)
	next.State = StateOutcomeGenerated
	next.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
	if err := e.store.Save(next); err != nil {
		return rec, err
	}
	e.crash.finish(f)
	var outcomePayload any = auditRoundOutcomePayload{
		ServerSeedHash:       next.ServerSeedHash,
		ClientSeed:           next.ClientSeed,
		Nonce:                next.Nonce,
		Outcome:              next.Outcome,
		Payout:               next.Payout,
		OutcomeIntegrityHash: next.OutcomeIntegrityHash,
	}
	if raw, ok := appendOutcomeAuditPayload(next); ok {
		outcomePayload = raw
	}
	_, _ = e.audit.Append("ROUND_OUTCOME_GENERATED", next.RoundID, next.SessionID, outcomePayload)
	_, _ = e.audit.Append("ROUND_FLIGHT_RESOLVED", next.RoundID, next.SessionID, map[string]any{
		"resolution":          d.resolution,
		"cashout_x100":        d.cashoutX100,
		"crash_x100":          f.crashX100,
		"resolved_at_unix_ms": next.Flight.ResolvedAtUnixMs,
	})
	return e.settlePersistedRound(ctx, next)
}

func (e *Engine) loadOwnedCrashRound(roundID, sessionID, playerID string) (*RoundRecord, error) {
	rec, ok := e.store.Get(roundID)
	if !ok {
		return nil, ErrRoundNotFound
	}
	if rec.SessionID != sessionID || rec.PlayerID != playerID {
		return nil, ErrRoundForbidden
	}
	if rec.ModelID != model.CrashModelID || rec.Flight == nil {
		return nil, ErrNotCrashRound
	}
	return rec, nil
}

// CashOutCrashRound tenta sair do voo no instante de chegada do pedido. Rodada já resolvida volta como está.
func (e *Engine) CashOutCrashRound(ctx context.Context, roundID, sessionID, playerID string) (*RoundRecord, error) {
	requestedAt := e.clock()
	unlock := e.lockRound(roundID)
	defer unlock()
	rec, err := e.loadOwnedCrashRound(roundID, sessionID, playerID)
	if err != nil {
		return nil, err
	}
	if rec.State != StateInFlight {
		return rec, nil
	}
	f, err := e.ensureCrashFlight(rec)
	if err != nil {
		return rec, err
	}
	d, _, err := f.decide(f.elapsedMs(requestedAt), true)
	if err != nil {
		return rec, err
	}
	return e.finishCrashFlight(ctx, rec, f, d)
}

// resolveCrashLocked encerra o voo se o cash-out automático ou a queda já aconteceram. Exige lockRound.
func (e *Engine) resolveCrashLocked(ctx context.Context, rec *RoundRecord, now time.Time) (*RoundRecord, error) {
	if rec.State != StateInFlight {
		if f := e.crash.get(rec.RoundID); f != nil {
			e.crash.finish(f)
		}
		return rec, nil
	}
	f, err := e.ensureCrashFlight(rec)
	if err != nil {
		return rec, err
	}
	d, resolved, err := f.decide(f.elapsedMs(now), false)
	if err != nil || !resolved {
		return rec, err
	}
	return e.finishCrashFlight(ctx, rec, f, d)
}

// AwaitCrashRound faz long-poll até o voo terminar (ou maxWait), sem segurar o lock da rodada durante a espera.
func (e *Engine) AwaitCrashRound(ctx context.Context, roundID, sessionID, playerID string, maxWait time.Duration) (*RoundRecord, error) {
	if maxWait > CrashMaxAwait {
		maxWait = CrashMaxAwait
	}
	deadline := e.clock().Add(maxWait)
	for {
		unlock := e.lockRound(roundID)
		rec, err := e.loadOwnedCrashRound(roundID, sessionID, playerID)
		if err == nil {
			rec, err = e.resolveCrashLocked(ctx, rec, e.clock())
		}
		unlock()
		if err != nil || rec.State != StateInFlight {
			return rec, err
		}
		f := e.crash.get(roundID)
		now := e.clock()
		if f == nil || !now.Before(deadline) {
			return rec, nil
		}
		wakeAt := f.startedAt.Add(time.Duration(f.endsAtMs) * time.Millisecond)
		if wakeAt.After(deadline) {
			wakeAt = deadline
		}
		timer := time.NewTimer(max(wakeAt.Sub(e.clock()), time.Millisecond))
		select {
		case <-ctx.Done():
			timer.Stop()
			return rec, nil
		case <-f.done:
			timer.Stop()
		case <-timer.C:
		}
	}
}

// ResolveDueCrashFlights liquida voos cujo fim já passou (jogador ausente ou aba fechada).
func (e *Engine) ResolveDueCrashFlights(ctx context.Context) int {
	resolved := 0
	for _, id := range e.crash.due(e.clock()) {
		unlock := e.lockRound(id)
		if rec, ok := e.store.Get(id); ok {
			roundCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
			if out, err := e.resolveCrashLocked(roundCtx, rec, e.clock()); out != nil && out.State != StateInFlight && (err == nil || errors.Is(err, ErrSettlementFail)) {
				resolved++
			}
			cancel()
		}
		unlock()
	}
	return resolved
}

// StartCrashSweeper roda ResolveDueCrashFlights periodicamente até ctx terminar.
func (e *Engine) StartCrashSweeper(ctx context.Context, interval time.Duration) <-chan struct{} {
	done := make(chan struct{})
	go func() {
		defer close(done)
		ticker := time.NewTicker(interval)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				e.ResolveDueCrashFlights(ctx)
			}
		}
	}()
	return done
}

// recoverInFlightRound conclui voos vencidos; voos ainda no ar seguem para a varredura. Voo sem semente
// recuperável vai para reconciliação (estorno seguro: o ponto de queda nunca foi revelado).
func (e *Engine) recoverInFlightRound(ctx context.Context, current *RoundRecord, rep *RecoveryReport) {
	if _, err := e.ensureCrashFlight(current); err != nil {
		next := current.Clone()
		next.State = StateReconciliationRequired
		next.LastError = "crash flight unrecoverable: " + err.Error()
		next.UpdatedAtUTC = time.Now().UTC().Format(time.RFC3339Nano)
		_ = e.store.Save(next)
		_, _ = e.audit.Append("ROUND_RECONCILIATION_REQUIRED", next.RoundID, next.SessionID, auditRoundReconciliationPayload{Error: next.LastError, Nonce: next.Nonce})
		rep.ReconciliationPending++
		return
	}
	settled, err := e.resolveCrashLocked(ctx, current, e.clock())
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
