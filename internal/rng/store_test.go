package rng_test

import (
	"errors"
	"os"
	"path/filepath"
	"testing"

	"core-zero/internal/rng"
)

func TestSeedWALStore_RestartNonceSurvivalAndTornTail(t *testing.T) {
	walPath := filepath.Join(t.TempDir(), "seeds.wal.jsonl")

	store1, ev1, err := rng.OpenSeedWALStore(walPath, true)
	if err != nil {
		t.Fatal(err)
	}
	cp1, err := rng.NewCryptoProviderWithStore(store1, ev1)
	if err != nil {
		t.Fatal(err)
	}

	commit, err := cp1.CreateSeedPair("sess-wal", nil)
	if err != nil {
		t.Fatal(err)
	}
	a1, err := cp1.AllocateRoundStream("sess-wal", commit.SeedID)
	if err != nil || a1.Nonce != 1 {
		t.Fatalf("expected nonce 1, got %+v err=%v", a1, err)
	}
	a2, err := cp1.AllocateRoundStream("sess-wal", commit.SeedID)
	if err != nil || a2.Nonce != 2 {
		t.Fatalf("expected nonce 2, got %+v err=%v", a2, err)
	}
	_ = store1.Close()

	// Simula torn tail (linha truncada sem newline no EOF após queda de energia)
	f, err := os.OpenFile(walPath, os.O_WRONLY|os.O_APPEND, 0o600)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = f.WriteString(`{"seq":99,"checksum":"bad","payload":{"type":"NONCE`)
	_ = f.Close()

	store2, ev2, err := rng.OpenSeedWALStore(walPath, true)
	if err != nil {
		t.Fatalf("expected torn tail recovery, got %v", err)
	}
	defer store2.Close()

	cp2, err := rng.NewCryptoProviderWithStore(store2, ev2)
	if err != nil {
		t.Fatal(err)
	}
	// Próximo nonce DEVE continuar monotonicamente em 3 (nunca repetir 1 ou 2)
	a3, err := cp2.AllocateRoundStream("sess-wal", commit.SeedID)
	if err != nil || a3.Nonce != 3 {
		t.Fatalf("expected nonce 3 after restart, got %+v err=%v", a3, err)
	}
	if _, err := cp2.ClaimSpecificNonce("sess-wal", commit.SeedID, 2); !errors.Is(err, rng.ErrNonceAlreadyUsed) {
		t.Fatalf("expected ErrNonceAlreadyUsed on pre-restart nonce 2, got %v", err)
	}

	// Rotaciona semente, reinicia novamente e confirma bloqueio de semente aposentada
	revealed, _, err := cp2.RotateSeed("sess-wal", commit.SeedID, nil)
	if err != nil || revealed == "" {
		t.Fatalf("RotateSeed failed: %v", err)
	}
	_ = store2.Close()

	store3, ev3, err := rng.OpenSeedWALStore(walPath, true)
	if err != nil {
		t.Fatal(err)
	}
	defer store3.Close()
	cp3, err := rng.NewCryptoProviderWithStore(store3, ev3)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := cp3.AllocateRoundStream("sess-wal", commit.SeedID); !errors.Is(err, rng.ErrSeedRetired) {
		t.Fatalf("expected ErrSeedRetired after restart on rotated seed, got %v", err)
	}
}
