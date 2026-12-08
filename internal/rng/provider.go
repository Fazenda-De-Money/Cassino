package rng

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"hash"
	"io"
	"math"
	"math/big"
	"strconv"
	"strings"
	"sync"
	"time"
)

const MaxClientSeedLen = 128

var (
	ErrInvalidBound        = errors.New("rng: bound must be >= 1")
	ErrSeedNotFound        = errors.New("rng: seed pair not found")
	ErrSeedRetired         = errors.New("rng: seed pair is retired/revealed and cannot draw")
	ErrSeedNotRevealed     = errors.New("rng: active server seed cannot be revealed before rotation")
	ErrSeedAlreadyUsed     = errors.New("rng: server seed hash already used")
	ErrSeedSessionMismatch = errors.New("rng: seed pair does not belong to session")
	ErrClientSeedTooLong   = errors.New("rng: client seed exceeds MaxClientSeedLen")
	ErrNonceAlreadyUsed    = errors.New("rng: nonce already consumed for this seed pair")
	ErrNonceExhausted      = errors.New("rng: nonce space exhausted")
	ErrNonceNotAllocated   = errors.New("rng: nonce was never allocated for this seed pair")
	ErrInvalidSeedBytes    = errors.New("rng: server seed must be 32 bytes (64 hex chars)")
)

// DrawRecord registra cada sorteio consumido por um modelo matemático em ordem estrita (RTS 7B).
type DrawRecord struct {
	Index      int    `json:"index"`
	Bound      uint64 `json:"bound"`
	Value      uint64 `json:"value"`
	Cursor     uint32 `json:"cursor"`
	ChunkIndex uint8  `json:"chunk_index"`
	Rejections uint32 `json:"rejections"`
}

// Stream fornece inteiros uniformes sem modulo bias e mantém o rastro auditável dos sorteios.
type Stream interface {
	Uint64n(bound uint64) (uint64, error)
	Draws() []DrawRecord
}

// SeedState representa o ciclo de vida de uma semente do servidor.
type SeedState string

const (
	SeedActive   SeedState = "ACTIVE"
	SeedRevealed SeedState = "REVEALED"
)

// SeedCommitment expõe apenas dados públicos do compromisso (nunca o plaintext ativo).
type SeedCommitment struct {
	SeedID           string    `json:"seed_id"`
	SessionID        string    `json:"session_id"`
	ServerSeedHash   string    `json:"server_seed_hash"`
	ClientSeed       string    `json:"client_seed"`
	ClientSeedSource string    `json:"client_seed_source"`
	State            SeedState `json:"state"`
	LastNonce        uint64    `json:"last_nonce"`
	CreatedAtUTC     string    `json:"created_at_utc"`
	RevealedAtUTC    string    `json:"revealed_at_utc,omitempty"`
}

// SeedAllocation contém o compromisso público, o nonce único e o stream da rodada.
type SeedAllocation struct {
	SeedID         string
	SessionID      string
	ServerSeedHash string
	ClientSeed     string
	Nonce          uint64
	Stream         Stream
}

// HMACStream deriva inteiros uniformes a partir de HMAC-SHA256(serverSeed, clientSeed:nonce:cursor)
// com rejection sampling exato em espaço uint64 para eliminar modulo bias.
type HMACStream struct {
	serverSeed [32]byte
	clientSeed string
	nonce      uint64
	cursor     uint32
	chunkIdx   uint8
	block      [4]uint64
	blockReady bool
	draws      []DrawRecord
	drawsBuf   [4]DrawRecord
	msgBuf     [256]byte
	sumBuf     [sha256.Size]byte
	macPool    *sync.Pool
}

// NewHMACStream cria um stream auditável e reproduzível para verificação ou alocação de rodada.
func NewHMACStream(serverSeed []byte, clientSeed string, nonce uint64) (*HMACStream, error) {
	return newHMACStream(serverSeed, clientSeed, nonce, nil)
}

func newHMACStream(serverSeed []byte, clientSeed string, nonce uint64, macPool *sync.Pool) (*HMACStream, error) {
	if len(serverSeed) != 32 {
		return nil, ErrInvalidSeedBytes
	}
	if len(clientSeed) > MaxClientSeedLen {
		return nil, ErrClientSeedTooLong
	}
	s := &HMACStream{
		clientSeed: clientSeed,
		nonce:      nonce,
		macPool:    macPool,
	}
	copy(s.serverSeed[:], serverSeed)
	s.draws = s.drawsBuf[:0]
	return s, nil
}

