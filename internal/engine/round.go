package engine

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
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
	ErrWALSymlink             = errors.New("engine: round WAL path or temp file cannot be a symlink")
)

var validTransitions = map[RoundState]map[RoundState]bool{
	StateCreated: {
		StateReserved:               true,
		StateCancelled:              true,
		StateReconciliationRequired: true,
	},
	StateReserved: {
		StateOutcomeGenerated:       true,
		StateCancelled:              true,
		StateReconciliationRequired: true,
	},
	StateOutcomeGenerated: {
		StateSettled:                true,
		StateReconciliationRequired: true,
	},
	StateReconciliationRequired: {
		StateSettled:   true,
		StateCancelled: true,
	},
	StateSettled:   {},
	StateCancelled: {},
}

// CanRecordTransition valida transição de estado respeitando a imutabilidade de rodadas já sorteadas.
func CanRecordTransition(prev, next *RoundRecord) error {
	if !CanTransition(prev.State, next.State) {
		return fmt.Errorf("%w: %s -> %s", ErrInvalidTransition, prev.State, next.State)
	}
	if prev.Outcome != nil && next.State == StateCancelled {
		return fmt.Errorf("%w: cannot cancel round with persisted outcome", ErrImmutableOutcome)
	}
	return nil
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

type walFrame struct {
	Seq      uint64          `json:"seq"`
	Checksum string          `json:"checksum"`
	Record   json.RawMessage `json:"record"`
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
	if rec.State == StateSettled || rec.State == StateOutcomeGenerated {
		if rec.Outcome == nil || rec.Nonce == 0 || rec.ServerSeedHash == "" {
			return fmt.Errorf("%w: state %s missing outcome/nonce/seed_hash for round %s", ErrTamperedRecord, rec.State, rec.RoundID)
		}
	}
	if rec.State == StateReconciliationRequired && rec.Outcome != nil {
		if rec.Nonce == 0 || rec.ServerSeedHash == "" {
			return fmt.Errorf("%w: reconciliation state missing nonce/seed_hash for round %s", ErrTamperedRecord, rec.RoundID)
		}
	}
	if rec.Outcome != nil && rec.State == StateCancelled {
		return fmt.Errorf("%w: cancelled round %s cannot hold outcome", ErrImmutableOutcome, rec.RoundID)
	}
	if rec.Outcome != nil {
		if rec.OutcomeIntegrityHash == "" || rec.OutcomeIntegrityHash != ComputeOutcomeIntegrityHash(rec) {
			return fmt.Errorf("%w: round %s outcome integrity mismatch", ErrTamperedRecord, rec.RoundID)
		}
	}
	return nil
}

var walBufPool = sync.Pool{
	New: func() any {
		return bytes.NewBuffer(make([]byte, 0, 1024))
	},
}

func computeWALFrameChecksum(seq uint64, recBytes []byte) string {
	h := sha256.New()
	var buf [32]byte
	prefix := strconv.AppendUint(buf[:0], seq, 10)
	prefix = append(prefix, '|')
	_, _ = h.Write(prefix)
	_, _ = h.Write(recBytes)
	var sumBuf [sha256.Size]byte
	sum := h.Sum(sumBuf[:0])
	var hexOut [64]byte
	hex.Encode(hexOut[:], sum)
	return string(hexOut[:])
}

// RoundStore armazena rodadas em memória com WAL JSONL checksumed opcional para recuperação de crash.
type RoundStore struct {
	mu           sync.RWMutex
	walPath      string
	records      map[string]*RoundRecord
	order        []string
	walFile      *os.File
	syncWAL      bool
	nextFrameSeq uint64
}

// NewRoundStore inicializa o repositório de rodadas (carregando e validando WAL se walPath != "").
func NewRoundStore(walPath string, syncWAL bool) (*RoundStore, error) {
	s := &RoundStore{
		records: make(map[string]*RoundRecord),
		syncWAL: syncWAL,
	}
	if strings.TrimSpace(walPath) == "" {
		return s, nil
	}
	cleanPath := filepath.Clean(walPath)
	s.walPath = cleanPath
	dir := filepath.Dir(cleanPath)
	base := filepath.Base(cleanPath)

	if err := ensureSecureRoundWAL(dir, cleanPath); err != nil {
		return nil, err
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		return nil, err
	}
	defer root.Close()

	if err := s.loadWAL(root, cleanPath, base); err != nil {
		return nil, err
	}
	_, existedErr := os.Stat(cleanPath)
	f, err := root.OpenFile(base, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o600)
	if err != nil {
		return nil, err
	}
	_ = os.Chmod(cleanPath, 0o600)
	if os.IsNotExist(existedErr) && syncWAL {
		_ = f.Sync()
		_ = syncRoundWALDir(dir)
	}
	s.walFile = f
	return s, nil
}

func ensureSecureRoundWAL(dir, cleanPath string) error {
	if info, err := os.Lstat(dir); err == nil {
		if info.Mode()&os.ModeSymlink != 0 {
			return fmt.Errorf("%w: directory %s", ErrWALSymlink, dir)
		}
	}
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	if err := os.Chmod(dir, 0o700); err != nil { // #nosec G302 -- diretório exige bit +x (0700) para travessia, sem permissões group/other
		return err
	}
	if info, err := os.Lstat(cleanPath); err == nil {
		if info.Mode()&os.ModeSymlink != 0 {
			return fmt.Errorf("%w: %s", ErrWALSymlink, cleanPath)
		}
		if err := os.Chmod(cleanPath, 0o600); err != nil {
			return err
		}
	} else if !errors.Is(err, os.ErrNotExist) {
		return err
	}
	tmpPath := cleanPath + ".tmp"
	if info, err := os.Lstat(tmpPath); err == nil {
		if info.Mode()&os.ModeSymlink != 0 {
			return fmt.Errorf("%w: %s", ErrWALSymlink, tmpPath)
		}
		if err := os.Remove(tmpPath); err != nil && !errors.Is(err, os.ErrNotExist) {
			return err
		}
	}
	return nil
}

func syncRoundWALDir(dir string) error {
	cleanDir := filepath.Clean(dir)
	root, err := os.OpenRoot(filepath.Dir(cleanDir))
	if err != nil {
		return err
	}
	defer root.Close()
	d, err := root.Open(filepath.Base(cleanDir))
	if err != nil {
		return err
	}
	defer d.Close()
	return d.Sync()
}

// HealthCheck confirma que o descritor ativo do RoundStore está aberto quando persistido em disco.
func (s *RoundStore) HealthCheck() error {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if s.walPath != "" && s.walFile == nil {
		return errors.New("engine: round WAL file closed")
	}
	return nil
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

func (s *RoundStore) applyLoadedRecord(rec RoundRecord) error {
	if err := validateRecordInvariants(&rec); err != nil {
		return err
	}
	if prev, exists := s.records[rec.RoundID]; exists {
		if prev.ParamsDigest != rec.ParamsDigest || prev.Stake != rec.Stake {
			return fmt.Errorf("%w: wal altered immutable params/stake for round %s", ErrTamperedRecord, rec.RoundID)
		}
		if err := CanRecordTransition(prev, &rec); err != nil {
			return fmt.Errorf("%w (wal round %s)", err, rec.RoundID)
		}
		if prev.Outcome != nil && prev.OutcomeIntegrityHash != rec.OutcomeIntegrityHash {
			return fmt.Errorf("%w: wal altered persisted outcome for round %s", ErrImmutableOutcome, rec.RoundID)
		}
	} else {
		s.order = append(s.order, rec.RoundID)
	}
	s.records[rec.RoundID] = rec.Clone()
	return nil
}

func (s *RoundStore) loadWAL(root *os.Root, cleanPath, base string) error {
	data, err := root.ReadFile(base)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil
		}
		return err
	}
	if len(data) == 0 {
		return nil
	}

	var validOffset int64
	var truncatedTail bool
	lines := bytes.SplitAfter(data, []byte("\n"))
	for idx, rawLine := range lines {
		if len(rawLine) == 0 {
			continue
		}
		isLast := idx == len(lines)-1
		hasNewline := rawLine[len(rawLine)-1] == '\n'
		trimmed := strings.TrimSpace(string(rawLine))
		if trimmed == "" {
			validOffset += int64(len(rawLine))
			continue
		}

		var rec RoundRecord
		var frame walFrame
		if err := json.Unmarshal([]byte(trimmed), &frame); err == nil && len(frame.Record) > 0 && frame.Checksum != "" {
			if frame.Seq != s.nextFrameSeq+1 || frame.Checksum != computeWALFrameChecksum(frame.Seq, frame.Record) {
				if isLast && !hasNewline {
					truncatedTail = true
					break
				}
				return fmt.Errorf("%w: wal frame seq/checksum mismatch at seq %d", ErrTamperedRecord, frame.Seq)
			}
			if err := json.Unmarshal(frame.Record, &rec); err != nil {
				return fmt.Errorf("%w: invalid wal frame record: %v", ErrTamperedRecord, err)
			}
			s.nextFrameSeq = frame.Seq
		} else {
			if err := json.Unmarshal([]byte(trimmed), &rec); err != nil {
				if isLast && !hasNewline {
					truncatedTail = true
					break
				}
				return fmt.Errorf("%w: invalid wal json: %v", ErrTamperedRecord, err)
			}
		}

		if err := s.applyLoadedRecord(rec); err != nil {
			return err
		}
		validOffset += int64(len(rawLine))
	}

	if truncatedTail {
		if err := os.Truncate(cleanPath, validOffset); err != nil {
			return err
		}
		_ = syncRoundWALDir(filepath.Dir(cleanPath))
	}
	return nil
}

