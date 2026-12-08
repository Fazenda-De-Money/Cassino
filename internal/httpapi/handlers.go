package httpapi

import (
	"encoding/hex"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"

	"core-zero/internal/auth"
	"core-zero/internal/engine"
	"core-zero/internal/ledger"
	"core-zero/internal/model"
	"core-zero/internal/rng"
	"core-zero/internal/verifier"
	"core-zero/internal/view"
	"core-zero/internal/wallet"
)

func (s *Server) handleCreateSession(w http.ResponseWriter, r *http.Request) {
	var body struct {
		PlayerID   string  `json:"player_id"`
		ClientSeed *string `json:"client_seed"`
	}
	if err := decodeStrictJSON(w, r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", err.Error())
		return
	}
	if body.PlayerID == "" || strings.TrimSpace(body.PlayerID) != body.PlayerID || strings.HasPrefix(body.PlayerID, "system:") {
		writeError(w, http.StatusBadRequest, "invalid_player", auth.ErrSessionOwnerInvalid.Error())
		return
	}
	if status, code, msg := s.verifyPlayerJWTIfPresent(r, body.PlayerID, auth.ScopeSessionWrite); status != 0 {
		writeError(w, status, code, msg)
		return
	}
	if s.cfg.Sessions.Count() >= auth.DefaultMaxSessions {
		writeError(w, http.StatusTooManyRequests, "too_many_sessions", auth.ErrTooManySessions.Error())
		return
	}

	idBytes, err := rng.CryptoBytes(16)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "rng_error", "entropy allocation failed")
		return
	}
	sessionID := "sess_" + hex.EncodeToString(idBytes)

	commit, err := s.cfg.RNG.CreateSeedPair(sessionID, body.ClientSeed)
	if err != nil {
		status := http.StatusInternalServerError
		if errors.Is(err, rng.ErrClientSeedTooLong) {
			status = http.StatusBadRequest
		}
		writeError(w, status, "seed_error", err.Error())
		return
	}

	issued, err := s.cfg.Sessions.CreateSessionWithID(sessionID, body.PlayerID, commit.SeedID)
	if err != nil {
		status := http.StatusInternalServerError
		code := "session_error"
		if errors.Is(err, auth.ErrTooManySessions) {
			status = http.StatusTooManyRequests
			code = "too_many_sessions"
		} else if errors.Is(err, auth.ErrSessionOwnerInvalid) {
			status = http.StatusBadRequest
			code = "invalid_player"
		}
		writeError(w, status, code, err.Error())
		return
	}

	_, _ = s.cfg.Audit.Append("SESSION_CREATED", "", issued.Session.SessionID, map[string]any{
		"player_id":        issued.Session.PlayerID,
		"active_seed_id":   issued.Session.ActiveSeedID,
		"server_seed_hash": commit.ServerSeedHash,
	})
	s.cfg.Metrics.SetActiveSessions(s.cfg.Sessions.Count())

	writeJSON(w, http.StatusCreated, map[string]any{
		"session":         issued.Session,
		"session_token":   issued.SessionToken,
		"seed_commitment": commit,
	})
}

