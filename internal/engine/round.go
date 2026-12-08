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
	// StateInFlight marca rodada crash com aposta reservada e nonce comprometido, aguardando cash-out ou queda.
	StateInFlight RoundState = "IN_FLIGHT"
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
		StateInFlight:               true,
		StateCancelled:              true,
		StateReconciliationRequired: true,
	},
	StateInFlight: {
		StateOutcomeGenerated:       true,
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
	Flight               *CrashFlight   `json:"flight,omitempty"`
}

// CrashFlight guarda a linha do tempo PÚBLICA de um voo crash. O ponto de queda nunca é persistido aqui:
// ele é derivado do nonce comprometido e só aparece no outcome depois que o voo termina.
type CrashFlight struct {
	Curve            string `json:"curve"`
	StartedAtUnixMs  int64  `json:"started_at_unix_ms"`
	AutoCashoutX100  int64  `json:"auto_cashout_x100,omitempty"`
	Resolution       string `json:"resolution,omitempty"`
	CashoutX100      int64  `json:"cashout_x100,omitempty"`
	ResolvedAtUnixMs int64  `json:"resolved_at_unix_ms,omitempty"`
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
	if r.Flight != nil {
		f := *r.Flight
		cp.Flight = &f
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

var digestBufPool = sync.Pool{
	New: func() any {
		b := make([]byte, 0, 1024)
		return &b
	},
}

func appendJSONASCIIString(dst []byte, s string) ([]byte, bool) {
	dst = append(dst, '"')
	for i := 0; i < len(s); i++ {
		c := s[i]
		if c < 0x20 || c >= 0x7f {
			return nil, false
		}
		switch c {
		case '"':
			dst = append(dst, '\\', '"')
		case '\\':
			dst = append(dst, '\\', '\\')
		case '<':
			dst = append(dst, `\u003c`...)
		case '>':
			dst = append(dst, `\u003e`...)
		case '&':
			dst = append(dst, `\u0026`...)
		default:
			dst = append(dst, c)
		}
	}
	dst = append(dst, '"')
	return dst, true
}

func appendJSONValueFast(dst []byte, v any) ([]byte, bool) {
	switch val := v.(type) {
	case string:
		return appendJSONASCIIString(dst, val)
	case int:
		return strconv.AppendInt(dst, int64(val), 10), true
	case int64:
		return strconv.AppendInt(dst, val, 10), true
	case uint64:
		return strconv.AppendUint(dst, val, 10), true
	case bool:
		return strconv.AppendBool(dst, val), true
	default:
		return nil, false
	}
}

func appendSortedBetParams(dst []byte, bp map[string]any) ([]byte, bool) {
	n := len(bp)
	if n == 0 {
		return append(dst, '{', '}'), true
	}
	if n == 1 {
		for k, v := range bp {
			dst = append(dst, '{')
			var ok bool
			if dst, ok = appendJSONASCIIString(dst, k); !ok {
				return nil, false
			}
			dst = append(dst, ':')
			if dst, ok = appendJSONValueFast(dst, v); !ok {
				return nil, false
			}
			return append(dst, '}'), true
		}
	}
	if n > 4 {
		return nil, false
	}
	type kv struct {
		k string
		v any
	}
	var pairs [4]kv
	i := 0
	for k, v := range bp {
		pairs[i] = kv{k, v}
		i++
	}
	// Insertion sort para até 4 chaves sem alocar.
	for a := 1; a < n; a++ {
		for b := a; b > 0 && pairs[b-1].k > pairs[b].k; b-- {
			pairs[b-1], pairs[b] = pairs[b], pairs[b-1]
		}
	}
	dst = append(dst, '{')
	for idx := 0; idx < n; idx++ {
		if idx > 0 {
			dst = append(dst, ',')
		}
		var ok bool
		if dst, ok = appendJSONASCIIString(dst, pairs[idx].k); !ok {
			return nil, false
		}
		dst = append(dst, ':')
		if dst, ok = appendJSONValueFast(dst, pairs[idx].v); !ok {
			return nil, false
		}
	}
	return append(dst, '}'), true
}

func appendOutcomeFast(dst []byte, o *model.Outcome) ([]byte, bool) {
	if o == nil {
		return append(dst, "null"...), true
	}
	var ok bool
	dst = append(dst, `{"model_id":`...)
	if dst, ok = appendJSONASCIIString(dst, o.ModelID); !ok {
		return nil, false
	}
	dst = append(dst, `,"model_version":`...)
	if dst, ok = appendJSONASCIIString(dst, o.ModelVersion); !ok {
		return nil, false
	}
	dst = append(dst, `,"spec_digest":`...)
	if dst, ok = appendJSONASCIIString(dst, o.SpecDigest); !ok {
		return nil, false
	}
	dst = append(dst, `,"mode":`...)
	if dst, ok = appendJSONASCIIString(dst, o.Mode); !ok {
		return nil, false
	}
	dst = append(dst, `,"label":`...)
	if dst, ok = appendJSONASCIIString(dst, o.Label); !ok {
		return nil, false
	}
	dst = append(dst, `,"value":`...)
	if dst, ok = appendJSONASCIIString(dst, o.Value); !ok {
		return nil, false
	}
	if len(o.Symbols) > 0 {
		dst = append(dst, `,"symbols":[`...)
		for i, sym := range o.Symbols {
			if i > 0 {
				dst = append(dst, ',')
			}
			if dst, ok = appendJSONASCIIString(dst, sym); !ok {
				return nil, false
			}
		}
		dst = append(dst, ']')
	}
	dst = append(dst, `,"won":`...)
	dst = strconv.AppendBool(dst, o.Won)
	dst = append(dst, `,"multiplier_num":`...)
	dst = strconv.AppendInt(dst, o.MultiplierNum, 10)
	dst = append(dst, `,"multiplier_den":`...)
	dst = strconv.AppendInt(dst, o.MultiplierDen, 10)
	if o.Draws == nil {
		dst = append(dst, `,"draws":null}`...)
		return dst, true
	}
	dst = append(dst, `,"draws":[`...)
	for i, d := range o.Draws {
		if i > 0 {
			dst = append(dst, ',')
		}
		dst = append(dst, `{"index":`...)
		dst = strconv.AppendInt(dst, int64(d.Index), 10)
		dst = append(dst, `,"bound":`...)
		dst = strconv.AppendUint(dst, d.Bound, 10)
		dst = append(dst, `,"value":`...)
		dst = strconv.AppendUint(dst, d.Value, 10)
		dst = append(dst, `,"cursor":`...)
		dst = strconv.AppendUint(dst, uint64(d.Cursor), 10)
		dst = append(dst, `,"chunk_index":`...)
		dst = strconv.AppendUint(dst, uint64(d.ChunkIndex), 10)
		dst = append(dst, `,"rejections":`...)
		dst = strconv.AppendUint(dst, uint64(d.Rejections), 10)
		dst = append(dst, '}')
	}
	return append(dst, `]}`...), true
}

func sha256HexString(data []byte) string {
	sum := sha256.Sum256(data)
	var out [64]byte
	hex.Encode(out[:], sum[:])
	return string(out[:])
}

// ComputeParamsDigest produz digest determinístico dos parâmetros da rodada para detecção de conflitos.
func ComputeParamsDigest(sessionID, playerID, modelID, modelVersion, seedID string, stake int64, betParams map[string]any) string {
	bp := digestBufPool.Get().(*[]byte)
	b := (*bp)[:0]

	var ok bool
	b = append(b, `{"session_id":`...)
	if b, ok = appendJSONASCIIString(b, sessionID); ok {
		b = append(b, `,"player_id":`...)
		if b, ok = appendJSONASCIIString(b, playerID); ok {
			b = append(b, `,"model_id":`...)
			if b, ok = appendJSONASCIIString(b, modelID); ok {
				b = append(b, `,"model_version":`...)
				if b, ok = appendJSONASCIIString(b, modelVersion); ok {
					b = append(b, `,"seed_id":`...)
					if b, ok = appendJSONASCIIString(b, seedID); ok {
						b = append(b, `,"stake":`...)
						b = strconv.AppendInt(b, stake, 10)
						b = append(b, `,"bet_params":`...)
						if b, ok = appendSortedBetParams(b, betParams); ok {
							b = append(b, '}')
							res := sha256HexString(b)
							*bp = b
							digestBufPool.Put(bp)
							return res
						}
					}
				}
			}
		}
	}
	digestBufPool.Put(bp)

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
	return sha256HexString(raw)
}

// ComputeOutcomeIntegrityHash sela o resultado e o payout gerados para impedir adulteração retroativa.
func ComputeOutcomeIntegrityHash(r *RoundRecord) string {
	bp := digestBufPool.Get().(*[]byte)
	b := (*bp)[:0]

	var ok bool
	b = append(b, `{"round_id":`...)
	if b, ok = appendJSONASCIIString(b, r.RoundID); ok {
		b = append(b, `,"model_id":`...)
		if b, ok = appendJSONASCIIString(b, r.ModelID); ok {
			b = append(b, `,"model_version":`...)
			if b, ok = appendJSONASCIIString(b, r.ModelVersion); ok {
				b = append(b, `,"model_spec_digest":`...)
				if b, ok = appendJSONASCIIString(b, r.ModelSpecDigest); ok {
					b = append(b, `,"stake":`...)
					b = strconv.AppendInt(b, r.Stake, 10)
					b = append(b, `,"seed_id":`...)
					if b, ok = appendJSONASCIIString(b, r.SeedID); ok {
						b = append(b, `,"server_seed_hash":`...)
						if b, ok = appendJSONASCIIString(b, r.ServerSeedHash); ok {
							b = append(b, `,"client_seed":`...)
							if b, ok = appendJSONASCIIString(b, r.ClientSeed); ok {
								b = append(b, `,"nonce":`...)
								b = strconv.AppendUint(b, r.Nonce, 10)
								b = append(b, `,"outcome":`...)
								if b, ok = appendOutcomeFast(b, r.Outcome); ok {
									b = append(b, `,"payout":`...)
									b = strconv.AppendInt(b, r.Payout, 10)
									b = append(b, '}')
									res := sha256HexString(b)
									*bp = b
									digestBufPool.Put(bp)
									return res
								}
							}
						}
					}
				}
			}
		}
	}
	digestBufPool.Put(bp)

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
	return sha256HexString(raw)
}

func validateRecordInvariants(rec *RoundRecord) error {
	if rec.State == StateReserved && rec.ReservationID == "" {
		return fmt.Errorf("%w: reserved round %s missing reservation_id", ErrTamperedRecord, rec.RoundID)
	}
	if rec.State == StateInFlight {
		if rec.ReservationID == "" || rec.Nonce == 0 || rec.ServerSeedHash == "" || rec.Flight == nil || rec.Flight.StartedAtUnixMs <= 0 {
			return fmt.Errorf("%w: in-flight round %s missing reservation/nonce/seed_hash/flight", ErrTamperedRecord, rec.RoundID)
		}
		if rec.Outcome != nil || rec.Flight.Resolution != "" {
			return fmt.Errorf("%w: in-flight round %s cannot hold outcome or resolution", ErrImmutableOutcome, rec.RoundID)
		}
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

// checkCommittedFieldsImmutable impede reescrever nonce ou linha do tempo de voo já comprometidos.
func checkCommittedFieldsImmutable(prev, next *RoundRecord) error {
	if prev.Nonce != 0 && (next.Nonce != prev.Nonce || next.ServerSeedHash != prev.ServerSeedHash || next.ClientSeed != prev.ClientSeed) {
		return fmt.Errorf("%w: committed nonce/seed cannot change for round %s", ErrImmutableOutcome, prev.RoundID)
	}
	if prev.Flight == nil {
		return nil
	}
	if next.Flight == nil || next.Flight.Curve != prev.Flight.Curve ||
		next.Flight.StartedAtUnixMs != prev.Flight.StartedAtUnixMs ||
		next.Flight.AutoCashoutX100 != prev.Flight.AutoCashoutX100 {
		return fmt.Errorf("%w: flight timeline cannot change for round %s", ErrImmutableOutcome, prev.RoundID)
	}
	if prev.Flight.Resolution != "" && *next.Flight != *prev.Flight {
		return fmt.Errorf("%w: flight resolution cannot change for round %s", ErrImmutableOutcome, prev.RoundID)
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
		if err := checkCommittedFieldsImmutable(prev, &rec); err != nil {
			return err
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
		if err := checkCommittedFieldsImmutable(prev, rec); err != nil {
			return err
		}
		if prev.Outcome != nil {
			if prev.OutcomeIntegrityHash != rec.OutcomeIntegrityHash || prev.Nonce != rec.Nonce || prev.Payout != rec.Payout {
				return ErrImmutableOutcome
			}
		}
		// Prepara snapshot imutável preservando subestruturas já isoladas para evitar Clone completo.
		val := *rec
		val.BetParams = prev.BetParams
		if prev.Outcome != nil {
			val.Outcome = prev.Outcome
		} else if rec.Outcome != nil {
			o := *rec.Outcome
			if rec.Outcome.Symbols != nil {
				o.Symbols = append([]string(nil), rec.Outcome.Symbols...)
			}
			if rec.Outcome.Draws != nil {
				o.Draws = append([]rng.DrawRecord(nil), rec.Outcome.Draws...)
			}
			val.Outcome = &o
		}
		if rec.Flight != nil {
			f := *rec.Flight
			val.Flight = &f
		}
		if s.walFile != nil {
			if err := s.writeWALRecordLocked(&val); err != nil {
				return err
			}
		}
		// Atualiza em-place a struct propriedade de s.records (leitores externos recebem Clone sob RLock).
		*prev = val
		return nil
	}

	cp := rec.Clone()
	if s.walFile != nil {
		if err := s.writeWALRecordLocked(cp); err != nil {
			return err
		}
	}
	s.order = append(s.order, rec.RoundID)
	s.records[rec.RoundID] = cp
	return nil
}

func (s *RoundStore) writeWALRecordLocked(cp *RoundRecord) error {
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
