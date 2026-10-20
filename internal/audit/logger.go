package audit

import (
	"bufio"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
	"sync"
	"time"
)

var (
	GenesisHash       = strings.Repeat("0", 64)
	ErrChainTampered  = errors.New("audit: hash chain integrity check failed")
	ErrActiveSeedLeak = errors.New("audit: refused to log unredacted server_seed outside reveal event")
)

// Event representa um registro imutável encadeado criptograficamente (WORM / hash-chain).
type Event struct {
	Seq          uint64          `json:"seq"`
	TimestampUTC string          `json:"timestamp_utc"`
	EventType    string          `json:"event_type"`
	RoundID      string          `json:"round_id,omitempty"`
	SessionID    string          `json:"session_id,omitempty"`
	Payload      json.RawMessage `json:"payload"`
	PrevHash     string          `json:"prev_hash"`
	EntryHash    string          `json:"entry_hash"`
}

// Logger mantém o log append-only em memória e opcionalmente em arquivo JSONL.
type Logger struct {
	mu       sync.Mutex
	events   []Event
	lastHash string
	file     *os.File
}

// NewLogger cria um audit logger em memória ou persistido em path (quando não vazio).
func NewLogger(path string) (*Logger, error) {
	l := &Logger{
		lastHash: GenesisHash,
	}
	if path == "" {
		return l, nil
	}

	if existing, err := readEventsFromFile(path); err == nil && len(existing) > 0 {
		if err := VerifyEvents(existing); err != nil {
			return nil, err
		}
		l.events = existing
		l.lastHash = existing[len(existing)-1].EntryHash
	} else if err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, err
	}

	f, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o600)
	if err != nil {
		return nil, err
	}
	l.file = f
	return l, nil
}

// Close fecha o arquivo JSONL se aberto.
func (l *Logger) Close() error {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.file != nil {
		err := l.file.Close()
		l.file = nil
		return err
	}
	return nil
}

type canonicalEventHashInput struct {
	Seq          uint64          `json:"seq"`
	TimestampUTC string          `json:"timestamp_utc"`
	EventType    string          `json:"event_type"`
	RoundID      string          `json:"round_id"`
	SessionID    string          `json:"session_id"`
	Payload      json.RawMessage `json:"payload"`
	PrevHash     string          `json:"prev_hash"`
}

func computeEntryHash(seq uint64, ts, eventType, roundID, sessionID string, payload json.RawMessage, prevHash string) string {
	raw, _ := json.Marshal(canonicalEventHashInput{
		Seq:          seq,
		TimestampUTC: ts,
		EventType:    eventType,
		RoundID:      roundID,
		SessionID:    sessionID,
		Payload:      payload,
		PrevHash:     prevHash,
	})
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:])
}

func normalizeKeyName(k string) string {
	k = strings.ToLower(k)
	k = strings.ReplaceAll(k, "_", "")
	k = strings.ReplaceAll(k, "-", "")
	return k
}

func containsServerSeedField(v any) bool {
	switch val := v.(type) {
	case map[string]any:
		for k, child := range val {
			if normalizeKeyName(k) == "serverseed" {
				return true
			}
			if containsServerSeedField(child) {
				return true
			}
		}
	case []any:
		for _, child := range val {
			if containsServerSeedField(child) {
				return true
			}
		}
	}
	return false
}

// Append registra um evento auditável encadeado ao hash anterior.
func (l *Logger) Append(eventType, roundID, sessionID string, payload any) (Event, error) {
	rawPayload, err := json.Marshal(payload)
	if err != nil {
		return Event{}, err
	}
	if eventType != "SEED_ROTATED_REVEALED" {
		var parsed any
		if err := json.Unmarshal(rawPayload, &parsed); err == nil && containsServerSeedField(parsed) {
			return Event{}, ErrActiveSeedLeak
		}
	}

	l.mu.Lock()
	defer l.mu.Unlock()

	seq := uint64(len(l.events)) + 1
	ts := time.Now().UTC().Format(time.RFC3339Nano)
	entryHash := computeEntryHash(seq, ts, eventType, roundID, sessionID, rawPayload, l.lastHash)
	ev := Event{
		Seq:          seq,
		TimestampUTC: ts,
		EventType:    eventType,
		RoundID:      roundID,
		SessionID:    sessionID,
		Payload:      rawPayload,
		PrevHash:     l.lastHash,
		EntryHash:    entryHash,
	}

	if l.file != nil {
		line, err := json.Marshal(ev)
		if err != nil {
			return Event{}, err
		}
		if _, err := l.file.Write(append(line, '\n')); err != nil {
			return Event{}, err
		}
	}

	l.events = append(l.events, ev)
	l.lastHash = entryHash
	return ev, nil
}

// Events retorna cópia defensiva dos eventos gravados.
func (l *Logger) Events() []Event {
	l.mu.Lock()
	defer l.mu.Unlock()
	out := make([]Event, len(l.events))
	copy(out, l.events)
	return out
}

// VerifyChain valida toda a cadeia de hashes em memória.
func (l *Logger) VerifyChain() error {
	l.mu.Lock()
	defer l.mu.Unlock()
	return VerifyEvents(l.events)
}

// VerifyFile lê um arquivo JSONL do disco e valida sua hash-chain completa.
func VerifyFile(path string) error {
	events, err := readEventsFromFile(path)
	if err != nil {
		return err
	}
	return VerifyEvents(events)
}

// VerifyEvents valida sequência monotônica, prev_hash e recálculo de entry_hash.
func VerifyEvents(events []Event) error {
	prev := GenesisHash
	for i, ev := range events {
		expectedSeq := uint64(i + 1)
		if ev.Seq != expectedSeq || subtle.ConstantTimeCompare([]byte(ev.PrevHash), []byte(prev)) != 1 {
			return fmt.Errorf("%w: seq/prev mismatch at index %d", ErrChainTampered, i)
		}
		expectedHash := computeEntryHash(ev.Seq, ev.TimestampUTC, ev.EventType, ev.RoundID, ev.SessionID, ev.Payload, ev.PrevHash)
		if subtle.ConstantTimeCompare([]byte(ev.EntryHash), []byte(expectedHash)) != 1 {
			return fmt.Errorf("%w: entry hash mismatch at seq %d", ErrChainTampered, ev.Seq)
		}
		prev = ev.EntryHash
	}
	return nil
}

func readEventsFromFile(path string) ([]Event, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()

	var events []Event
	sc := bufio.NewScanner(f)
	sc.Buffer(make([]byte, 0, 64*1024), 4*1024*1024)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" {
			continue
		}
		var ev Event
		if err := json.Unmarshal([]byte(line), &ev); err != nil {
			return nil, fmt.Errorf("%w: corrupt jsonl line: %v", ErrChainTampered, err)
		}
		events = append(events, ev)
	}
	if err := sc.Err(); err != nil {
		return nil, err
	}
	return events, nil
}