func (s *Server) handleRevokeSession(w http.ResponseWriter, r *http.Request) {
	sessionID := strings.TrimSpace(r.PathValue("session_id"))
	if sessionID == "" {
		writeError(w, http.StatusBadRequest, "invalid_session", "session_id is required")
		return
	}
	var err error
	actor := "player"
	if s.isAdminRequest(r) {
		actor = "admin"
		err = s.cfg.Sessions.RevokeByAdmin(sessionID)
	} else {
		token := strings.TrimSpace(r.Header.Get("X-Session-Token"))
		var sess auth.Session
		sess, err = s.cfg.Sessions.Authenticate(sessionID, token)
		if err == nil {
			if status, code, msg := s.verifyPlayerJWTIfPresent(r, sess.PlayerID, auth.ScopeSessionWrite); status != 0 {
				writeError(w, status, code, msg)
				return
			}
			err = s.cfg.Sessions.RevokeSession(sessionID, token)
		}
	}
	if err != nil {
		status := http.StatusUnauthorized
		code := "unauthorized"
		if errors.Is(err, auth.ErrSessionNotFound) {
			status = http.StatusNotFound
			code = "session_not_found"
		} else if errors.Is(err, auth.ErrSessionRevoked) {
			status = http.StatusConflict
			code = "session_already_revoked"
		}
		writeError(w, status, code, err.Error())
		return
	}
	s.cfg.Metrics.SetActiveSessions(s.cfg.Sessions.Count())
	_, _ = s.cfg.Audit.Append("SESSION_REVOKED", "", sessionID, map[string]any{
		"revoked_by": actor,
	})
	writeJSON(w, http.StatusOK, map[string]any{
		"session_id": sessionID,
		"revoked":    true,
		"revoked_by": actor,
	})
}

func (s *Server) handleRotateSeed(w http.ResponseWriter, r *http.Request) {
	sessionID := strings.TrimSpace(r.PathValue("session_id"))
	token := strings.TrimSpace(r.Header.Get("X-Session-Token"))
	sess, err := s.cfg.Sessions.Authenticate(sessionID, token)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "unauthorized", err.Error())
		return
	}
	if status, code, msg := s.verifyPlayerJWTIfPresent(r, sess.PlayerID, auth.ScopeSessionWrite); status != 0 {
		writeError(w, status, code, msg)
		return
	}

	var body struct {
		NextClientSeed *string `json:"next_client_seed"`
	}
	if err := decodeStrictJSON(w, r, &body); err != nil && !errors.Is(err, io.EOF) {
		writeError(w, http.StatusBadRequest, "invalid_json", err.Error())
		return
	}

	// Rotação revela o server seed: bloqueada enquanto a sessão tiver voo crash no ar.
	var revealedHex string
	var nextCommit rng.SeedCommitment
	err = s.cfg.Engine.WithoutCrashFlight(sess.SessionID, func() error {
		var rotateErr error
		revealedHex, nextCommit, rotateErr = s.cfg.RNG.RotateSeed(sess.SessionID, sess.ActiveSeedID, body.NextClientSeed)
		return rotateErr
	})
	if errors.Is(err, engine.ErrCrashRoundInFlight) {
		writeError(w, http.StatusConflict, "round_in_flight", err.Error())
		return
	}
	if err != nil {
		status := http.StatusConflict
		if errors.Is(err, rng.ErrClientSeedTooLong) {
			status = http.StatusBadRequest
		} else if errors.Is(err, rng.ErrSeedSessionMismatch) {
			status = http.StatusForbidden
		}
		writeError(w, status, "rotate_seed_failed", err.Error())
		return
	}

	updated, err := s.cfg.Sessions.BindRotatedSeed(sess.SessionID, token, sess.ActiveSeedID, nextCommit.SeedID)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "session_bind_failed", err.Error())
		return
	}

	_, _ = s.cfg.Audit.Append("SEED_ROTATED_REVEALED", "", sess.SessionID, map[string]any{
		"retired_seed_id": sess.ActiveSeedID,
		"new_seed_id":     nextCommit.SeedID,
		"server_seed":     revealedHex,
	})

	writeJSON(w, http.StatusOK, map[string]any{
		"revealed_server_seed": revealedHex,
		"retired_seed_id":      sess.ActiveSeedID,
		"session":              updated,
		"new_commitment":       nextCommit,
	})
}

