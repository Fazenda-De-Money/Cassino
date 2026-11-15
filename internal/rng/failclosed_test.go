package rng

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"io"
	"math"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

type failingReader struct{ err error }

func (f failingReader) Read([]byte) (int, error) { return 0, f.err }

func TestFailClosed_EntropyFailureRejectsWithoutStateMutation(t *testing.T) {
	cp := NewCryptoProvider()
	cp.entropy = failingReader{err: errors.New("simulated entropy failure")}

	if _, err := cp.CreateSeedPair("sess-entropy-fail", nil); err == nil {
		t.Fatal("CreateSeedPair deveria falhar fechado quando reader de entropia falha")
	}
	if len(cp.pairs) != 0 || len(cp.usedSeedHashes) != 0 {
		t.Fatalf("estado interno mutou após falha de entropia: pairs=%d", len(cp.pairs))
	}
}

func TestFailClosed_PersistenceFailurePreservesInMemoryState(t *testing.T) {
	walPath := filepath.Join(t.TempDir(), "seeds.wal.jsonl")
	wal, events, err := OpenSeedWALStore(walPath, true)
	if err != nil {
		t.Fatal(err)
	}
	cp, err := NewCryptoProviderWithStore(wal, events)
	if err != nil {
		t.Fatal(err)
	}
	commit, err := cp.CreateSeedPair("sess-wal-fail", nil)
	if err != nil {
		t.Fatal(err)
	}

	// Simula falha de persistência fechando o descritor do WAL.
	if err := wal.Close(); err != nil {
		t.Fatal(err)
	}
	if _, err := cp.AllocateRoundStream("sess-wal-fail", commit.SeedID); err == nil {
		t.Fatal("AllocateRoundStream deveria falhar fechado com SeedWALStore fechado")
	}
	got, err := cp.GetCommitment(commit.SeedID)
	if err != nil {
		t.Fatal(err)
	}
	if got.LastNonce != 0 {
		t.Fatalf("LastNonce não deveria avançar após falha no WAL; got=%d", got.LastNonce)
	}
	if _, _, err := cp.RotateSeed("sess-wal-fail", commit.SeedID, nil); err == nil {
		t.Fatal("RotateSeed deveria falhar fechado com SeedWALStore fechado")
	}
	gotAfter, _ := cp.GetCommitment(commit.SeedID)
	if gotAfter.State != SeedActive {
		t.Fatalf("estado da semente não deveria aposentar após falha de WAL; state=%s", gotAfter.State)
	}
}

func TestFailClosed_NonceExhaustionAndConflict(t *testing.T) {
	cp := NewCryptoProvider()
	commit, err := cp.CreateSeedPair("sess-nonce", nil)
	if err != nil {
		t.Fatal(err)
	}
	p := cp.pairs[commit.SeedID]
	p.mu.Lock()
	p.lastNonce = math.MaxUint64
	p.mu.Unlock()

	if _, err := cp.AllocateRoundStream("sess-nonce", commit.SeedID); !errors.Is(err, ErrNonceExhausted) {
		t.Fatalf("esperado ErrNonceExhausted, obtido %v", err)
	}
	if _, err := cp.ClaimSpecificNonce("sess-nonce", commit.SeedID, math.MaxUint64); !errors.Is(err, ErrNonceAlreadyUsed) {
		t.Fatalf("esperado ErrNonceAlreadyUsed, obtido %v", err)
	}
}

func TestFailClosed_EncryptedWALKeyValidationAndZeroization(t *testing.T) {
	dir := t.TempDir()
	zeroKey := make([]byte, 32)
	if _, _, err := OpenSeedWALStoreWithOptions(filepath.Join(dir, "weak.wal"), SeedWALOptions{
		SyncWAL:       true,
		EncryptionKey: zeroKey,
	}); !errors.Is(err, ErrSeedWALWeakKey) {
		t.Fatalf("chave totalmente zerada deveria retornar ErrSeedWALWeakKey, obtido %v", err)
	}

	key := make([]byte, 32)
	if _, err := io.ReadFull(rand.Reader, key); err != nil {
		t.Fatal(err)
	}
	encPath := filepath.Join(dir, "enc.wal.jsonl")
	wal, events, err := OpenSeedWALStoreWithOptions(encPath, SeedWALOptions{SyncWAL: true, EncryptionKey: key})
	if err != nil {
		t.Fatal(err)
	}
	cp, err := NewCryptoProviderWithStore(wal, events)
	if err != nil {
		t.Fatal(err)
	}
	commit, err := cp.CreateSeedPair("sess-enc", nil)
	if err != nil {
		t.Fatal(err)
	}
	rawSeed := cp.pairs[commit.SeedID].serverSeed
	rawHex := hex.EncodeToString(rawSeed)

	if err := wal.Close(); err != nil {
		t.Fatal(err)
	}

	rawRoot, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer rawRoot.Close()
	rawFile, err := rawRoot.ReadFile("enc.wal.jsonl")
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(rawFile), rawHex) {
		t.Fatal("plaintext server_seed vazou para SeedWALStore criptografado")
	}

	// Sem chave -> falha fechado
	if _, _, err := OpenSeedWALStoreWithOptions(encPath, SeedWALOptions{SyncWAL: true}); !errors.Is(err, ErrSeedWALKeyRequired) {
		t.Fatalf("esperado ErrSeedWALKeyRequired sem chave, obtido %v", err)
	}
	// Chave incorreta -> falha fechado
	wrongKey := append([]byte(nil), key...)
	wrongKey[0] ^= 0xFF
	if _, _, err := OpenSeedWALStoreWithOptions(encPath, SeedWALOptions{SyncWAL: true, EncryptionKey: wrongKey}); !errors.Is(err, ErrSeedWALDecryptFailed) {
		t.Fatalf("esperado ErrSeedWALDecryptFailed com chave incorreta, obtido %v", err)
	}
}
