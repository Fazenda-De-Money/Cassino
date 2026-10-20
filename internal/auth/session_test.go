package auth

import (
	"errors"
	"testing"
	"time"
)

func TestSessionRegistry_OwnershipTokenExpiryAndCap(t *testing.T) {
	reg := NewSessionRegistry(2, 10*time.Minute)
	fakeNow := time.Date(2026, 12, 3, 17, 0, 0, 0, time.UTC)
	reg.nowFn = func() time.Time { return fakeNow }

	// Rejeita owner de sistema
	if _, err := reg.CreateSession("system:house", "seed-1"); !errors.Is(err, ErrSessionOwnerInvalid) {
		t.Fatalf("expected ErrSessionOwnerInvalid, got %v", err)
	}

	res1, err := reg.CreateSession("player-1", "seed-1")
	if err != nil {
		t.Fatal(err)
	}
	if res1.Session.PlayerID != "player-1" || res1.Session.ActiveSeedID != "seed-1" {
		t.Fatalf("unexpected session metadata: %+v", res1.Session)
	}

	// Autenticação válida vs token inválido
	if _, err := reg.Authenticate(res1.Session.SessionID, res1.SessionToken); err != nil {
		t.Fatalf("valid token rejected: %v", err)
	}
	if _, err := reg.Authenticate(res1.Session.SessionID, "wrong-token"); !errors.Is(err, ErrUnauthorizedToken) {
		t.Fatalf("expected ErrUnauthorizedToken, got %v", err)
	}

	// Segunda sessão ok; terceira deve bater no limite anti-DoS (MaxSessions = 2)
	res2, err := reg.CreateSession("player-2", "seed-2")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := reg.CreateSession("player-3", "seed-3"); !errors.Is(err, ErrTooManySessions) {
		t.Fatalf("expected ErrTooManySessions, got %v", err)
	}

	// Rotação com seed antiga incorreta falha; com correta vincula nova seed
	if _, err := reg.BindRotatedSeed(res1.Session.SessionID, res1.SessionToken, "seed-wrong", "seed-1b"); !errors.Is(err, ErrSeedOwnership) {
		t.Fatalf("expected ErrSeedOwnership, got %v", err)
	}
	updated, err := reg.BindRotatedSeed(res1.Session.SessionID, res1.SessionToken, "seed-1", "seed-1b")
	if err != nil || updated.ActiveSeedID != "seed-1b" || len(updated.SeedIDs) != 2 {
		t.Fatalf("unexpected rotated session: %+v err=%v", updated, err)
	}

	// Expiração por TTL limpa sessões antigas e libera capacidade
	fakeNow = fakeNow.Add(11 * time.Minute)
	if _, err := reg.Authenticate(res2.Session.SessionID, res2.SessionToken); !errors.Is(err, ErrSessionExpired) {
		t.Fatalf("expected ErrSessionExpired, got %v", err)
	}
	if _, err := reg.CreateSession("player-3", "seed-3"); err != nil {
		t.Fatalf("expected expired sessions pruned freeing capacity, got %v", err)
	}
}

func TestSessionRegistry_CreateSessionWithID(t *testing.T) {
	reg := NewSessionRegistry(10, 5*time.Minute)
	res, err := reg.CreateSessionWithID("sess_fixed_01", "player-1", "seed-fixed")
	if err != nil {
		t.Fatal(err)
	}
	if res.Session.SessionID != "sess_fixed_01" {
		t.Fatalf("unexpected session id %s", res.Session.SessionID)
	}
	if _, err := reg.CreateSessionWithID("sess_fixed_01", "player-1", "seed-fixed-2"); err == nil {
		t.Fatalf("expected duplicate session_id error")
	}
}
