package engine

import (
	"bufio"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
	"sync"

	"core-zero/internal/model"
	"core-zero/internal/rng"
)

// RoundState representa os estados oficiais do ciclo de vida da rodada.
type RoundState string

const (
	StateCreated                RoundState = "CREATED"
	StateReserved               RoundState = "RESERVED"
	StateOutcomeGenerated       RoundState = "OUTCOME_GENERATED"
	StateSettled                RoundState = "SETTLED"
	StateCancelled              RoundState = "CANCELLED"
	StateReconciliationRequired RoundState = "RECONCILIATION_REQUIRED"
)

var (
	ErrInvalidTransition      = errors.New("engine: invalid round state transition")
	ErrImmutableOutcome       = errors.New("engine: persisted outcome cannot be altered or redrawn")
	ErrTamperedRecord         = errors.New("engine: round record failed integrity hash check")
	ErrDuplicateRoundConflict = errors.New("engine: duplicate round_id with conflicting parameters")
)

var validTransitions = map[RoundState]map[RoundState]bool{
	StateCreated: {
		StateReserved:  true,
		StateCancelled: true,
	},
	StateReserved: {
		StateOutcomeGenerated: true,
		StateCancelled:        true,
	},
	StateOutcomeGenerated: {
		StateSettled:                true,
		StateReconciliationRequired: true,
	},
	StateReconciliationRequired: {
		StateSettled: true,
	},
	StateSettled:   {},
	StateCancelled: {},
}

// CanTransition valida se uma transição de estado é permitida pela máquina de estados.
func CanTransition(from, to RoundState) bool {
	if from == to {
		return true
	}
	allowed, ok := validTransitions[from]
	if !ok {
		return false
	}
	return allowed[to]
}

// RoundRecord registra o estado completo e verificável de uma rodada.
type RoundRecord struct {
	RoundID              string         `json:"round_id"`
	SessionID            string         `json:"session_id"`
	PlayerID             string         `json:"player_id"`
	ModelID              string         `json:"model_id"`
	ModelVersion         string         `json:"model_version"`
	ModelSpecDigest      string         `json:"model_spec_digest"`
	Stake                int64          `json:"stake"`
	BetParams            map[string]any `json:"bet_params"`
	ParamsDigest         string         `json:"params_digest"`
	State                RoundState     `json:"state"`
	ReservationID        string         `json:"reservation_id,omitempty"`
	SeedID               string         `json:"seed_id"`
	ServerSeedHash       string         `json:"server_seed_hash,omitempty"`
	ClientSeed           string         `json:"client_seed,omitempty"`
	Nonce                uint64         `json:"nonce,omitempty"`
	Outcome              *model.Outcome `json:"outcome,omitempty"`
	Payout               int64          `json:"payout"`
	OutcomeIntegrityHash string         `json:"outcome_integrity_hash,omitempty"`
	CreatedAtUTC         string         `json:"created_at_utc"`
	UpdatedAtUTC         string         `json:"updated_at_utc"`
	LastError            string         `json:"last_error,omitempty"`
}

// Clone cria uma cópia profunda defensiva do registro.
func (r *RoundRecord) Clone() *RoundRecord {
	if r == nil {
		return nil
	}
	cp := *r
	if r.BetParams != nil {
		cp.BetParams = make(map[string]any, len(r.BetParams))
		for k, v := range r.BetParams {
			cp.BetParams[k] = v
		}
	}
	if r.Outcome != nil {
		o := *r.Outcome
		if r.Outcome.Symbols != nil {
			o.Symbols = append([]string(nil), r.Outcome.Symbols...)
		}
		if r.Outcome.Draws != nil {
			o.Draws = append([]rng.DrawRecord(nil), r.Outcome.Draws...)
		}
		cp.Outcome = &o
	}
	return &cp
}

// NormalizeBetParams retorna um mapa não-nulo e cópia defensiva isolada do caller.
func NormalizeBetParams(in map[string]any) map[string]any {
	out := make(map[string]any, len(in))
	for k, v := range in {
		out[k] = v
	}
	return out
}