func (s *Server) handlePlayRound(w http.ResponseWriter, r *http.Request) {
	var body struct {
		RoundID      string         `json:"round_id"`
		SessionID    string         `json:"session_id"`
		PlayerID     string         `json:"player_id"`
		ModelID      string         `json:"model_id"`
		ModelVersion string         `json:"model_version"`
		Stake        int64          `json:"stake"`
		BetParams    map[string]any `json:"bet_params"`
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

	playStart := time.Now()
	rec, err := s.cfg.Engine.PlayRound(r.Context(), engine.PlayRequest{
		RoundID:      body.RoundID,
		SessionID:    sess.SessionID,
		PlayerID:     sess.PlayerID,
		ModelID:      body.ModelID,
		ModelVersion: body.ModelVersion,
		SeedID:       sess.ActiveSeedID,
		Stake:        body.Stake,
		BetParams:    body.BetParams,
	})
	s.cfg.Metrics.ObserveRound(time.Since(playStart), err == nil)
	if err != nil {
		status, code := mapEngineError(err)
		writeError(w, status, code, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, rec)
}

func (s *Server) handleGetRound(w http.ResponseWriter, r *http.Request) {
	rec, ok := s.authorizeAndLoadRound(w, r)
	if !ok {
		return
	}
	writeJSON(w, http.StatusOK, rec)
}

func (s *Server) handleGetRoundResult(w http.ResponseWriter, r *http.Request) {
	rec, ok := s.authorizeAndLoadRound(w, r)
	if !ok {
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"round_id":               rec.RoundID,
		"session_id":             rec.SessionID,
		"state":                  rec.State,
		"model_id":               rec.ModelID,
		"model_version":          rec.ModelVersion,
		"model_spec_digest":      rec.ModelSpecDigest,
		"stake":                  rec.Stake,
		"payout":                 rec.Payout,
		"server_seed_hash":       rec.ServerSeedHash,
		"client_seed":            rec.ClientSeed,
		"nonce":                  rec.Nonce,
		"outcome":                rec.Outcome,
		"outcome_integrity_hash": rec.OutcomeIntegrityHash,
	})
}

func (s *Server) handleGetRoundPlayerView(w http.ResponseWriter, r *http.Request) {
	rec, ok := s.authorizeAndLoadRound(w, r)
	if !ok {
		return
	}
	pv, err := view.FromRoundForPlayer(rec, rec.PlayerID, rec.SessionID)
	if err != nil {
		writeError(w, http.StatusForbidden, "forbidden", err.Error())
		return
	}
	writeJSON(w, http.StatusOK, pv)
}

func (s *Server) authorizeAndLoadRound(w http.ResponseWriter, r *http.Request) (*engine.RoundRecord, bool) {
	isAdmin := s.isAdminRequest(r)
	isInternalService := false
	var sess auth.Session
	if !isAdmin {
		token := strings.TrimSpace(r.Header.Get("X-Session-Token"))
		if token == "" && extractBearerToken(r) != "" {
			okSvc, status, code, msg := s.authenticateInternalServiceRead(r, auth.ScopeRoundRead)
			if status != 0 {
				writeError(w, status, code, msg)
				return nil, false
			}
			isInternalService = okSvc
		}
		if !isInternalService {
			sessionID := strings.TrimSpace(r.Header.Get("X-Session-ID"))
			if sessionID == "" {
				sessionID = strings.TrimSpace(r.URL.Query().Get("session_id"))
			}
			var err error
			sess, err = s.cfg.Sessions.Authenticate(sessionID, token)
			if err != nil {
				writeError(w, http.StatusUnauthorized, "unauthorized", "valid X-Admin-Key or X-Session-Token + X-Session-ID required")
				return nil, false
			}
			if status, code, msg := s.verifyPlayerJWTIfPresent(r, sess.PlayerID, auth.ScopeRoundRead); status != 0 {
				writeError(w, status, code, msg)
				return nil, false
			}
		}
	}

	roundID := strings.TrimSpace(r.PathValue("round_id"))
	rec, found := s.cfg.Engine.GetRound(roundID)
	if !found {
		writeError(w, http.StatusNotFound, "round_not_found", "round not found")
		return nil, false
	}
	if !isAdmin && !isInternalService && (rec.SessionID != sess.SessionID || rec.PlayerID != sess.PlayerID) {
		writeError(w, http.StatusForbidden, "forbidden", "round belongs to another session or player")
		return nil, false
	}
	return rec, true
}

func (s *Server) handleVerify(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ServerSeedHex          string         `json:"server_seed_hex"`
		ExpectedServerSeedHash string         `json:"expected_server_seed_hash"`
		ClientSeed             string         `json:"client_seed"`
		Nonce                  uint64         `json:"nonce"`
		ModelID                string         `json:"model_id"`
		ModelVersion           string         `json:"model_version"`
		ExpectedSpecDigest     string         `json:"expected_spec_digest"`
		Stake                  int64          `json:"stake"`
		BetParams              map[string]any `json:"bet_params"`
		ExpectedOutcome        model.Outcome  `json:"expected_outcome"`
		ExpectedPayout         int64          `json:"expected_payout"`
	}
	if err := decodeStrictJSON(w, r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", err.Error())
		return
	}
	rep := verifier.Verify(s.cfg.Registry, verifier.VerifyInput{
		ServerSeedHex:          body.ServerSeedHex,
		ExpectedServerSeedHash: body.ExpectedServerSeedHash,
		ClientSeed:             body.ClientSeed,
		Nonce:                  body.Nonce,
		ModelID:                body.ModelID,
		ModelVersion:           body.ModelVersion,
		ExpectedSpecDigest:     body.ExpectedSpecDigest,
		Stake:                  body.Stake,
		BetParams:              body.BetParams,
		ExpectedOutcome:        body.ExpectedOutcome,
		ExpectedPayout:         body.ExpectedPayout,
	})
	writeJSON(w, http.StatusOK, rep)
}