// Compact reescreve o WAL mantendo apenas o snapshot mais recente de cada rodada via atomic rename.
func (s *RoundStore) Compact() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.walPath == "" {
		return nil
	}

	dir := filepath.Dir(s.walPath)
	base := filepath.Base(s.walPath)
	tmpName := base + ".tmp"
	root, err := os.OpenRoot(dir)
	if err != nil {
		return err
	}
	defer root.Close()

	tmp, err := root.OpenFile(tmpName, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o600)
	if err != nil {
		return err
	}
	var seq uint64
	for _, id := range s.order {
		rec := s.records[id]
		recBytes, err := json.Marshal(rec)
		if err != nil {
			_ = tmp.Close()
			_ = root.Remove(tmpName)
			return err
		}
		seq++
		line, err := json.Marshal(walFrame{
			Seq:      seq,
			Checksum: computeWALFrameChecksum(seq, recBytes),
			Record:   recBytes,
		})
		if err != nil {
			_ = tmp.Close()
			_ = root.Remove(tmpName)
			return err
		}
		if _, err := tmp.Write(append(line, '\n')); err != nil {
			_ = tmp.Close()
			_ = root.Remove(tmpName)
			return err
		}
	}
	if err := tmp.Sync(); err != nil {
		_ = tmp.Close()
		_ = root.Remove(tmpName)
		return err
	}
	if err := tmp.Close(); err != nil {
		_ = root.Remove(tmpName)
		return err
	}

	if s.walFile != nil {
		if err := s.walFile.Close(); err != nil {
			_ = root.Remove(tmpName)
			return err
		}
		s.walFile = nil
	}
	if err := root.Rename(tmpName, base); err != nil {
		_ = root.Remove(tmpName)
		if reopened, rErr := root.OpenFile(base, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o600); rErr == nil {
			s.walFile = reopened
		}
		return err
	}
	_ = syncRoundWALDir(dir)

	f, err := root.OpenFile(base, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o600)
	if err != nil {
		return err
	}
	s.walFile = f
	s.nextFrameSeq = seq
	return nil
}

