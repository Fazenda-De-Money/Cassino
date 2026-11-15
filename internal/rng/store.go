package rng

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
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
)

var (
	ErrSeedWALTampered      = errors.New("rng: seed WAL checksum mismatch or mid-file corruption")
	ErrSeedWALSymlink       = errors.New("rng: seed WAL path or temp file cannot be a symlink")
	ErrSeedWALInvalidKey    = errors.New("rng: encryption key must be 32 bytes (AES-256-GCM)")
	ErrSeedWALWeakKey       = errors.New("rng: encryption key cannot be all-zero")
	ErrSeedWALKeyRequired   = errors.New("rng: encrypted seed WAL requires decryption key")
	ErrSeedWALDecryptFailed = errors.New("rng: failed to decrypt seed WAL record")
)

type seedWALEventType string

const (
	walSeedCreated    seedWALEventType = "SEED_CREATED"
	walNonceAllocated seedWALEventType = "NONCE_ALLOCATED"
	walSeedRotated    seedWALEventType = "SEED_ROTATED"
)

type seedWALPayload struct {
	Type                seedWALEventType `json:"type"`
	SeedID              string           `json:"seed_id"`
	SessionID           string           `json:"session_id,omitempty"`
	ServerSeedHex       string           `json:"server_seed_hex,omitempty"`
	EncryptedServerSeed string           `json:"encrypted_server_seed,omitempty"`
	ServerSeedHash      string           `json:"server_seed_hash,omitempty"`
	ClientSeed          string           `json:"client_seed,omitempty"`
	ClientSeedSource    string           `json:"client_seed_source,omitempty"`
	Nonce               uint64           `json:"nonce,omitempty"`
	TimestampUTC        string           `json:"timestamp_utc"`
}

type seedWALFrame struct {
	Seq      uint64          `json:"seq"`
	Checksum string          `json:"checksum"`
	Payload  json.RawMessage `json:"payload"`
}

// SeedWALOptions configura durabilidade e criptografia em repouso do SeedWALStore.
type SeedWALOptions struct {
	SyncWAL       bool
	EncryptionKey []byte
}

// SeedWALStore persiste ciclo de vida de sementes e nonces com fsync, 0600, anti-symlink e AES-256-GCM opcional.
type SeedWALStore struct {
	mu      sync.Mutex
	path    string
	file    *os.File
	nextSeq uint64
	syncWAL bool
	encKey  []byte
}

// OpenSeedWALStore abre ou cria o WAL de sementes (0600) e carrega eventos íntegros para o CryptoProvider.
func OpenSeedWALStore(path string, syncWAL bool) (*SeedWALStore, []seedWALPayload, error) {
	return OpenSeedWALStoreWithOptions(path, SeedWALOptions{SyncWAL: syncWAL})
}

// OpenSeedWALStoreWithOptions abre o SeedWALStore com criptografia opcional em repouso (AES-256-GCM).
func OpenSeedWALStoreWithOptions(path string, opts SeedWALOptions) (*SeedWALStore, []seedWALPayload, error) {
	if strings.TrimSpace(path) == "" {
		return nil, nil, errors.New("rng: seed WAL path is required")
	}
	var keyCopy []byte
	if len(opts.EncryptionKey) > 0 {
		if len(opts.EncryptionKey) != 32 {
			return nil, nil, ErrSeedWALInvalidKey
		}
		if isAllZeroKey(opts.EncryptionKey) {
			return nil, nil, ErrSeedWALWeakKey
		}
		keyCopy = append([]byte(nil), opts.EncryptionKey...)
	}

	cleanPath := filepath.Clean(path)
	dir := filepath.Dir(cleanPath)
	base := filepath.Base(cleanPath)
	if err := prepareSecureWALDirAndFile(dir, cleanPath); err != nil {
		return nil, nil, err
	}

	root, err := os.OpenRoot(dir)
	if err != nil {
		return nil, nil, err
	}
	defer root.Close()

	events, validOffset, lastSeq, truncatedTail, err := readSeedWAL(root, base, keyCopy)
	if err != nil {
		return nil, nil, err
	}
	if truncatedTail {
		if err := os.Truncate(cleanPath, validOffset); err != nil {
			return nil, nil, err
		}
		_ = syncDir(dir)
	}

	_, existedBefore := os.Stat(cleanPath)
	f, err := root.OpenFile(base, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o600)
	if err != nil {
		return nil, nil, err
	}
	_ = os.Chmod(cleanPath, 0o600)
	if os.IsNotExist(existedBefore) && opts.SyncWAL {
		_ = f.Sync()
		_ = syncDir(dir)
	}

	return &SeedWALStore{
		path:    cleanPath,
		file:    f,
		nextSeq: lastSeq,
		syncWAL: opts.SyncWAL,
		encKey:  keyCopy,
	}, events, nil
}

func prepareSecureWALDirAndFile(dir, cleanPath string) error {
	if info, err := os.Lstat(dir); err == nil {
		if info.Mode()&os.ModeSymlink != 0 {
			return fmt.Errorf("%w: directory %s", ErrSeedWALSymlink, dir)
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
			return fmt.Errorf("%w: %s", ErrSeedWALSymlink, cleanPath)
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
			return fmt.Errorf("%w: %s", ErrSeedWALSymlink, tmpPath)
		}
		if err := os.Remove(tmpPath); err != nil && !errors.Is(err, os.ErrNotExist) {
			return err
		}
	}
	return nil
}