func (s *HMACStream) refillBlock() {
	msg := append(s.msgBuf[:0], s.clientSeed...)
	msg = append(msg, ':')
	msg = strconv.AppendUint(msg, s.nonce, 10)
	msg = append(msg, ':')
	msg = strconv.AppendUint(msg, uint64(s.cursor), 10)

	var mac hash.Hash
	if s.macPool != nil {
		mac = s.macPool.Get().(hash.Hash)
		mac.Reset()
	} else {
		mac = hmac.New(sha256.New, s.serverSeed[:])
	}
	_, _ = mac.Write(msg)
	sum := mac.Sum(s.sumBuf[:0])
	if s.macPool != nil {
		s.macPool.Put(mac)
	}
	for i := 0; i < 4; i++ {
		s.block[i] = binary.BigEndian.Uint64(sum[i*8 : (i+1)*8])
	}
	s.chunkIdx = 0
	s.blockReady = true
}

func (s *HMACStream) nextUint64() (uint64, uint32, uint8) {
	if !s.blockReady || s.chunkIdx >= 4 {
		if s.blockReady {
			s.cursor++
		}
		s.refillBlock()
	}
	cur := s.cursor
	idx := s.chunkIdx
	val := s.block[idx]
	s.chunkIdx++
	return val, cur, idx
}

// Uint64n retorna um inteiro uniforme em [0, bound) usando rejection sampling exato em 64 bits.
func (s *HMACStream) Uint64n(bound uint64) (uint64, error) {
	if bound == 0 {
		return 0, ErrInvalidBound
	}
	if bound == 1 {
		rec := DrawRecord{
			Index: len(s.draws),
			Bound: 1,
			Value: 0,
		}
		s.draws = append(s.draws, rec)
		return 0, nil
	}

	// threshold = (2^64) mod bound = (-bound) mod bound em aritmética uint64.
	threshold := (0 - bound) % bound
	var rejections uint32
	for {
		candidate, cur, idx := s.nextUint64()
		if candidate < threshold {
			rejections++
			continue
		}
		val := candidate % bound
		s.draws = append(s.draws, DrawRecord{
			Index:      len(s.draws),
			Bound:      bound,
			Value:      val,
			Cursor:     cur,
			ChunkIndex: idx,
			Rejections: rejections,
		})
		return val, nil
	}
}

// Draws retorna cópia defensiva dos sorteios consumidos em ordem.
func (s *HMACStream) Draws() []DrawRecord {
	out := make([]DrawRecord, len(s.draws))
	copy(out, s.draws)
	return out
}

// DirectCryptoUint64n sorteia diretamente via crypto/rand.Int (rejection sampling nativo Go).
func DirectCryptoUint64n(bound uint64) (uint64, error) {
	if bound == 0 {
		return 0, ErrInvalidBound
	}
	n, err := rand.Int(rand.Reader, new(big.Int).SetUint64(bound))
	if err != nil {
		return 0, err
	}
	return n.Uint64(), nil
}

// CryptoBytes lê exatamente n bytes de entropia criptográfica de crypto/rand.Reader.
func CryptoBytes(n int) ([]byte, error) {
	if n <= 0 {
		return nil, errors.New("rng: byte count must be > 0")
	}
	buf := make([]byte, n)
	if _, err := io.ReadFull(rand.Reader, buf); err != nil {
		return nil, fmt.Errorf("rng: crypto/rand read failed: %w", err)
	}
	return buf, nil
}

// HashServerSeed calcula o SHA-256 hex do server seed (commitment público).
func HashServerSeed(serverSeed []byte) string {
	sum := sha256.Sum256(serverSeed)
	return hex.EncodeToString(sum[:])
}

// RejectionSampleUint8 demonstra rejection sampling em espaço pequeno de 8 bits [0, 256) para eliminar modulo bias.
func RejectionSampleUint8(nextByte func() (byte, error), bound uint8) (uint8, int, error) {
	if bound == 0 {
		return 0, 0, ErrInvalidBound
	}
	// 256 % bound em uint16 para não dar overflow em 256.
	rem := 256 % uint16(bound)
	if rem >= 256 {
		return 0, 0, ErrInvalidBound
	}
	threshold := uint8(rem)
	rejections := 0
	for {
		v, err := nextByte()
		if err != nil {
			return 0, rejections, err
		}
		if v < threshold {
			rejections++
			continue
		}
		return v % bound, rejections, nil
	}
}

