// Package view implementa DTOs explícitos por allowlist inspirados no padrão PlayerView / STRIP_SECRETS,
// isolando estado interno e administrativo da visão pública/do jogador.
package view

import (
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"time"

	"core-zero/internal/auth"
	"core-zero/internal/engine"
	"core-zero/internal/mathsdk"
	"core-zero/internal/model"
)

var (
	// ErrViewAccessDenied indica tentativa de projeção para jogador/sessão sem propriedade da rodada.
	ErrViewAccessDenied = errors.New("view: access denied for player/session")
	// ErrSeedMismatch indica tentativa de anexar uma revealed_server_seed incompatível com server_seed_hash.
	ErrSeedMismatch = errors.New("view: revealed server seed does not match commitment hash")
)

// PlayerRoundView expõe exclusivamente campos seguros permitidos para o jogador dono da sessão.
// Campos internos (seed_id, params_digest, reservation_id, last_error, sementes ativas) são omitidos por construção.
type PlayerRoundView struct {
	RoundID              string         `json:"round_id"`
	SessionID            string         `json:"session_id"`
	PlayerID             string         `json:"player_id"`
	ModelID              string         `json:"model_id"`
	ModelVersion         string         `json:"model_version"`
	ModelSpecDigest      string         `json:"model_spec_digest"`
	State                string         `json:"state"`
	Stake                int64          `json:"stake"`
	Payout               int64          `json:"payout"`
	BetParams            map[string]any `json:"bet_params"`
	ServerSeedHash       string         `json:"server_seed_hash,omitempty"`
	ClientSeed           string         `json:"client_seed,omitempty"`
	Nonce                uint64         `json:"nonce,omitempty"`
	Outcome              *model.Outcome `json:"outcome,omitempty"`
	OutcomeIntegrityHash string         `json:"outcome_integrity_hash,omitempty"`
	CreatedAtUTC         string         `json:"created_at_utc"`
	UpdatedAtUTC         string         `json:"updated_at_utc"`
}

// AdminRoundView expõe estado operacional completo para auditoria/administração, nunca contendo sementes ativas ou tokens.
type AdminRoundView struct {
	PlayerRoundView
	ReservationID string `json:"reservation_id,omitempty"`
	SeedID        string `json:"seed_id"`
	ParamsDigest  string `json:"params_digest"`
	LastError     string `json:"last_error,omitempty"`
}

// PublicModelView projeta metadados matemáticos e de apresentação seguros ao frontend/simulador.
type PublicModelView struct {
	ModelID              string                       `json:"model_id"`
	Version              string                       `json:"version"`
	Name                 string                       `json:"name"`
	Description          string                       `json:"description"`
	SpecDigest           string                       `json:"spec_digest"`
	DefaultMode          string                       `json:"default_mode"`
	DeclaredDistribution mathsdk.DeclaredDistribution `json:"declared_distribution"`
	PossibleOutcomes     []mathsdk.OutcomeDescriptor  `json:"possible_outcomes"`
	Modes                []mathsdk.ModeMetrics        `json:"modes"`
	ReelStrips           [][]string                   `json:"reel_strips,omitempty"`
	ParamSchema          mathsdk.ParamSchema          `json:"param_schema"`
	RenderHints          mathsdk.RenderHints          `json:"render_hints"`
	ExperimentalOnly     bool                         `json:"experimental_only"`
}

// VerificationMetadataView concentra apenas os dados necessários para verificação independente pós-rotação.
type VerificationMetadataView struct {
	RoundID              string         `json:"round_id"`
	ModelID              string         `json:"model_id"`
	ModelVersion         string         `json:"model_version"`
	ModelSpecDigest      string         `json:"model_spec_digest"`
	ServerSeedHash       string         `json:"server_seed_hash"`
	RevealedServerSeed   string         `json:"revealed_server_seed,omitempty"`
	ClientSeed           string         `json:"client_seed"`
	Nonce                uint64         `json:"nonce"`
	Stake                int64          `json:"stake"`
	BetParams            map[string]any `json:"bet_params"`
	Outcome              *model.Outcome `json:"outcome,omitempty"`
	Payout               int64          `json:"payout"`
	OutcomeIntegrityHash string         `json:"outcome_integrity_hash,omitempty"`
	VerifiableNow        bool           `json:"verifiable_now"`
}

// SessionPublicView projeta metadados de sessão sem expor token ou token_hash.
type SessionPublicView struct {
	SessionID    string    `json:"session_id"`
	PlayerID     string    `json:"player_id"`
	ActiveSeedID string    `json:"active_seed_id"`
	SeedIDs      []string  `json:"seed_ids"`
	CreatedAt    time.Time `json:"created_at"`
	ExpiresAt    time.Time `json:"expires_at"`
}