func syncDir(dir string) error {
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

// HealthCheck confirma que o descritor ativo do SeedWALStore está aberto e utilizável.
func (s *SeedWALStore) HealthCheck() error {
	if s == nil {
		return nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.file == nil {
		return errors.New("rng: seed WAL store closed")
	}
	return nil
}

// Close fecha o arquivo WAL e zera a chave em memória.
func (s *SeedWALStore) Close() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if len(s.encKey) > 0 {
		clear(s.encKey)
		s.encKey = nil
	}
	if s.file != nil {
		err := s.file.Close()
		s.file = nil
		return err
	}
	return nil
}

func isAllZeroKey(k []byte) bool {
	var acc byte
	for _, b := range k {
		acc |= b
	}
	return acc == 0
}

func frameChecksum(seq uint64, payload []byte) string {
	h := sha256.New()
	var buf [32]byte
	hdr := strconv.AppendUint(buf[:0], seq, 10)
	hdr = append(hdr, '|')
	_, _ = h.Write(hdr)
	_, _ = h.Write(payload)
	var sumBuf [sha256.Size]byte
	sum := h.Sum(sumBuf[:0])
	var hexOut [64]byte
	hex.Encode(hexOut[:], sum)
	return string(hexOut[:])
}

func encryptSeedAAD(ev seedWALPayload) []byte {
	return []byte(ev.SeedID + "|" + ev.SessionID + "|" + ev.ServerSeedHash)
}

func sealSeedPayload(ev seedWALPayload, key []byte) (seedWALPayload, error) {
	if len(key) == 0 || ev.ServerSeedHex == "" {
		return ev, nil
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return ev, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return ev, err
	}
	nonce, err := CryptoBytes(gcm.NonceSize())
	if err != nil {
		return ev, err
	}
	ct := gcm.Seal(nil, nonce, []byte(ev.ServerSeedHex), encryptSeedAAD(ev))
	ev.EncryptedServerSeed = "enc:v1:" + hex.EncodeToString(nonce) + ":" + hex.EncodeToString(ct)
	ev.ServerSeedHex = ""
	return ev, nil
}

func openSeedPayload(ev seedWALPayload, key []byte) (seedWALPayload, error) {
	if ev.EncryptedServerSeed == "" {
		return ev, nil
	}
	if len(key) != 32 {
		return ev, ErrSeedWALKeyRequired
	}
	parts := strings.Split(ev.EncryptedServerSeed, ":")
	if len(parts) != 4 || parts[0] != "enc" || parts[1] != "v1" {
		return ev, ErrSeedWALDecryptFailed
	}
	nonce, err1 := hex.DecodeString(parts[2])
	ct, err2 := hex.DecodeString(parts[3])
	if err1 != nil || err2 != nil {
		return ev, ErrSeedWALDecryptFailed
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return ev, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return ev, err
	}
	if len(nonce) != gcm.NonceSize() {
		return ev, ErrSeedWALDecryptFailed
	}
	pt, err := gcm.Open(nil, nonce, ct, encryptSeedAAD(ev))
	if err != nil {
		return ev, fmt.Errorf("%w: %v", ErrSeedWALDecryptFailed, err)
	}
	ev.ServerSeedHex = string(pt)
	ev.EncryptedServerSeed = ""
	return ev, nil
}

func (s *SeedWALStore) appendEvent(ev seedWALPayload) error {
	sealed, err := sealSeedPayload(ev, s.encKey)
	if err != nil {
		return err
	}
	rawPayload, err := json.Marshal(sealed)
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

// Compact reescreve atomicamente o SeedWAL com snapshots consolidados mantendo fsync e rename atômico.
func (s *SeedWALStore) Compact(snapshots []seedWALPayload) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.file == nil {
		return errors.New("rng: seed WAL store closed")
	}

	dir := filepath.Dir(s.path)
	base := filepath.Base(s.path)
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
	for _, ev := range snapshots {
		sealed, err := sealSeedPayload(ev, s.encKey)
		if err != nil {
			_ = tmp.Close()
			_ = root.Remove(tmpName)
			return err
		}
		rawPayload, err := json.Marshal(sealed)
		if err != nil {
			_ = tmp.Close()
			_ = root.Remove(tmpName)
			return err
		}
		seq++
		line, err := json.Marshal(seedWALFrame{
			Seq:      seq,
			Checksum: frameChecksum(seq, rawPayload),
			Payload:  rawPayload,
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

	if err := s.file.Close(); err != nil {
		_ = root.Remove(tmpName)
		return err
	}
	s.file = nil

	if err := root.Rename(tmpName, base); err != nil {
		_ = root.Remove(tmpName)
		if reopened, rErr := root.OpenFile(base, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o600); rErr == nil {
			s.file = reopened
		}
		return err
	}
	_ = syncDir(dir)

	reopened, err := root.OpenFile(base, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o600)
	if err != nil {
		return err
	}
	s.file = reopened
	s.nextSeq = seq
	return nil
}

func readSeedWAL(root *os.Root, base string, key []byte) ([]seedWALPayload, int64, uint64, bool, error) {
	data, err := root.ReadFile(base)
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
		opened, err := openSeedPayload(ev, key)
		if err != nil {
			return nil, 0, 0, false, err
		}
		events = append(events, opened)
		lastSeq = frame.Seq
		offset += int64(len(rawLine))
	}
	return events, offset, lastSeq, false, nil
}
