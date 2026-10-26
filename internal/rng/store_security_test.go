package rng

import (
	"bytes"
	"encoding/hex"
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func TestSeedWALStore_PermissionsSymlinkAndStaleTmpCleanup(t *testing.T) {
	base := t.TempDir()
	subDir := filepath.Join(base, "waldir")
	if err := os.MkdirAll(subDir, 0o755); err != nil {
		t.Fatal(err)
	}
	walPath := filepath.Join(subDir, "seeds.wal.jsonl")
	if err := os.WriteFile(walPath, nil, 0o644); err != nil {
		t.Fatal(err)
	}
	staleTmp := walPath + ".tmp"
	if err := os.WriteFile(staleTmp, []byte("incomplete"), 0o644); err != nil {
		t.Fatal(err)
	}

	s, _, err := OpenSeedWALStore(walPath, true)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()

	dInfo, _ := os.Stat(subDir)
	fInfo, _ := os.Stat(walPath)
	if dInfo.Mode().Perm() != 0o700 {
		t.Fatalf("dir perm want 0700, got %o", dInfo.Mode().Perm())
	}
	if fInfo.Mode().Perm() != 0o600 {
		t.Fatalf("file perm want 0600, got %o", fInfo.Mode().Perm())
	}
	if _, err := os.Stat(staleTmp); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("stale tmp file was not cleaned on startup: %v", err)
	}

	// Rejeição de symlink
	target := filepath.Join(base, "real.wal")
	_ = os.WriteFile(target, nil, 0o600)
	symPath := filepath.Join(base, "link.wal")
	if err := os.Symlink(target, symPath); err != nil {
		t.Fatal(err)
	}
	if _, _, err := OpenSeedWALStore(symPath, true); !errors.Is(err, ErrSeedWALSymlink) {
		t.Fatalf("expected ErrSeedWALSymlink, got %v", err)
	}
}

func TestSeedWALStore_AESGCMAndCompactPreservesNoncesAndReveal(t *testing.T) {
	dir := t.TempDir()
	walPath := filepath.Join(dir, "enc-seeds.wal.jsonl")
	key := bytes.Repeat([]byte{0x42}, 32)

	// Chave com tamanho inválido falha fechado
	if _, _, err := OpenSeedWALStoreWithOptions(walPath, SeedWALOptions{SyncWAL: true, EncryptionKey: []byte("short")}); !errors.Is(err, ErrSeedWALInvalidKey) {
		t.Fatalf("expected ErrSeedWALInvalidKey, got %v", err)
	}

	wal, events, err := OpenSeedWALStoreWithOptions(walPath, SeedWALOptions{SyncWAL: true, EncryptionKey: key})
	if err != nil {
		t.Fatal(err)
	}
	cp, err := NewCryptoProviderWithStore(wal, events)
	if err != nil {
		t.Fatal(err)
	}

	c1, err := cp.CreateSeedPair("sess-enc", nil)
	if err != nil {
		t.Fatal(err)
	}
	alloc1, err := cp.AllocateRoundStream("sess-enc", c1.SeedID)
	if err != nil {
		t.Fatal(err)
	}
	alloc2, err := cp.AllocateRoundStream("sess-enc", c1.SeedID)
	if err != nil {
		t.Fatal(err)
	}
	if alloc1.Nonce != 1 || alloc2.Nonce != 2 {
		t.Fatalf("unexpected nonces: %d, %d", alloc1.Nonce, alloc2.Nonce)
	}

	// Rotaciona semente 1 (revela em memória) e cria semente 2 ativa com nonce 1
	revealedHex, c2, err := cp.RotateSeed("sess-enc", c1.SeedID, nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := cp.AllocateRoundStream("sess-enc", c2.SeedID); err != nil {
		t.Fatal(err)
	}

	// Compacta WAL encriptado em disco e fecha
	if err := cp.CompactWAL(); err != nil {
		t.Fatal(err)
	}
	if err := wal.Close(); err != nil {
		t.Fatal(err)
	}

	// Verifica que nenhum plaintext da server_seed está no WAL em disco
	rawWAL, err := os.ReadFile(walPath)
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(rawWAL, []byte(revealedHex)) {
		t.Fatalf("plaintext server_seed found inside encrypted WAL!")
	}
	if !bytes.Contains(rawWAL, []byte("enc:v1:")) {
		t.Fatalf("expected encrypted_server_seed ciphertext prefix in WAL")
	}

	// Abertura sem chave falha fechado
	if _, _, err := OpenSeedWALStoreWithOptions(walPath, SeedWALOptions{SyncWAL: true}); !errors.Is(err, ErrSeedWALKeyRequired) {
		t.Fatalf("expected ErrSeedWALKeyRequired, got %v", err)
	}
	// Abertura com chave errada falha fechado
	wrongKey := bytes.Repeat([]byte{0x99}, 32)
	if _, _, err := OpenSeedWALStoreWithOptions(walPath, SeedWALOptions{SyncWAL: true, EncryptionKey: wrongKey}); !errors.Is(err, ErrSeedWALDecryptFailed) {
		t.Fatalf("expected ErrSeedWALDecryptFailed, got %v", err)
	}

	// Reabertura com chave correta restaura estado revelado, hash e próximo nonce monotônico (2)
	wal2, ev2, err := OpenSeedWALStoreWithOptions(walPath, SeedWALOptions{SyncWAL: true, EncryptionKey: key})
	if err != nil {
		t.Fatal(err)
	}
	defer wal2.Close()
	cp2, err := NewCryptoProviderWithStore(wal2, ev2)
	if err != nil {
		t.Fatal(err)
	}
	gotRev, err := cp2.GetRevealedServerSeed(c1.SeedID)
	if err != nil || gotRev != revealedHex {
		t.Fatalf("revealed seed mismatch after encrypted compact restart: got=%s want=%s err=%v", gotRev, revealedHex, err)
	}
	if _, err := cp2.AllocateRoundStream("sess-enc", c1.SeedID); !errors.Is(err, ErrSeedRetired) {
		t.Fatalf("retired seed must stay retired after compact restart, got %v", err)
	}
	if _, err := cp2.ClaimSpecificNonce("sess-enc", c2.SeedID, 1); !errors.Is(err, ErrNonceAlreadyUsed) {
		t.Fatalf("expected nonce 1 rejected after restart, got %v", err)
	}
	nextAlloc, err := cp2.AllocateRoundStream("sess-enc", c2.SeedID)
	if err != nil || nextAlloc.Nonce != 2 {
		t.Fatalf("expected nonce 2 after restart, got %+v err=%v", nextAlloc, err)
	}
	_ = hex.EncodeToString(key)
}
