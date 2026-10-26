package engine_test

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"sync"
	"testing"

	"core-zero/internal/engine"
)

func TestRoundWAL_PermissionsSymlinkTmpCleanupAndHealthCheck(t *testing.T) {
	base := t.TempDir()
	subDir := filepath.Join(base, "roundsdir")
	if err := os.MkdirAll(subDir, 0o755); err != nil {
		t.Fatal(err)
	}
	walPath := filepath.Join(subDir, "rounds.wal.jsonl")
	_ = os.WriteFile(walPath, nil, 0o644)
	staleTmp := walPath + ".tmp"
	_ = os.WriteFile(staleTmp, []byte("partial compact frame"), 0o644)

	store, err := engine.NewRoundStore(walPath, true)
	if err != nil {
		t.Fatal(err)
	}
	if err := store.HealthCheck(); err != nil {
		t.Fatalf("expected healthy WAL, got %v", err)
	}
	dInfo, _ := os.Stat(subDir)
	fInfo, _ := os.Stat(walPath)
	if dInfo.Mode().Perm() != 0o700 {
		t.Fatalf("dir perm want 0700, got %o", dInfo.Mode().Perm())
	}
	if fInfo.Mode().Perm() != 0o600 {
		t.Fatalf("file perm want 0600, got %o", fInfo.Mode().Perm())
	}
	if _, err := os.Stat(staleTmp); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("expected stale tmp cleaned up, got %v", err)
	}
	if err := store.Close(); err != nil {
		t.Fatal(err)
	}
	if err := store.HealthCheck(); err == nil {
		t.Fatalf("expected closed WAL HealthCheck error")
	}

	// Symlink deve ser rejeitado
	symPath := filepath.Join(base, "sym.wal")
	if err := os.Symlink(walPath, symPath); err != nil {
		t.Fatal(err)
	}
	if _, err := engine.NewRoundStore(symPath, true); !errors.Is(err, engine.ErrWALSymlink) {
		t.Fatalf("expected ErrWALSymlink, got %v", err)
	}
}

func TestRoundWAL_ConcurrentCompactAndMidFileCorruption(t *testing.T) {
	dir := t.TempDir()
	walPath := filepath.Join(dir, "concurrent.wal.jsonl")

	store, err := engine.NewRoundStore(walPath, true)
	if err != nil {
		t.Fatal(err)
	}

	var wg sync.WaitGroup
	for w := 0; w < 4; w++ {
		wg.Add(1)
		go func(worker int) {
			defer wg.Done()
			for i := 0; i < 15; i++ {
				id := "w" + string(rune('a'+worker)) + "-" + itoa(i)
				_ = store.Save(&engine.RoundRecord{
					RoundID: id, SessionID: "s-conc", PlayerID: "p-conc",
					ModelID: "coinflip", ModelVersion: "v1.0.0", Stake: 100,
					ParamsDigest: "dig-" + id, State: engine.StateCreated, SeedID: "seed-c",
				})
				_ = store.Save(&engine.RoundRecord{
					RoundID: id, SessionID: "s-conc", PlayerID: "p-conc",
					ModelID: "coinflip", ModelVersion: "v1.0.0", Stake: 100,
					ParamsDigest: "dig-" + id, State: engine.StateCancelled, SeedID: "seed-c",
				})
			}
		}(w)
	}
	wg.Add(1)
	go func() {
		defer wg.Done()
		for i := 0; i < 5; i++ {
			_ = store.Compact()
		}
	}()
	wg.Wait()
	if err := store.Compact(); err != nil {
		t.Fatal(err)
	}
	if err := store.Close(); err != nil {
		t.Fatal(err)
	}

	// Reabertura limpa deve conter todas as 60 rodadas sem erro
	reopened, err := engine.NewRoundStore(walPath, true)
	if err != nil {
		t.Fatal(err)
	}
	_ = reopened.Close()
	if len(reopened.AllRounds()) != 60 {
		t.Fatalf("expected 60 rounds after concurrent compact, got %d", len(reopened.AllRounds()))
	}

	// Corrupção no meio do arquivo deve falhar fechado (ErrTamperedRecord)
	raw, err := os.ReadFile(walPath)
	if err != nil {
		t.Fatal(err)
	}
	idx := bytes.Index(raw, []byte("dig-wa-0"))
	if idx < 0 {
		t.Fatal("digest marker missing")
	}
	raw[idx] = 'X'
	if err := os.WriteFile(walPath, raw, 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := engine.NewRoundStore(walPath, true); !errors.Is(err, engine.ErrTamperedRecord) {
		t.Fatalf("expected ErrTamperedRecord on mid-file corruption, got %v", err)
	}
}
