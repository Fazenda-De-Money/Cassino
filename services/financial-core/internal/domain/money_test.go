package domain_test

import (
	"math"
	"testing"

	"github.com/core-zero/financial-core/internal/domain"
	"github.com/google/uuid"
	"pgregory.net/rapid"
)

func TestSafeAddAndSub(t *testing.T) {
	v, err := domain.SafeAdd(100, 250)
	if err != nil || v != 350 {
		t.Fatalf("expected 350, got %d, err=%v", v, err)
	}
	if _, err := domain.SafeAdd(math.MaxInt64, 1); err != domain.ErrOverflow {
		t.Fatalf("expected ErrOverflow, got %v", err)
	}
	if _, err := domain.SafeAdd(math.MinInt64, -1); err != domain.ErrOverflow {
		t.Fatalf("expected ErrOverflow on underflow, got %v", err)
	}
	if _, err := domain.SafeSub(math.MinInt64, 1); err != domain.ErrOverflow {
		t.Fatalf("expected ErrOverflow on SafeSub underflow, got %v", err)
	}
	if _, err := domain.SafeSub(math.MaxInt64, -1); err != domain.ErrOverflow {
		t.Fatalf("expected ErrOverflow on SafeSub overflow, got %v", err)
	}
}

func TestSignedDelta(t *testing.T) {
	cases := []struct {
		accType domain.AccountType
		dir     domain.EntryDirection
		amt     int64
		want    int64
	}{
		{domain.AccountLiability, domain.DirectionCredit, 500, 500},
		{domain.AccountLiability, domain.DirectionDebit, 500, -500},
		{domain.AccountRevenue, domain.DirectionCredit, 200, 200},
		{domain.AccountRevenue, domain.DirectionDebit, 200, -200},
		{domain.AccountAsset, domain.DirectionDebit, 300, 300},
		{domain.AccountAsset, domain.DirectionCredit, 300, -300},
		{domain.AccountExpense, domain.DirectionDebit, 150, 150},
		{domain.AccountExpense, domain.DirectionCredit, 150, -150},
	}
	for _, tc := range cases {
		got, err := domain.SignedDelta(tc.accType, tc.dir, tc.amt)
		if err != nil {
			t.Fatalf("unexpected error for %+v: %v", tc, err)
		}
		if got != tc.want {
			t.Fatalf("SignedDelta(%s, %s, %d) = %d, want %d", tc.accType, tc.dir, tc.amt, got, tc.want)
		}
	}
	if _, err := domain.SignedDelta(domain.AccountLiability, domain.DirectionCredit, 0); err != domain.ErrInvalidAmount {
		t.Fatalf("expected ErrInvalidAmount for zero, got %v", err)
	}
	if _, err := domain.SignedDelta(domain.AccountLiability, domain.DirectionCredit, -10); err != domain.ErrInvalidAmount {
		t.Fatalf("expected ErrInvalidAmount for negative, got %v", err)
	}
}

func TestValidateBalancedEntries(t *testing.T) {
	a1, w1 := uuid.New(), uuid.New()
	a2, w2 := uuid.New(), uuid.New()

	err := domain.ValidateBalancedEntries([]domain.EntrySpec{
		{AccountID: a1, AccountType: domain.AccountLiability, WalletID: w1, Direction: domain.DirectionDebit, Amount: 1000, Currency: "FCRED"},
		{AccountID: a2, AccountType: domain.AccountLiability, WalletID: w2, Direction: domain.DirectionCredit, Amount: 1000, Currency: "FCRED"},
	})
	if err != nil {
		t.Fatalf("expected valid balanced entries, got %v", err)
	}

	err = domain.ValidateBalancedEntries([]domain.EntrySpec{
		{AccountID: a1, AccountType: domain.AccountLiability, WalletID: w1, Direction: domain.DirectionDebit, Amount: 1000, Currency: "FCRED"},
		{AccountID: a2, AccountType: domain.AccountLiability, WalletID: w2, Direction: domain.DirectionCredit, Amount: 999, Currency: "FCRED"},
	})
	if err == nil {
		t.Fatalf("expected error for unbalanced entries")
	}

	err = domain.ValidateBalancedEntries([]domain.EntrySpec{
		{AccountID: a1, AccountType: domain.AccountLiability, WalletID: w1, Direction: domain.DirectionDebit, Amount: 100, Currency: "FCRED"},
		{AccountID: a2, AccountType: domain.AccountLiability, WalletID: w2, Direction: domain.DirectionCredit, Amount: 100, Currency: "BONUS"},
	})
	if err != domain.ErrCurrencyMismatch {
		t.Fatalf("expected ErrCurrencyMismatch, got %v", err)
	}
}