type seedPair struct {
	mu               sync.Mutex
	seedID           string
	sessionID        string
	serverSeed       []byte
	serverSeedHash   string
	clientSeed       string
	clientSeedSource string
	state            SeedState
	lastNonce        uint64
	usedNonces       map[uint64]struct{}
	createdAtUTC     string
	revealedAtUTC    string
	macPool          *sync.Pool
}

func newSeedMACPool(serverSeed []byte) *sync.Pool {
	seedCopy := append([]byte(nil), serverSeed...)
	return &sync.Pool{
		New: func() any {
			return hmac.New(sha256.New, seedCopy)
		},
	}
}

func (p *seedPair) commitmentLocked() SeedCommitment {
	return SeedCommitment{
		SeedID:           p.seedID,
		SessionID:        p.sessionID,
		ServerSeedHash:   p.serverSeedHash,
		ClientSeed:       p.clientSeed,
		ClientSeedSource: p.clientSeedSource,
		State:            p.state,
		LastNonce:        p.lastNonce,
		CreatedAtUTC:     p.createdAtUTC,
		RevealedAtUTC:    p.revealedAtUTC,
	}
}

// CryptoProvider gerencia o ciclo de vida das sementes criptográficas em produção.
// Não expõe nenhum método para injetar sementes fixas ou de teste.
type CryptoProvider struct {
	mu             sync.RWMutex
	pairs          map[string]*seedPair
	usedSeedHashes map[string]struct{}
	wal            *SeedWALStore
	entropy        io.Reader
}

func (cp *CryptoProvider) readEntropy(n int) ([]byte, error) {
	if n <= 0 {
		return nil, errors.New("rng: byte count must be > 0")
	}
	src := cp.entropy
	if src == nil {
		src = rand.Reader
	}
	buf := make([]byte, n)
	if _, err := io.ReadFull(src, buf); err != nil {
		return nil, fmt.Errorf("rng: crypto entropy read failed: %w", err)
	}
	return buf, nil
}

// NewCryptoProvider instancia o provedor criptográfico em memória apoiado em crypto/rand.
func NewCryptoProvider() *CryptoProvider {
	return &CryptoProvider{
		pairs:          make(map[string]*seedPair),
		usedSeedHashes: make(map[string]struct{}),
	}
}

// NewCryptoProviderWithStore instancia o provedor recarregando seeds e nonces do WAL local.
func NewCryptoProviderWithStore(wal *SeedWALStore, events []seedWALPayload) (*CryptoProvider, error) {
	cp := NewCryptoProvider()
	cp.wal = wal
	for _, ev := range events {
		switch ev.Type {
		case walSeedCreated:
			rawSeed, err := hex.DecodeString(ev.ServerSeedHex)
			if err != nil || len(rawSeed) != 32 {
				return nil, fmt.Errorf("%w: invalid seed hex for %s", ErrSeedWALTampered, ev.SeedID)
			}
			if HashServerSeed(rawSeed) != ev.ServerSeedHash {
				return nil, fmt.Errorf("%w: seed hash mismatch for %s", ErrSeedWALTampered, ev.SeedID)
			}
			cp.usedSeedHashes[ev.ServerSeedHash] = struct{}{}
			cp.pairs[ev.SeedID] = &seedPair{
				seedID:           ev.SeedID,
				sessionID:        ev.SessionID,
				serverSeed:       rawSeed,
				serverSeedHash:   ev.ServerSeedHash,
				clientSeed:       ev.ClientSeed,
				clientSeedSource: ev.ClientSeedSource,
				state:            SeedActive,
				lastNonce:        0,
				usedNonces:       make(map[uint64]struct{}),
				createdAtUTC:     ev.TimestampUTC,
				macPool:          newSeedMACPool(rawSeed),
			}
			if ev.Nonce > 0 {
				cp.pairs[ev.SeedID].lastNonce = ev.Nonce
			}
		case walNonceAllocated:
			p, ok := cp.pairs[ev.SeedID]
			if !ok {
				return nil, fmt.Errorf("%w: nonce event for unknown seed %s", ErrSeedWALTampered, ev.SeedID)
			}
			p.usedNonces[ev.Nonce] = struct{}{}
			if ev.Nonce > p.lastNonce {
				p.lastNonce = ev.Nonce
			}
		case walSeedRotated:
			p, ok := cp.pairs[ev.SeedID]
			if !ok {
				return nil, fmt.Errorf("%w: rotate event for unknown seed %s", ErrSeedWALTampered, ev.SeedID)
			}
			p.state = SeedRevealed
			p.revealedAtUTC = ev.TimestampUTC
		}
	}
	return cp, nil
}

