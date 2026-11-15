package audit

import (
	"bufio"
	"bytes"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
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

	cleanPath := filepath.Clean(path)
	if err := os.MkdirAll(filepath.Dir(cleanPath), 0o750); err != nil {
		return nil, err
	}
	if existing, err := readEventsFromFile(cleanPath); err == nil && len(existing) > 0 {
		if err := VerifyEvents(existing); err != nil {
			return nil, err
		}
		l.events = existing
		l.lastHash = existing[len(existing)-1].EntryHash
	} else if err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, err
	}

	root, err := os.OpenRoot(filepath.Dir(cleanPath))
	if err != nil {
		return nil, err
	}
	defer root.Close()
	f, err := root.OpenFile(filepath.Base(cleanPath), os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o600)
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

var hashBufPool = sync.Pool{
	New: func() any {
		return bytes.NewBuffer(make([]byte, 0, 512))
	},
}

var hashBytesPool = sync.Pool{
	New: func() any {
		b := make([]byte, 0, 512)
		return &b
	},
}

func appendJSONASCII(dst []byte, s string) ([]byte, bool) {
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
	return append(dst, '"'), true
}

func computeEntryHash(seq uint64, ts, eventType, roundID, sessionID string, payload json.RawMessage, prevHash string) string {
	bp := hashBytesPool.Get().(*[]byte)
	b := (*bp)[:0]
	var ok bool
	b = append(b, `{"seq":`...)
	b = strconv.AppendUint(b, seq, 10)
	b = append(b, `,"timestamp_utc":`...)
	if b, ok = appendJSONASCII(b, ts); ok {
		b = append(b, `,"event_type":`...)
		if b, ok = appendJSONASCII(b, eventType); ok {
			b = append(b, `,"round_id":`...)
			if b, ok = appendJSONASCII(b, roundID); ok {
				b = append(b, `,"session_id":`...)
				if b, ok = appendJSONASCII(b, sessionID); ok {
					b = append(b, `,"payload":`...)
					if len(payload) == 0 {
						b = append(b, "null"...)
					} else {
						b = append(b, payload...)
					}
					b = append(b, `,"prev_hash":`...)
					if b, ok = appendJSONASCII(b, prevHash); ok {
						b = append(b, '}')
						sum := sha256.Sum256(b)
						*bp = b
						hashBytesPool.Put(bp)
						var out [64]byte
						hex.Encode(out[:], sum[:])
						return string(out[:])
					}
				}
			}
		}
	}
	hashBytesPool.Put(bp)

	buf := hashBufPool.Get().(*bytes.Buffer)
	buf.Reset()
	enc := json.NewEncoder(buf)
	_ = enc.Encode(canonicalEventHashInput{
		Seq:          seq,
		TimestampUTC: ts,
		EventType:    eventType,
		RoundID:      roundID,
		SessionID:    sessionID,
		Payload:      payload,
		PrevHash:     prevHash,
	})
	raw := buf.Bytes()
	if len(raw) > 0 && raw[len(raw)-1] == '\n' {
		raw = raw[:len(raw)-1]
	}
	sum := sha256.Sum256(raw)
	hashBufPool.Put(buf)
	var out [64]byte
	hex.Encode(out[:], sum[:])
	return string(out[:])
}

func isNormalizedServerSeedBytes(b []byte) bool {
	const target = "serverseed"
	j := 0
	for i := 0; i < len(b); i++ {
		c := b[i]
		if c == '_' || c == '-' {
			continue
		}
		if c >= 'A' && c <= 'Z' {
			c += 'a' - 'A'
		}
		if j >= len(target) || c != target[j] {
			return false
		}
		j++
	}
	return j == len(target)
}

func jsonHasForbiddenSeedKey(raw []byte) bool {
	var objMask uint64
	var depth uint
	expectKey := false

	for i := 0; i < len(raw); i++ {
		switch raw[i] {
		case ' ', '\t', '\r', '\n':
			continue
		case '{':
			if depth >= 64 {
				return containsServerSeedUnmarshal(raw)
			}
			objMask |= 1 << depth
			depth++
			expectKey = true
		case '[':
			if depth >= 64 {
				return containsServerSeedUnmarshal(raw)
			}
			objMask &^= 1 << depth
			depth++
			expectKey = false
		case '}', ']':
			if depth > 0 {
				depth--
			}
			expectKey = false
		case ',':
			expectKey = depth > 0 && (objMask&(1<<(depth-1))) != 0
		case ':':
			expectKey = false
		case '"':
			start := i + 1
			hasEscape := false
			i++
			for i < len(raw) {
				if raw[i] == '\\' {
					hasEscape = true
					i += 2
					continue
				}
				if raw[i] == '"' {
					break
				}
				i++
			}
			if expectKey {
				if hasEscape {
					return containsServerSeedUnmarshal(raw)
				}
				end := i
				if end > len(raw) {
					end = len(raw)
				}
				if isNormalizedServerSeedBytes(raw[start:end]) {
					return true
				}
				expectKey = false
			}
		default:
			expectKey = false
		}
	}
	return false
}

func containsServerSeedUnmarshal(raw []byte) bool {
	var parsed any
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return false
	}
	return containsServerSeedField(parsed)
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
	var rawPayload []byte
	if pre, isRaw := payload.(json.RawMessage); isRaw {
		rawPayload = pre
	} else {
		var err error
		rawPayload, err = json.Marshal(payload)
		if err != nil {
			return Event{}, err
		}
	}
	if eventType != "SEED_ROTATED_REVEALED" && jsonHasForbiddenSeedKey(rawPayload) {
		return Event{}, ErrActiveSeedLeak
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
		buf := hashBufPool.Get().(*bytes.Buffer)
		buf.Reset()
		enc := json.NewEncoder(buf)
		if err := enc.Encode(ev); err != nil {
			hashBufPool.Put(buf)
			return Event{}, err
		}
		_, err := l.file.Write(buf.Bytes())
		hashBufPool.Put(buf)
		if err != nil {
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
	cleanPath := filepath.Clean(path)
	root, err := os.OpenRoot(filepath.Dir(cleanPath))
	if err != nil {
		return nil, err
	}
	defer root.Close()
	f, err := root.Open(filepath.Base(cleanPath))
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