// Save valida transições/imutabilidade, persiste frame checksumed no WAL antes de confirmar em memória.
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
		if err := CanRecordTransition(prev, rec); err != nil {
			return err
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
		recBuf := walBufPool.Get().(*bytes.Buffer)
		recBuf.Reset()
		recEnc := json.NewEncoder(recBuf)
		if err := recEnc.Encode(cp); err != nil {
			walBufPool.Put(recBuf)
			return err
		}
		recBytes := recBuf.Bytes()
		if len(recBytes) > 0 && recBytes[len(recBytes)-1] == '\n' {
			recBytes = recBytes[:len(recBytes)-1]
		}
		nextSeq := s.nextFrameSeq + 1
		lineBuf := walBufPool.Get().(*bytes.Buffer)
		lineBuf.Reset()
		lineEnc := json.NewEncoder(lineBuf)
		err := lineEnc.Encode(walFrame{
			Seq:      nextSeq,
			Checksum: computeWALFrameChecksum(nextSeq, recBytes),
			Record:   json.RawMessage(recBytes),
		})
		walBufPool.Put(recBuf)
		if err != nil {
			walBufPool.Put(lineBuf)
			return err
		}
		_, writeErr := s.walFile.Write(lineBuf.Bytes())
		walBufPool.Put(lineBuf)
		if writeErr != nil {
			return writeErr
		}
		if s.syncWAL {
			if err := s.walFile.Sync(); err != nil {
				return err
			}
		}
		s.nextFrameSeq = nextSeq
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