func TestCanonicalRequestHashDeterminism(t *testing.T) {
	m1 := map[string]any{"b": 2, "a": 1, "nested": map[string]any{"z": true, "x": "ok"}}
	m2 := map[string]any{"nested": map[string]any{"x": "ok", "z": true}, "a": 1, "b": 2}
	m3 := map[string]any{"a": 1, "b": 3, "nested": map[string]any{"x": "ok", "z": true}}

	h1, err := domain.CanonicalRequestHash(m1)
	if err != nil {
		t.Fatal(err)
	}
	h2, err := domain.CanonicalRequestHash(m2)
	if err != nil {
		t.Fatal(err)
	}
	h3, err := domain.CanonicalRequestHash(m3)
	if err != nil {
		t.Fatal(err)
	}
	if h1 != h2 {
		t.Fatalf("expected identical hashes for equal maps, got %s vs %s", h1, h2)
	}
	if h1 == h3 {
		t.Fatalf("expected different hashes for different payloads")
	}
}

func TestPropertyDoubleEntryConservation(t *testing.T) {
	rapid.Check(t, func(t *rapid.T) {
		nLegs := rapid.IntRange(1, 10).Draw(t, "nLegs")
		entries := make([]domain.EntrySpec, 0, nLegs*2)

		var total int64
		for i := 0; i < nLegs; i++ {
			amt := rapid.Int64Range(1, 1_000_000_000).Draw(t, "amt")
			total += amt
			entries = append(entries,
				domain.EntrySpec{
					AccountID:   uuid.New(),
					AccountType: domain.AccountLiability,
					WalletID:    uuid.New(),
					Direction:   domain.DirectionDebit,
					Amount:      amt,
					Currency:    domain.DefaultCurrency,
				},
				domain.EntrySpec{
					AccountID:   uuid.New(),
					AccountType: domain.AccountLiability,
					WalletID:    uuid.New(),
					Direction:   domain.DirectionCredit,
					Amount:      amt,
					Currency:    domain.DefaultCurrency,
				},
			)
		}

		if err := domain.ValidateBalancedEntries(entries); err != nil {
			t.Fatalf("balanced entries rejected: %v", err)
		}

		// Soma líquida sobre contas da mesma natureza (LIABILITY) deve ser exatamente 0.
		var netLiability int64
		var netInverted int64
		for _, e := range entries {
			d, err := domain.SignedDelta(e.AccountType, e.Direction, e.Amount)
			if err != nil {
				t.Fatal(err)
			}
			netLiability += d

			invDir, err := domain.InvertDirection(e.Direction)
			if err != nil {
				t.Fatal(err)
			}
			invD, err := domain.SignedDelta(e.AccountType, invDir, e.Amount)
			if err != nil {
				t.Fatal(err)
			}
			netInverted += invD
		}
		if netLiability != 0 {
			t.Fatalf("expected net liability delta 0, got %d (total=%d)", netLiability, total)
		}
		if netInverted != 0 {
			t.Fatalf("expected net inverted delta 0, got %d", netInverted)
		}
	})
}

func FuzzValidateBalancedEntries(f *testing.F) {
	f.Add(int64(100), int64(100), uint8(0), uint8(1))
	f.Add(int64(500), int64(499), uint8(0), uint8(1))
	f.Add(int64(math.MaxInt64), int64(1), uint8(0), uint8(0))
	f.Add(int64(0), int64(0), uint8(0), uint8(1))

	dirs := []domain.EntryDirection{domain.DirectionDebit, domain.DirectionCredit}
	f.Fuzz(func(t *testing.T, a1, a2 int64, d1, d2 uint8) {
		dir1 := dirs[d1%2]
		dir2 := dirs[d2%2]
		entries := []domain.EntrySpec{
			{AccountID: uuid.New(), AccountType: domain.AccountLiability, WalletID: uuid.New(), Direction: dir1, Amount: a1, Currency: "FCRED"},
			{AccountID: uuid.New(), AccountType: domain.AccountLiability, WalletID: uuid.New(), Direction: dir2, Amount: a2, Currency: "FCRED"},
		}
		err := domain.ValidateBalancedEntries(entries)
		shouldPass := a1 > 0 && a2 > 0 && a1 == a2 && dir1 != dir2
		if shouldPass && err != nil {
			t.Fatalf("expected valid entries to pass, got %v", err)
		}
		if !shouldPass && err == nil {
			t.Fatalf("expected invalid entries (a1=%d,a2=%d,dir1=%s,dir2=%s) to fail", a1, a2, dir1, dir2)
		}
	})
}

func FuzzCanonicalRequestHash(f *testing.F) {
	f.Add("owner-1", int64(100), "ref-1")
	f.Add("", int64(-1), "")
	f.Fuzz(func(t *testing.T, owner string, amount int64, ref string) {
		req := struct {
			Owner  string `json:"owner"`
			Amount int64  `json:"amount"`
			Ref    string `json:"ref"`
		}{owner, amount, ref}
		h1, err := domain.CanonicalRequestHash(req)
		if err != nil {
			t.Fatal(err)
		}
		h2, err := domain.CanonicalRequestHash(req)
		if err != nil {
			t.Fatal(err)
		}
		if h1 != h2 || len(h1) != 64 {
			t.Fatalf("non-deterministic or malformed sha256 hash: %s vs %s", h1, h2)
		}
	})
}