// ComputeParamsDigest produz digest determinístico dos parâmetros da rodada para detecção de conflitos.
func ComputeParamsDigest(sessionID, playerID, modelID, modelVersion, seedID string, stake int64, betParams map[string]any) string {
	payload := struct {
		SessionID    string         `json:"session_id"`
		PlayerID     string         `json:"player_id"`
		ModelID      string         `json:"model_id"`
		ModelVersion string         `json:"model_version"`
		SeedID       string         `json:"seed_id"`
		Stake        int64          `json:"stake"`
		BetParams    map[string]any `json:"bet_params"`
	}{sessionID, playerID, modelID, modelVersion, seedID, stake, NormalizeBetParams(betParams)}
	raw, _ := json.Marshal(payload)
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:])
}

// ComputeOutcomeIntegrityHash sela o resultado e o payout gerados para impedir adulteração retroativa.
func ComputeOutcomeIntegrityHash(r *RoundRecord) string {
	payload := struct {
		RoundID         string         `json:"round_id"`
		ModelID         string         `json:"model_id"`
		ModelVersion    string         `json:"model_version"`
		ModelSpecDigest string         `json:"model_spec_digest"`
		Stake           int64          `json:"stake"`
		SeedID          string         `json:"seed_id"`
		ServerSeedHash  string         `json:"server_seed_hash"`
		ClientSeed      string         `json:"client_seed"`
		Nonce           uint64         `json:"nonce"`
		Outcome         *model.Outcome `json:"outcome"`
		Payout          int64          `json:"payout"`
	}{
		RoundID:         r.RoundID,
		ModelID:         r.ModelID,
		ModelVersion:    r.ModelVersion,
		ModelSpecDigest: r.ModelSpecDigest,
		Stake:           r.Stake,
		SeedID:          r.SeedID,
		ServerSeedHash:  r.ServerSeedHash,
		ClientSeed:      r.ClientSeed,
		Nonce:           r.Nonce,
		Outcome:         r.Outcome,
		Payout:          r.Payout,
	}
	raw, _ := json.Marshal(payload)
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:])
}

func validateRecordInvariants(rec *RoundRecord) error {
	if rec.State == StateReserved && rec.ReservationID == "" {
		return fmt.Errorf("%w: reserved round %s missing reservation_id", ErrTamperedRecord, rec.RoundID)
	}
	if rec.State == StateOutcomeGenerated || rec.State == StateSettled || rec.State == StateReconciliationRequired {
		if rec.Outcome == nil || rec.Nonce == 0 || rec.ServerSeedHash == "" {
			return fmt.Errorf("%w: state %s missing outcome/nonce/seed_hash for round %s", ErrTamperedRecord, rec.State, rec.RoundID)
		}
	}
	if rec.Outcome != nil {
		if rec.OutcomeIntegrityHash == "" || rec.OutcomeIntegrityHash != ComputeOutcomeIntegrityHash(rec) {
			return fmt.Errorf("%w: round %s outcome integrity mismatch", ErrTamperedRecord, rec.RoundID)
		}
	}
	return nil
}

// RoundStore armazena rodadas em memória com WAL JSONL opcional para recuperação de crash.
type RoundStore struct {
	mu      sync.RWMutex
	records map[string]*RoundRecord
	order   []string
	walFile *os.File
	syncWAL bool
}

// NewRoundStore inicializa o repositório de rodadas (carregando e validando WAL se walPath != "").
func NewRoundStore(walPath string, syncWAL bool) (*RoundStore, error) {
	s := &RoundStore{
		records: make(map[string]*RoundRecord),
		syncWAL: syncWAL,
	}
	if walPath == "" {
		return s, nil
	}

	if err := s.loadWAL(walPath); err != nil {
		return nil, err
	}
	f, err := os.OpenFile(walPath, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o600)
	if err != nil {
		return nil, err
	}
	s.walFile = f
	return s, nil
}

