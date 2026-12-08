package view

import (
	"errors"
	"time"

	"core-zero/internal/engine"
	"core-zero/internal/model"
)

// CrashRoundView projeta por allowlist o estado de um voo crash para o jogador dono da sessão.
// Enquanto o voo está no ar o ponto de queda não aparece (nem o outcome); ele só é exposto após a resolução.
type CrashRoundView struct {
	RoundID              string         `json:"round_id"`
	SessionID            string         `json:"session_id"`
	ModelID              string         `json:"model_id"`
	ModelVersion         string         `json:"model_version"`
	ModelSpecDigest      string         `json:"model_spec_digest"`
	State                string         `json:"state"`
	Stake                int64          `json:"stake"`
	Payout               int64          `json:"payout"`
	Curve                string         `json:"curve"`
	GrowthPerMs          float64        `json:"growth_per_ms"`
	MinCashoutX100       int64          `json:"min_cashout_x100"`
	StartedAtUnixMs      int64          `json:"started_at_unix_ms"`
	ServerNowUnixMs      int64          `json:"server_now_unix_ms"`
	ElapsedMs            int64          `json:"elapsed_ms"`
	CurrentX100          int64          `json:"current_x100"`
	AutoCashoutX100      int64          `json:"auto_cashout_x100,omitempty"`
	Resolution           string         `json:"resolution,omitempty"`
	CashoutX100          int64          `json:"cashout_x100,omitempty"`
	ResolvedAtMs         int64          `json:"resolved_at_ms,omitempty"`
	CrashX100            int64          `json:"crash_x100,omitempty"`
	CrashAtMs            int64          `json:"crash_at_ms,omitempty"`
	ServerSeedHash       string         `json:"server_seed_hash"`
	ClientSeed           string         `json:"client_seed"`
	Nonce                uint64         `json:"nonce"`
	Outcome              *model.Outcome `json:"outcome,omitempty"`
	OutcomeIntegrityHash string         `json:"outcome_integrity_hash,omitempty"`
	VerifyBetParams      map[string]any `json:"verify_bet_params,omitempty"`
}

// ErrNotCrashView indica tentativa de projetar rodada que não é um voo crash.
var ErrNotCrashView = errors.New("view: round is not a crash flight")

// FromCrashRound projeta CrashRoundView validando propriedade de jogador e sessão.
func FromCrashRound(rec *engine.RoundRecord, playerID, sessionID string, now time.Time) (CrashRoundView, error) {
	if rec == nil {
		return CrashRoundView{}, errors.New("view: nil round record")
	}
	if rec.PlayerID != playerID || rec.SessionID != sessionID {
		return CrashRoundView{}, ErrViewAccessDenied
	}
	if rec.ModelID != model.CrashModelID {
		return CrashRoundView{}, ErrNotCrashView
	}
	cp := rec.Clone()
	v := CrashRoundView{
		RoundID:         cp.RoundID,
		SessionID:       cp.SessionID,
		ModelID:         cp.ModelID,
		ModelVersion:    cp.ModelVersion,
		ModelSpecDigest: cp.ModelSpecDigest,
		State:           string(cp.State),
		Stake:           cp.Stake,
		Payout:          cp.Payout,
		Curve:           engine.CrashCurveID,
		GrowthPerMs:     engine.CrashGrowthPerMs,
		MinCashoutX100:  model.CrashMinCashoutX100,
		ServerNowUnixMs: now.UnixMilli(),
		CurrentX100:     100,
		ServerSeedHash:  cp.ServerSeedHash,
		ClientSeed:      cp.ClientSeed,
		Nonce:           cp.Nonce,
	}
	if cp.Flight == nil {
		return v, nil
	}
	v.Curve = cp.Flight.Curve
	v.StartedAtUnixMs = cp.Flight.StartedAtUnixMs
	v.AutoCashoutX100 = cp.Flight.AutoCashoutX100
	v.ElapsedMs = max(now.UnixMilli()-cp.Flight.StartedAtUnixMs, 0)

	if cp.Outcome == nil {
		if cp.State == engine.StateInFlight {
			v.CurrentX100 = engine.CrashMultiplierX100At(v.ElapsedMs)
		}
		return v, nil
	}

	_, crashX100, cashoutX100, err := model.ParseCrashValue(cp.Outcome.Value)
	if err != nil {
		return CrashRoundView{}, err
	}
	v.Resolution = cp.Flight.Resolution
	v.CashoutX100 = cp.Flight.CashoutX100
	v.ResolvedAtMs = cp.Flight.ResolvedAtUnixMs - cp.Flight.StartedAtUnixMs
	v.CrashX100 = crashX100
	v.CrashAtMs = engine.CrashEndsAtMs(crashX100)
	v.CurrentX100 = crashX100
	if cp.Flight.CashoutX100 > 0 {
		v.CurrentX100 = cp.Flight.CashoutX100
	}
	v.Outcome = cp.Outcome
	v.OutcomeIntegrityHash = cp.OutcomeIntegrityHash
	v.VerifyBetParams = map[string]any{}
	if cashoutX100 > 0 {
		v.VerifyBetParams["cashout_x100"] = cashoutX100
	}
	return v, nil
}
