package rng_test

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"math"
	"strings"
	"sync"
	"testing"

	"core-zero/internal/rng"
	"core-zero/internal/rng/detrng"
)

const testServerSeedHex = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"

func TestHMACStream_ReproducibleVectorsAndCursorAdvance(t *testing.T) {
	s1, err := detrng.NewDeterministicStream(testServerSeedHex, "core-zero-client", 1)
	if err != nil {
		t.Fatalf("NewDeterministicStream failed: %v", err)
	}
	s2, err := detrng.NewDeterministicStream(testServerSeedHex, "core-zero-client", 1)
	if err != nil {
		t.Fatalf("NewDeterministicStream failed: %v", err)
	}

	bounds := []uint64{2, 6, 37, 32, 32, 32, 1000000}
	for i, b := range bounds {
		v1, err := s1.Uint64n(b)
		if err != nil {
			t.Fatalf("draw %d failed: %v", i, err)
		}
		v2, err := s2.Uint64n(b)
		if err != nil {
			t.Fatalf("draw %d failed: %v", i, err)
		}
		if v1 != v2 {
			t.Fatalf("draw %d mismatch: %d != %d", i, v1, v2)
		}
		if v1 >= b {
			t.Fatalf("draw %d out of range [0,%d): %d", i, b, v1)
		}
	}

	draws := s1.Draws()
	if len(draws) != len(bounds) {
		t.Fatalf("expected %d draws, got %d", len(bounds), len(draws))
	}
	// Os primeiros 4 draws usam cursor=0 (chunks 0..3); o 5º draw deve avançar para cursor=1, chunk=0.
	if draws[3].Cursor != 0 || draws[3].ChunkIndex != 3 {
		t.Fatalf("expected 4th draw at cursor 0 chunk 3, got cursor=%d chunk=%d", draws[3].Cursor, draws[3].ChunkIndex)
	}
	if draws[4].Cursor != 1 || draws[4].ChunkIndex != 0 {
		t.Fatalf("expected 5th draw at cursor 1 chunk 0, got cursor=%d chunk=%d", draws[4].Cursor, draws[4].ChunkIndex)
	}
}

func TestRejectionSamplingEliminatesModuloBias(t *testing.T) {
	// Em espaço uint8 [0..255] com bound=6:
	// 256 % 6 = 4. Valores 0,1,2,3 são rejeitados, restando 252 valores [4..255] -> exatamente 42 por bucket!
	naiveCounts := make([]int, 6)
	unbiasedCounts := make([]int, 6)
	totalRejections := 0

	for b := 0; b < 256; b++ {
		naiveCounts[b%6]++
		idx := b
		val, rej, err := rng.RejectionSampleUint8(func() (byte, error) {
			v := byte(idx)
			idx++
			return v, nil
		}, 6)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if b < 4 {
			if rej == 0 {
				t.Fatalf("expected byte %d to be rejected", b)
			}
			totalRejections += rej
			continue
		}
		if rej != 0 {
			t.Fatalf("expected byte %d not to be rejected", b)
		}
		unbiasedCounts[val]++
	}

	// Confirma que o método ingênuo tem viés (43 vs 42).
	if naiveCounts[0] != 43 || naiveCounts[5] != 42 {
		t.Fatalf("unexpected naive counts: %v", naiveCounts)
	}
	// Confirma que rejection sampling tem contagem exatamente igual (42) em todos os buckets.
	for i, c := range unbiasedCounts {
		if c != 42 {
			t.Fatalf("modulo bias detected in bucket %d: got %d, want 42 (counts=%v)", i, c, unbiasedCounts)
		}
	}
	if totalRejections == 0 {
		t.Fatalf("expected rejections for biased prefix [0..3]")
	}
}

func TestCryptoProvider_SeedLifecycleCommitReveal(t *testing.T) {
	cp := rng.NewCryptoProvider()

	// clientSeed nil -> system-default
	commit, err := cp.CreateSeedPair("sess-1", nil)
	if err != nil {
		t.Fatalf("CreateSeedPair failed: %v", err)
	}
	if commit.State != rng.SeedActive || commit.ClientSeedSource != "system-default" || commit.ClientSeed == "" {
		t.Fatalf("unexpected commitment: %+v", commit)
	}
	if _, err := cp.GetRevealedServerSeed(commit.SeedID); err != rng.ErrSeedNotRevealed {
		t.Fatalf("expected ErrSeedNotRevealed while active, got %v", err)
	}

	// clientSeed explícito vazio "" -> honrado como player
	empty := ""
	commitEmpty, err := cp.CreateSeedPair("sess-2", &empty)
	if err != nil {
		t.Fatalf("CreateSeedPair empty clientSeed failed: %v", err)
	}
	if commitEmpty.ClientSeedSource != "player" || commitEmpty.ClientSeed != "" {
		t.Fatalf("expected explicit empty clientSeed honored, got %+v", commitEmpty)
	}

	alloc, err := cp.AllocateRoundStream("sess-1", commit.SeedID)
	if err != nil {
		t.Fatalf("AllocateRoundStream failed: %v", err)
	}
	if alloc.Nonce != 1 {
		t.Fatalf("expected nonce 1, got %d", alloc.Nonce)
	}

	revealedHex, nextCommit, err := cp.RotateSeed("sess-1", commit.SeedID, nil)
	if err != nil {
		t.Fatalf("RotateSeed failed: %v", err)
	}
	raw, err := hex.DecodeString(revealedHex)
	if err != nil {
		t.Fatalf("invalid revealed hex: %v", err)
	}
	sum := sha256.Sum256(raw)
	if hex.EncodeToString(sum[:]) != commit.ServerSeedHash {
		t.Fatalf("commit-reveal mismatch: SHA256(revealed) != ServerSeedHash")
	}
	if nextCommit.SeedID == commit.SeedID || nextCommit.ServerSeedHash == commit.ServerSeedHash {
		t.Fatalf("rotated seed must have fresh ID and hash")
	}
	if _, err := cp.AllocateRoundStream("sess-1", commit.SeedID); err != rng.ErrSeedRetired {
		t.Fatalf("expected ErrSeedRetired on rotated seed, got %v", err)
	}
}