// CreateSeedPair cria um par de sementes ativo com entropia de 256 bits via crypto/rand.
// Se clientSeed == nil, gera um clientSeed aleatório ("system-default"); se *clientSeed == "", respeita vazio ("player").
func (cp *CryptoProvider) CreateSeedPair(sessionID string, clientSeed *string) (SeedCommitment, error) {
	if strings.TrimSpace(sessionID) == "" || strings.TrimSpace(sessionID) != sessionID {
		return SeedCommitment{}, errors.New("rng: valid sessionID is required")
	}
	if clientSeed != nil && len(*clientSeed) > MaxClientSeedLen {
		return SeedCommitment{}, ErrClientSeedTooLong
	}
	serverSeed, err := cp.readEntropy(32)
	if err != nil {
		return SeedCommitment{}, err
	}
	seedHash := HashServerSeed(serverSeed)

	idBytes, err := cp.readEntropy(16)
	if err != nil {
		return SeedCommitment{}, err
	}
	seedID := "seed_" + hex.EncodeToString(idBytes)

	var resolvedClientSeed string
	var source string
	if clientSeed == nil {
		csBytes, err := cp.readEntropy(16)
		if err != nil {
			return SeedCommitment{}, err
		}
		resolvedClientSeed = hex.EncodeToString(csBytes)
		source = "system-default"
	} else {
		resolvedClientSeed = *clientSeed
		source = "player"
	}

	now := time.Now().UTC().Format(time.RFC3339Nano)
	pair := &seedPair{
		seedID:           seedID,
		sessionID:        sessionID,
		serverSeed:       serverSeed,
		serverSeedHash:   seedHash,
		clientSeed:       resolvedClientSeed,
		clientSeedSource: source,
		state:            SeedActive,
		lastNonce:        0,
		usedNonces:       make(map[uint64]struct{}),
		createdAtUTC:     now,
		macPool:          newSeedMACPool(serverSeed),
	}

	cp.mu.Lock()
	defer cp.mu.Unlock()
	if _, exists := cp.usedSeedHashes[seedHash]; exists {
		return SeedCommitment{}, ErrSeedAlreadyUsed
	}
	if cp.wal != nil {
		if err := cp.wal.appendEvent(seedWALPayload{
			Type:             walSeedCreated,
			SeedID:           seedID,
			SessionID:        sessionID,
			ServerSeedHex:    hex.EncodeToString(serverSeed),
			ServerSeedHash:   seedHash,
			ClientSeed:       resolvedClientSeed,
			ClientSeedSource: source,
			TimestampUTC:     now,
		}); err != nil {
			return SeedCommitment{}, err
		}
	}
	cp.usedSeedHashes[seedHash] = struct{}{}
	cp.pairs[seedID] = pair
	return pair.commitmentLocked(), nil
}

func (cp *CryptoProvider) getPair(seedID string) (*seedPair, error) {
	cp.mu.RLock()
	p, ok := cp.pairs[seedID]
	cp.mu.RUnlock()
	if !ok {
		return nil, ErrSeedNotFound
	}
	return p, nil
}