// FromRoundForPlayer projeta PlayerRoundView validando estritamente propriedade de jogador e sessão.
func FromRoundForPlayer(rec *engine.RoundRecord, playerID, sessionID string) (PlayerRoundView, error) {
	if rec == nil {
		return PlayerRoundView{}, errors.New("view: nil round record")
	}
	if rec.PlayerID != playerID || rec.SessionID != sessionID {
		return PlayerRoundView{}, ErrViewAccessDenied
	}
	cp := rec.Clone()
	return PlayerRoundView{
		RoundID:              cp.RoundID,
		SessionID:            cp.SessionID,
		PlayerID:             cp.PlayerID,
		ModelID:              cp.ModelID,
		ModelVersion:         cp.ModelVersion,
		ModelSpecDigest:      cp.ModelSpecDigest,
		State:                string(cp.State),
		Stake:                cp.Stake,
		Payout:               cp.Payout,
		BetParams:            cp.BetParams,
		ServerSeedHash:       cp.ServerSeedHash,
		ClientSeed:           cp.ClientSeed,
		Nonce:                cp.Nonce,
		Outcome:              cp.Outcome,
		OutcomeIntegrityHash: cp.OutcomeIntegrityHash,
		CreatedAtUTC:         cp.CreatedAtUTC,
		UpdatedAtUTC:         cp.UpdatedAtUTC,
	}, nil
}

// FromRoundForAdmin projeta AdminRoundView mantendo segregação do campo privado de semente/token.
func FromRoundForAdmin(rec *engine.RoundRecord) (AdminRoundView, error) {
	if rec == nil {
		return AdminRoundView{}, errors.New("view: nil round record")
	}
	pv, err := FromRoundForPlayer(rec, rec.PlayerID, rec.SessionID)
	if err != nil {
		return AdminRoundView{}, err
	}
	return AdminRoundView{
		PlayerRoundView: pv,
		ReservationID:   rec.ReservationID,
		SeedID:          rec.SeedID,
		ParamsDigest:    rec.ParamsDigest,
		LastError:       rec.LastError,
	}, nil
}

// FromModelSpec projeta PublicModelView por allowlist explícita a partir de mathsdk.ModelSpec.
func FromModelSpec(spec mathsdk.ModelSpec) PublicModelView {
	return PublicModelView{
		ModelID:              spec.ModelID,
		Version:              spec.Version,
		Name:                 spec.Name,
		Description:          spec.Description,
		SpecDigest:           spec.SpecDigest,
		DefaultMode:          spec.DefaultMode,
		DeclaredDistribution: spec.DeclaredDistribution,
		PossibleOutcomes:     spec.PossibleOutcomes,
		Modes:                spec.Modes,
		ReelStrips:           spec.ReelStrips,
		ParamSchema:          spec.ParamSchema,
		RenderHints:          spec.RenderHints,
		ExperimentalOnly:     spec.ExperimentalOnly,
	}
}

// FromRoundForVerification projeta metadados públicos de verificação e anexa revealedServerSeedHex
// somente se o hex tiver 32 bytes e bater com rec.ServerSeedHash via comparação constante.
func FromRoundForVerification(rec *engine.RoundRecord, revealedServerSeedHex string) (VerificationMetadataView, error) {
	if rec == nil {
		return VerificationMetadataView{}, errors.New("view: nil round record")
	}
	cp := rec.Clone()
	verifiable := false
	if revealedServerSeedHex != "" {
		raw, err := hex.DecodeString(revealedServerSeedHex)
		if err != nil || len(raw) != 32 {
			return VerificationMetadataView{}, ErrSeedMismatch
		}
		sum := sha256.Sum256(raw)
		gotHash := hex.EncodeToString(sum[:])
		if len(gotHash) != len(cp.ServerSeedHash) ||
			subtle.ConstantTimeCompare([]byte(gotHash), []byte(cp.ServerSeedHash)) != 1 {
			return VerificationMetadataView{}, ErrSeedMismatch
		}
		verifiable = cp.Outcome != nil && cp.Nonce > 0
	}
	return VerificationMetadataView{
		RoundID:              cp.RoundID,
		ModelID:              cp.ModelID,
		ModelVersion:         cp.ModelVersion,
		ModelSpecDigest:      cp.ModelSpecDigest,
		ServerSeedHash:       cp.ServerSeedHash,
		RevealedServerSeed:   revealedServerSeedHex,
		ClientSeed:           cp.ClientSeed,
		Nonce:                cp.Nonce,
		Stake:                cp.Stake,
		BetParams:            cp.BetParams,
		Outcome:              cp.Outcome,
		Payout:               cp.Payout,
		OutcomeIntegrityHash: cp.OutcomeIntegrityHash,
		VerifiableNow:        verifiable,
	}, nil
}

// FromSession projeta SessionPublicView sem expor credenciais internas.
func FromSession(sess auth.Session) SessionPublicView {
	seeds := append([]string(nil), sess.SeedIDs...)
	return SessionPublicView{
		SessionID:    sess.SessionID,
		PlayerID:     sess.PlayerID,
		ActiveSeedID: sess.ActiveSeedID,
		SeedIDs:      seeds,
		CreatedAt:    sess.CreatedAt,
		ExpiresAt:    sess.ExpiresAt,
	}
}