func TestRegression_AUD003_CrossSessionSeedHijackAndClientSeedLimit(t *testing.T) {
	cp := rng.NewCryptoProvider()
	commitA, err := cp.CreateSeedPair("sess-A", nil)
	if err != nil {
		t.Fatal(err)
	}

	if _, err := cp.AllocateRoundStream("sess-B", commitA.SeedID); !errors.Is(err, rng.ErrSeedSessionMismatch) {
		t.Fatalf("expected ErrSeedSessionMismatch on cross-session AllocateRoundStream, got %v", err)
	}
	if _, _, err := cp.RotateSeed("sess-B", commitA.SeedID, nil); !errors.Is(err, rng.ErrSeedSessionMismatch) {
		t.Fatalf("expected ErrSeedSessionMismatch on cross-session RotateSeed, got %v", err)
	}

	// Nonce e estado de sess-A não devem ter sido alterados pelo ataque
	after, err := cp.GetCommitment(commitA.SeedID)
	if err != nil || after.LastNonce != 0 || after.State != rng.SeedActive {
		t.Fatalf("seedA modified by rejected cross-session access: %+v err=%v", after, err)
	}

	tooLong := strings.Repeat("x", rng.MaxClientSeedLen+1)
	if _, err := cp.CreateSeedPair("sess-C", &tooLong); !errors.Is(err, rng.ErrClientSeedTooLong) {
		t.Fatalf("expected ErrClientSeedTooLong, got %v", err)
	}
}

func TestCryptoProvider_ConcurrentNonceUniqueness(t *testing.T) {
	cp := rng.NewCryptoProvider()
	commit, err := cp.CreateSeedPair("sess-concurrent", nil)
	if err != nil {
		t.Fatalf("CreateSeedPair failed: %v", err)
	}

	const workers = 40
	const perWorker = 25
	total := workers * perWorker
	nonces := make(chan uint64, total)

	var wg sync.WaitGroup
	wg.Add(workers)
	for w := 0; w < workers; w++ {
		go func() {
			defer wg.Done()
			for i := 0; i < perWorker; i++ {
				alloc, err := cp.AllocateRoundStream("sess-concurrent", commit.SeedID)
				if err != nil {
					t.Errorf("AllocateRoundStream failed: %v", err)
					return
				}
				nonces <- alloc.Nonce
			}
		}()
	}
	wg.Wait()
	close(nonces)

	seen := make(map[uint64]bool, total)
	for n := range nonces {
		if seen[n] {
			t.Fatalf("duplicate nonce detected: %d", n)
		}
		seen[n] = true
	}
	if len(seen) != total {
		t.Fatalf("expected %d unique nonces, got %d", total, len(seen))
	}
}

func TestDirectCryptoUint64n_UniformChiSquareSanity(t *testing.T) {
	const draws = 12000
	const bound = 6
	counts := make([]int, bound)
	for i := 0; i < draws; i++ {
		v, err := rng.DirectCryptoUint64n(bound)
		if err != nil {
			t.Fatalf("DirectCryptoUint64n failed: %v", err)
		}
		counts[v]++
	}
	expected := float64(draws) / float64(bound)
	var chi2 float64
	for _, c := range counts {
		diff := float64(c) - expected
		chi2 += (diff * diff) / expected
	}
	// Para df=5, P(chi2 > 20.515) < 0.001; valor típico fica entre 0.5 e 15.
	if math.IsNaN(chi2) || chi2 > 25.0 {
		t.Fatalf("extreme chi2 anomaly in DirectCryptoUint64n: chi2=%.4f counts=%v", chi2, counts)
	}
}

func BenchmarkRNG_HMACUniform(b *testing.B) {
	stream, err := detrng.NewDeterministicStream(testServerSeedHex, "bench-client", 1)
	if err != nil {
		b.Fatal(err)
	}
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if _, err := stream.Uint64n(37); err != nil {
			b.Fatal(err)
		}
	}
}

func BenchmarkRNG_DirectCryptoRand(b *testing.B) {
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if _, err := rng.DirectCryptoUint64n(37); err != nil {
			b.Fatal(err)
		}
	}
}
