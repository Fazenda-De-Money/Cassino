// Package detrng fornece um RNG determinístico EXCLUSIVO para testes automatizados,
// vetores de teste reproduzíveis e validação cruzada com o simulador.
// O runtime normal (internal/engine e cmd/engine-cli) nunca deve importar este pacote.
package detrng

import (
	"encoding/hex"
	"errors"
	"sync"

	"core-zero/internal/rng"
)

var (
	ErrNoSeedsConfigured = errors.New("detrng: no test seeds configured")
	ErrExhaustedSeeds    = errors.New("detrng: deterministic seed pool exhausted")
)

// NewDeterministicStream cria um HMACStream determinístico a partir de um serverSeed hex conhecido.
func NewDeterministicStream(serverSeedHex, clientSeed string, nonce uint64) (*rng.HMACStream, error) {
	raw, err := hex.DecodeString(serverSeedHex)
	if err != nil {
		return nil, err
	}
	return rng.NewHMACStream(raw, clientSeed, nonce)
}

// DeterministicProvider gerencia uma lista fixa de sementes de teste sem reutilização.
type DeterministicProvider struct {
	mu           sync.Mutex
	seeds        [][]byte
	seedHashes   map[string]struct{}
	cursorIdx    int
	currentNonce uint64
}

// NewDeterministicProvider cria um provedor de teste a partir de sementes hex de 32 bytes não duplicadas.
func NewDeterministicProvider(serverSeedsHex []string) (*DeterministicProvider, error) {
	if len(serverSeedsHex) == 0 {
		return nil, ErrNoSeedsConfigured
	}
	decoded := make([][]byte, 0, len(serverSeedsHex))
	seen := make(map[string]struct{}, len(serverSeedsHex))
	for _, s := range serverSeedsHex {
		b, err := hex.DecodeString(s)
		if err != nil || len(b) != 32 {
			return nil, rng.ErrInvalidSeedBytes
		}
		h := rng.HashServerSeed(b)
		if _, dup := seen[h]; dup {
			return nil, rng.ErrSeedAlreadyUsed
		}
		seen[h] = struct{}{}
		decoded = append(decoded, b)
	}
	return &DeterministicProvider{
		seeds:      decoded,
		seedHashes: seen,
	}, nil
}

// NextStream retorna o próximo stream determinístico para o clientSeed fornecido.
func (d *DeterministicProvider) NextStream(clientSeed string) (*rng.HMACStream, string, uint64, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.cursorIdx >= len(d.seeds) {
		return nil, "", 0, ErrExhaustedSeeds
	}
	d.currentNonce++
	seed := d.seeds[d.cursorIdx]
	stream, err := rng.NewHMACStream(seed, clientSeed, d.currentNonce)
	if err != nil {
		return nil, "", 0, err
	}
	return stream, rng.HashServerSeed(seed), d.currentNonce, nil
}

// RotateTestSeed avança para a próxima semente da lista e retorna a semente anterior revelada.
func (d *DeterministicProvider) RotateTestSeed() (string, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.cursorIdx >= len(d.seeds) {
		return "", ErrExhaustedSeeds
	}
	revealed := hex.EncodeToString(d.seeds[d.cursorIdx])
	d.cursorIdx++
	d.currentNonce = 0
	return revealed, nil
}