// Close fecha o arquivo WAL caso aberto.
func (s *RoundStore) Close() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.walFile != nil {
		err := s.walFile.Close()
		s.walFile = nil
		return err
	}
	return nil
}

func (s *RoundStore) loadWAL(walPath string) error {
	f, err := os.Open(walPath)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil
		}
		return err
	}
	defer f.Close()

	sc := bufio.NewScanner(f)
	sc.Buffer(make([]byte, 0, 64*1024), 4*1024*1024)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" {
			continue
		}
		var rec RoundRecord
		if err := json.Unmarshal([]byte(line), &rec); err != nil {
			return fmt.Errorf("%w: invalid wal json: %v", ErrTamperedRecord, err)
		}
		if err := validateRecordInvariants(&rec); err != nil {
			return err
		}
		if prev, exists := s.records[rec.RoundID]; exists {
			if prev.ParamsDigest != rec.ParamsDigest || prev.Stake != rec.Stake {
				return fmt.Errorf("%w: wal altered immutable params/stake for round %s", ErrTamperedRecord, rec.RoundID)
			}
			if !CanTransition(prev.State, rec.State) {
				return fmt.Errorf("%w: wal transition %s -> %s for round %s", ErrInvalidTransition, prev.State, rec.State, rec.RoundID)
			}
			if prev.Outcome != nil && prev.OutcomeIntegrityHash != rec.OutcomeIntegrityHash {
				return fmt.Errorf("%w: wal altered persisted outcome for round %s", ErrImmutableOutcome, rec.RoundID)
			}
		} else {
			s.order = append(s.order, rec.RoundID)
		}
		s.records[rec.RoundID] = rec.Clone()
	}
	return sc.Err()
}

// Save valida transições/imutabilidade, persiste no WAL antes de confirmar em memória.
func (s *RoundStore) Save(rec *RoundRecord) error {
	if rec == nil || rec.RoundID == "" {
		return errors.New("engine: round_id required")
	}
	if err := validateRecordInvariants(rec); err != nil {
		return err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	if prev, exists := s.records[rec.RoundID]; exists {
		if prev.ParamsDigest != rec.ParamsDigest || prev.Stake != rec.Stake {
			return ErrTamperedRecord
		}
		if !CanTransition(prev.State, rec.State) {
			return fmt.Errorf("%w: %s -> %s", ErrInvalidTransition, prev.State, rec.State)
		}
		if prev.Outcome != nil {
			if prev.OutcomeIntegrityHash != rec.OutcomeIntegrityHash || prev.Nonce != rec.Nonce || prev.Payout != rec.Payout {
				return ErrImmutableOutcome
			}
		}
	} else {
		s.order = append(s.order, rec.RoundID)
	}

	cp := rec.Clone()
	if s.walFile != nil {
		line, err := json.Marshal(cp)
		if err != nil {
			return err
		}
		if _, err := s.walFile.Write(append(line, '\n')); err != nil {
			return err
		}
		if s.syncWAL {
			if err := s.walFile.Sync(); err != nil {
				return err
			}
		}
	}
	s.records[rec.RoundID] = cp
	return nil
}

// Get retorna cópia defensiva da rodada pelo ID.
func (s *RoundStore) Get(roundID string) (*RoundRecord, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	r, ok := s.records[roundID]
	if !ok {
		return nil, false
	}
	return r.Clone(), true
}

// PendingRounds retorna cópias das rodadas não terminais em ordem de criação.
func (s *RoundStore) PendingRounds() []*RoundRecord {
	s.mu.RLock()
	defer s.mu.RUnlock()
	var pending []*RoundRecord
	for _, id := range s.order {
		r := s.records[id]
		if r.State != StateSettled && r.State != StateCancelled {
			pending = append(pending, r.Clone())
		}
	}
	return pending
}

// AllRounds retorna cópias de todas as rodadas em ordem de criação.
func (s *RoundStore) AllRounds() []*RoundRecord {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]*RoundRecord, 0, len(s.order))
	for _, id := range s.order {
		out = append(out, s.records[id].Clone())
	}
	return out
}
