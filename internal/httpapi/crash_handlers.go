package httpapi

import (
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"core-zero/internal/auth"
	"core-zero/internal/engine"
	"core-zero/internal/view"
	"core-zero/internal/wallet"
)

// Endpoints do voo crash ("Aviador Esmeralda"): decolagem, cash-out e long-poll do estado do voo.

func (s *Server) handleCrashBet(w http.ResponseWriter, r *http.Request) {
	var body struct {
		RoundID         string `json:"round_id"`
		SessionID       string `json:"session_id"`
		PlayerID        string `json:"player_id"`
		Stake           int64  `json:"stake"`
		AutoCashoutX100 int64  `json:"auto_cashout_x100"`
	}
	if err := decodeStrictJSON(w, r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", err.Error())
		return
	}
	token := strings.TrimSpace(r.Header.Get("X-Session-Token"))
	sess, err := s.cfg.Sessions.Authenticate(strings.TrimSpace(body.SessionID), token)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "unauthorized", err.Error())
		return
	}
	if body.PlayerID != "" && body.PlayerID != sess.PlayerID {
		writeError(w, http.StatusForbidden, "forbidden", "player_id does not match authenticated session owner")
		return
	}
	if status, code, msg := s.verifyPlayerJWTIfPresent(r, sess.PlayerID, auth.ScopeRoundPlay); status != 0 {
		writeError(w, status, code, msg)
		return
	}
	start := time.Now()
	rec, err := s.cfg.Engine.StartCrashRound(r.Context(), engine.CrashBetRequest{
		RoundID:         body.RoundID,
		SessionID:       sess.SessionID,
		PlayerID:        sess.PlayerID,
		SeedID:          sess.ActiveSeedID,
		Stake:           body.Stake,
		AutoCashoutX100: body.AutoCashoutX100,
	})
	s.cfg.Metrics.ObserveRound(time.Since(start), err == nil)
	s.writeCrashResult(w, rec, err, sess)
}

func (s *Server) handleCrashCashout(w http.ResponseWriter, r *http.Request) {
	sess, ok := s.authenticateCrashSession(w, r, auth.ScopeRoundPlay)
	if !ok {
		return
	}
	rec, err := s.cfg.Engine.CashOutCrashRound(r.Context(), strings.TrimSpace(r.PathValue("round_id")), sess.SessionID, sess.PlayerID)
	s.writeCrashResult(w, rec, err, sess)
}

func (s *Server) handleCrashGet(w http.ResponseWriter, r *http.Request) {
	sess, ok := s.authenticateCrashSession(w, r, auth.ScopeRoundRead)
	if !ok {
		return
	}
	var wait time.Duration
	if raw := strings.TrimSpace(r.URL.Query().Get("wait_ms")); raw != "" {
		ms, err := strconv.Atoi(raw)
		if err != nil || ms < 0 || ms > int(engine.CrashMaxAwait/time.Millisecond) {
			writeError(w, http.StatusBadRequest, "invalid_request", "wait_ms must be an integer in [0, 8000]")
			return
		}
		wait = time.Duration(ms) * time.Millisecond
	}
	rec, err := s.cfg.Engine.AwaitCrashRound(r.Context(), strings.TrimSpace(r.PathValue("round_id")), sess.SessionID, sess.PlayerID, wait)
	s.writeCrashResult(w, rec, err, sess)
}

func (s *Server) authenticateCrashSession(w http.ResponseWriter, r *http.Request, scope string) (auth.Session, bool) {
	sessionID := strings.TrimSpace(r.Header.Get("X-Session-ID"))
	token := strings.TrimSpace(r.Header.Get("X-Session-Token"))
	sess, err := s.cfg.Sessions.Authenticate(sessionID, token)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "unauthorized", "valid X-Session-Token + X-Session-ID required")
		return auth.Session{}, false
	}
	if status, code, msg := s.verifyPlayerJWTIfPresent(r, sess.PlayerID, scope); status != 0 {
		writeError(w, status, code, msg)
		return auth.Session{}, false
	}
	return sess, true
}

// writeCrashResult responde com a projeção do voo; falha de liquidação após o outcome selado ainda devolve
// o resultado (estado RECONCILIATION_REQUIRED) para a tela não perder o desfecho do voo.
func (s *Server) writeCrashResult(w http.ResponseWriter, rec *engine.RoundRecord, err error, sess auth.Session) {
	if err != nil && !(errors.Is(err, engine.ErrSettlementFail) && rec != nil && rec.Outcome != nil) {
		status, code := mapCrashError(err)
		writeError(w, status, code, err.Error())
		return
	}
	v, verr := view.FromCrashRound(rec, sess.PlayerID, sess.SessionID, time.Now())
	if verr != nil {
		writeError(w, http.StatusForbidden, "forbidden", verr.Error())
		return
	}
	writeJSON(w, http.StatusOK, v)
}

func mapCrashError(err error) (int, string) {
	switch {
	case errors.Is(err, engine.ErrRoundNotFound):
		return http.StatusNotFound, "round_not_found"
	case errors.Is(err, engine.ErrRoundForbidden):
		return http.StatusForbidden, "forbidden"
	case errors.Is(err, engine.ErrNotCrashRound):
		return http.StatusBadRequest, "not_crash_round"
	case errors.Is(err, engine.ErrCrashRoundInFlight):
		return http.StatusConflict, "round_in_flight"
	case errors.Is(err, engine.ErrCrashCashoutTooEarly):
		return http.StatusConflict, "cashout_too_early"
	case errors.Is(err, engine.ErrCrashFlightUnavailable):
		return http.StatusServiceUnavailable, "flight_unavailable"
	case errors.Is(err, wallet.ErrRemoteNotFound):
		// Na decolagem, o único recurso consultado no Financial Core antes da reserva é a carteira do jogador.
		return http.StatusNotFound, "wallet_not_found"
	default:
		return mapEngineError(err)
	}
}