// ValidateActiveSeedForSession garante que a semente existe, pertence à sessão e está ativa antes de reservar fundos.
func (cp *CryptoProvider) ValidateActiveSeedForSession(sessionID, seedID string) error {
	p, err := cp.getPair(seedID)
	if err != nil {
		return err
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.sessionID != sessionID {
		return ErrSeedSessionMismatch
	}
	if p.state != SeedActive {
		return ErrSeedRetired
	}
	return nil
}

// AllocateRoundStream aloca atomicamente o próximo nonce único para a sessão dona da semente e retorna o stream HMAC-SHA256.
func (cp *CryptoProvider) AllocateRoundStream(sessionID, seedID string) (*SeedAllocation, error) {
	p, err := cp.getPair(seedID)
	if err != nil {
		return nil, err
	}
	p.mu.Lock()
	defer p.mu.Unlock()

	if p.sessionID != sessionID {
		return nil, ErrSeedSessionMismatch
	}
	if p.state != SeedActive {
		return nil, ErrSeedRetired
	}
	if p.lastNonce == math.MaxUint64 {
		return nil, ErrNonceExhausted
	}
	nonce := p.lastNonce + 1
	if _, dup := p.usedNonces[nonce]; dup {
		return nil, ErrNonceAlreadyUsed
	}
	if cp.wal != nil {
		if err := cp.wal.appendEvent(seedWALPayload{
			Type:         walNonceAllocated,
			SeedID:       p.seedID,
			SessionID:    p.sessionID,
			Nonce:        nonce,
			TimestampUTC: time.Now().UTC().Format(time.RFC3339Nano),
		}); err != nil {
			return nil, err
		}
	}
	p.usedNonces[nonce] = struct{}{}
	p.lastNonce = nonce

	stream, err := newHMACStream(p.serverSeed, p.clientSeed, nonce, p.macPool)
	if err != nil {
		return nil, err
	}
	return &SeedAllocation{
		SeedID:         p.seedID,
		SessionID:      p.sessionID,
		ServerSeedHash: p.serverSeedHash,
		ClientSeed:     p.clientSeed,
		Nonce:          nonce,
		Stream:         stream,
	}, nil
}

// ClaimSpecificNonce valida e reivindica explicitamente um nonce futuro pertencente à sessão dona.
func (cp *CryptoProvider) ClaimSpecificNonce(sessionID, seedID string, nonce uint64) (*SeedAllocation, error) {
	p, err := cp.getPair(seedID)
	if err != nil {
		return nil, err
	}
	p.mu.Lock()
	defer p.mu.Unlock()

	if p.sessionID != sessionID {
		return nil, ErrSeedSessionMismatch
	}
	if p.state != SeedActive {
		return nil, ErrSeedRetired
	}
	if nonce == 0 || nonce <= p.lastNonce {
		return nil, ErrNonceAlreadyUsed
	}
	if _, dup := p.usedNonces[nonce]; dup {
		return nil, ErrNonceAlreadyUsed
	}
	if cp.wal != nil {
		if err := cp.wal.appendEvent(seedWALPayload{
			Type:         walNonceAllocated,
			SeedID:       p.seedID,
			SessionID:    p.sessionID,
			Nonce:        nonce,
			TimestampUTC: time.Now().UTC().Format(time.RFC3339Nano),
		}); err != nil {
			return nil, err
		}
	}
	p.usedNonces[nonce] = struct{}{}
	p.lastNonce = nonce

	stream, err := newHMACStream(p.serverSeed, p.clientSeed, nonce, p.macPool)
	if err != nil {
		return nil, err
	}
	return &SeedAllocation{
		SeedID:         p.seedID,
		SessionID:      p.sessionID,
		ServerSeedHash: p.serverSeedHash,
		ClientSeed:     p.clientSeed,
		Nonce:          nonce,
		Stream:         stream,
	}, nil
}

// ReplayAllocatedStream reconstrói o stream HMAC-SHA256 de um nonce JÁ alocado pela sessão dona da semente.
// Uso interno do motor para finalizar rodadas com decisão diferida (crash): não consome nonce, não altera
// estado e nunca alcança nonces futuros, então só repete sorteios já comprometidos (mesmo nonce = mesmos valores).
func (cp *CryptoProvider) ReplayAllocatedStream(sessionID, seedID string, nonce uint64) (*SeedAllocation, error) {
	p, err := cp.getPair(seedID)
	if err != nil {
		return nil, err
	}
	p.mu.Lock()
	defer p.mu.Unlock()

	if p.sessionID != sessionID {
		return nil, ErrSeedSessionMismatch
	}
	if nonce == 0 || nonce > p.lastNonce {
		return nil, ErrNonceNotAllocated
	}
	stream, err := newHMACStream(p.serverSeed, p.clientSeed, nonce, p.macPool)
	if err != nil {
		return nil, err
	}
	return &SeedAllocation{
		SeedID:         p.seedID,
		SessionID:      p.sessionID,
		ServerSeedHash: p.serverSeedHash,
		ClientSeed:     p.clientSeed,
		Nonce:          nonce,
		Stream:         stream,
	}, nil
}

// RotateSeed aposenta e revela a semente atual para a sessão proprietária, criando um novo par ativo.
func (cp *CryptoProvider) RotateSeed(sessionID, seedID string, nextClientSeed *string) (string, SeedCommitment, error) {
	if nextClientSeed != nil && len(*nextClientSeed) > MaxClientSeedLen {
		return "", SeedCommitment{}, ErrClientSeedTooLong
	}
	p, err := cp.getPair(seedID)
	if err != nil {
		return "", SeedCommitment{}, err
	}
	p.mu.Lock()
	if p.sessionID != sessionID {
		p.mu.Unlock()
		return "", SeedCommitment{}, ErrSeedSessionMismatch
	}
	if p.state != SeedActive {
		p.mu.Unlock()
		return "", SeedCommitment{}, ErrSeedRetired
	}
	rotatedAt := time.Now().UTC().Format(time.RFC3339Nano)
	if cp.wal != nil {
		if err := cp.wal.appendEvent(seedWALPayload{
			Type:         walSeedRotated,
			SeedID:       p.seedID,
			SessionID:    p.sessionID,
			TimestampUTC: rotatedAt,
		}); err != nil {
			p.mu.Unlock()
			return "", SeedCommitment{}, err
		}
	}
	p.state = SeedRevealed
	p.revealedAtUTC = rotatedAt
	revealedHex := hex.EncodeToString(p.serverSeed)
	fallbackClientSeed := p.clientSeed
	if nextClientSeed == nil && p.clientSeedSource == "player" {
		nextClientSeed = &fallbackClientSeed
	}
	p.mu.Unlock()

	newCommitment, err := cp.CreateSeedPair(sessionID, nextClientSeed)
	if err != nil {
		return "", SeedCommitment{}, err
	}
	return revealedHex, newCommitment, nil
}

// GetCommitment retorna o estado e o hash público da semente (nunca o plaintext).
func (cp *CryptoProvider) GetCommitment(seedID string) (SeedCommitment, error) {
	p, err := cp.getPair(seedID)
	if err != nil {
		return SeedCommitment{}, err
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.commitmentLocked(), nil
}

// GetRevealedServerSeed retorna o serverSeed em hex somente após rotação/revelação.
func (cp *CryptoProvider) GetRevealedServerSeed(seedID string) (string, error) {
	p, err := cp.getPair(seedID)
	if err != nil {
		return "", err
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.state != SeedRevealed {
		return "", ErrSeedNotRevealed
	}
	return hex.EncodeToString(p.serverSeed), nil
}

// WALHealthCheck valida se o SeedWALStore anexado está saudável.
func (cp *CryptoProvider) WALHealthCheck() error {
	if cp.wal == nil {
		return nil
	}
	return cp.wal.HealthCheck()
}

// CompactWAL reescreve atomicamente o WAL de sementes preservando monotonicidade de nonces e estado revelado.
func (cp *CryptoProvider) CompactWAL() error {
	if cp.wal == nil {
		return nil
	}
	cp.mu.RLock()
	snaps := make([]seedWALPayload, 0, len(cp.pairs)*2)
	for _, p := range cp.pairs {
		p.mu.Lock()
		snaps = append(snaps, seedWALPayload{
			Type:             walSeedCreated,
			SeedID:           p.seedID,
			SessionID:        p.sessionID,
			ServerSeedHex:    hex.EncodeToString(p.serverSeed),
			ServerSeedHash:   p.serverSeedHash,
			ClientSeed:       p.clientSeed,
			ClientSeedSource: p.clientSeedSource,
			Nonce:            p.lastNonce,
			TimestampUTC:     p.createdAtUTC,
		})
		if p.state == SeedRevealed {
			snaps = append(snaps, seedWALPayload{
				Type:         walSeedRotated,
				SeedID:       p.seedID,
				SessionID:    p.sessionID,
				TimestampUTC: p.revealedAtUTC,
			})
		}
		p.mu.Unlock()
	}
	cp.mu.RUnlock()
	return cp.wal.Compact(snaps)
}