func (s *Server) handleRecoveryStatus(w http.ResponseWriter, _ *http.Request) {
	snap := s.cfg.Engine.RecoveryStatus()
	s.cfg.Metrics.SetRecoveryPending(snap.PendingCount)
	writeJSON(w, http.StatusOK, snap)
}

func (s *Server) handleRecoveryRun(w http.ResponseWriter, r *http.Request) {
	rep, err := s.cfg.Engine.RecoverPendingRounds(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "recovery_failed", err.Error())
		return
	}
	s.cfg.Metrics.ObserveRecovery(rep.Settled, rep.Cancelled, rep.ReconciliationPending)
	writeJSON(w, http.StatusOK, rep)
}

func mapEngineError(err error) (int, string) {
	switch {
	case errors.Is(err, engine.ErrMissingField),
		errors.Is(err, engine.ErrInvalidIdentifier),
		errors.Is(err, model.ErrModelNotFound),
		errors.Is(err, model.ErrInvalidStake),
		errors.Is(err, model.ErrInvalidParams),
		errors.Is(err, wallet.ErrInvalidWalletRequest):
		return http.StatusBadRequest, "invalid_request"
	case errors.Is(err, wallet.ErrRemoteForbidden),
		errors.Is(err, rng.ErrSeedSessionMismatch):
		return http.StatusForbidden, "forbidden"
	case errors.Is(err, engine.ErrDuplicateRoundConflict),
		errors.Is(err, engine.ErrRoundInProgress),
		errors.Is(err, rng.ErrSeedRetired),
		errors.Is(err, rng.ErrSeedNotFound),
		errors.Is(err, ledger.ErrIdempotencyConflict),
		errors.Is(err, ledger.ErrReservationAlreadyExists),
		errors.Is(err, wallet.ErrRemoteConflict):
		return http.StatusConflict, "conflict"
	case errors.Is(err, ledger.ErrInsufficientFunds),
		errors.Is(err, wallet.ErrRemoteInsufficientFunds):
		return http.StatusUnprocessableEntity, "insufficient_funds"
	case errors.Is(err, engine.ErrSettlementFail),
		errors.Is(err, wallet.ErrRemoteUnavailable),
		errors.Is(err, wallet.ErrRemoteUnauthorized),
		errors.Is(err, wallet.ErrRemoteInvalidResponse):
		return http.StatusServiceUnavailable, "financial_core_unavailable"
	default:
		return http.StatusInternalServerError, "engine_error"
	}
}
