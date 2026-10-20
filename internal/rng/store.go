package rng

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sync"
)

var ErrSeedWALTampered = errors.New("rng: seed WAL checksum mismatch or mid-file corruption")

type seedWALEventType string

const (
	walSeedCreated    seedWALEventType = "SEED_CREATED"
	walNonceAllocated seedWALEventType = "NONCE_ALLOCATED"
	walSeedRotated    seedWALEventType = "SEED_ROTATED"
)

type seedWALPayload struct {
	Type             seedWALEventType `json:"type"`
	SeedID           string           `json:"seed_id"`
	SessionID        string           `json:"session_id,omitempty"`
	ServerSeedHex    string           `json:"server_seed_hex,omitempty"`
	ServerSeedHash   string           `json:"server_seed_hash,omitempty"`
	ClientSeed       string           `json:"client_seed,omitempty"`
	ClientSeedSource string           `json:"client_seed_source,omitempty"`
	Nonce            uint64           `json:"nonce,omitempty"`
	TimestampUTC     string           `json:"timestamp_utc"`
}

type seedWALFrame struct {
	Seq      uint64          `json:"seq"`
	Checksum string          `json:"checksum"`
	Payload  json.RawMessage `json:"payload"`
}

// SeedWALStore persiste ciclo de vida de sementes e nonces com fsync e detecção de torn tail.
type SeedWALStore struct {
	mu      sync.Mutex
	path    string
	file    *os.File
	nextSeq uint64
	syncWAL bool
}

// OpenSeedWALStore abre ou cria o WAL de sementes (0600) e carrega eventos íntegros para o CryptoProvider.
func OpenSeedWALStore(path string, syncWAL bool) (*SeedWALStore, []seedWALPayload, error) {
	if path == "" {
		return nil, nil, errors.New("rng: seed WAL path is required")
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return nil, nil, err
	}

	events, validOffset, lastSeq, truncatedTail, err := readSeedWAL(path)
	if err != nil {
		return nil, nil, err
	}
	if truncatedTail {
		if err := os.Truncate(path, validOffset); err != nil {
			return nil, nil, err
		}
	}

	f, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o600)
	if err != nil {
		return nil, nil, err
	}
	return &SeedWALStore{
		path:    path,
		file:    f,
		nextSeq: lastSeq,
		syncWAL: syncWAL,
	}, events, nil
}

// Close fecha o arquivo WAL.
func (s *SeedWALStore) Close() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.file != nil {
		err := s.file.Close()
		s.file = nil
		return err
	}
	return nil
}

func frameChecksum(seq uint64, payload []byte) string {
	h := sha256.New()
	var buf [32]byte
	hdr := fmt.Appendf(buf[:0], "%d|", seq)
	_, _ = h.Write(hdr)
	_, _ = h.Write(payload)
	return hex.EncodeToString(h.Sum(nil))
}

func (s *SeedWALStore) appendEvent(ev seedWALPayload) error {
	rawPayload, err := json.Marshal(ev)
	if err != nil {
		return err
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	if s.file == nil {
		return errors.New("rng: seed WAL store closed")
	}
	s.nextSeq++
	frame := seedWALFrame{
		Seq:      s.nextSeq,
		Checksum: frameChecksum(s.nextSeq, rawPayload),
		Payload:  rawPayload,
	}
	line, err := json.Marshal(frame)
	if err != nil {
		return err
	}
	if _, err := s.file.Write(append(line, '\n')); err != nil {
		return err
	}
	if s.syncWAL {
		return s.file.Sync()
	}
	return nil
}

func readSeedWAL(path string) ([]seedWALPayload, int64, uint64, bool, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, 0, 0, false, nil
		}
		return nil, 0, 0, false, err
	}
	if len(data) == 0 {
		return nil, 0, 0, false, nil
	}

	var events []seedWALPayload
	var offset int64
	var lastSeq uint64
	lines := bytes.SplitAfter(data, []byte("\n"))
	for idx, rawLine := range lines {
		if len(rawLine) == 0 {
			continue
		}
		isLast := idx == len(lines)-1
		trimmed := bytes.TrimSpace(rawLine)
		if len(trimmed) == 0 {
			offset += int64(len(rawLine))
			continue
		}
		hasNewline := rawLine[len(rawLine)-1] == '\n'

		var frame seedWALFrame
		if err := json.Unmarshal(trimmed, &frame); err != nil {
			if isLast && !hasNewline {
				return events, offset, lastSeq, true, nil
			}
			return nil, 0, 0, false, fmt.Errorf("%w: invalid json at offset %d: %v", ErrSeedWALTampered, offset, err)
		}
		if frame.Seq != lastSeq+1 || frame.Checksum != frameChecksum(frame.Seq, frame.Payload) {
			if isLast && !hasNewline {
				return events, offset, lastSeq, true, nil
			}
			return nil, 0, 0, false, fmt.Errorf("%w: seq/checksum mismatch at seq %d", ErrSeedWALTampered, frame.Seq)
		}
		var ev seedWALPayload
		if err := json.Unmarshal(frame.Payload, &ev); err != nil {
			return nil, 0, 0, false, fmt.Errorf("%w: invalid payload at seq %d: %v", ErrSeedWALTampered, frame.Seq, err)
		}
		events = append(events, ev)
		lastSeq = frame.Seq
		offset += int64(len(rawLine))
	}
	return events, offset, lastSeq, false, nil
}
