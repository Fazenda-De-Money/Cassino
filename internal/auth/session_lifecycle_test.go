package auth

import (
	"errors"
	"testing"
	"time"
)

func TestSessionRegistry_PolicyRevocationIdleAndStats(t *testing.T) {
	now := time.Date(2026, 12, 3, 12, 0, 0, 0, time.UTC)
	reg := NewSessionRegistryWithPolicy(SessionPolicy{
		MaxSessions:  10,
		MaxPerPlayer: 2,
		TTL:          time.Hour,
		IdleTTL:      5 * time.Minute,
	})
	reg.nowFn = func() time.Time { return now }

	s1, err := reg.CreateSession("player-a", "seed-1")
	if err != nil {
		t.Fatal(err)
	}
	s2, err := reg.CreateSession("player-a", "seed-2")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := reg.CreateSession("player-a", "seed-3"); !errors.Is(err, ErrTooManyPlayerSessions) {
		t.Fatalf("esperado ErrTooManyPlayerSessions, obtido %v", err)
	}
	if st := reg.Stats(); st.ActiveSessions != 2 || st.UniquePlayers != 1 || st.MaxPerPlayer != 2 {
		t.Fatalf("Stats inesperado: %+v", st)
	}

	// Token inválido não revoga sessão de terceiros.
	if err := reg.RevokeSession(s1.Session.SessionID, "wrong-token"); !errors.Is(err, ErrUnauthorizedToken) {
		t.Fatalf("esperado ErrUnauthorizedToken, obtido %v", err)
	}
	// Auto-revogação válida retorna ErrSessionRevoked em tentativas subsequentes.
	if err := reg.RevokeSession(s1.Session.SessionID, s1.SessionToken); err != nil {
		t.Fatalf("RevokeSession falhou: %v", err)
	}
	if _, err := reg.Authenticate(s1.Session.SessionID, s1.SessionToken); !errors.Is(err, ErrSessionRevoked) {
		t.Fatalf("esperado ErrSessionRevoked após revogação, obtido %v", err)
	}

	// IdleTTL expira s2 após 5 min sem uso; se usada em 3 min, renova LastActiveAt.
	now = now.Add(3 * time.Minute)
	if _, err := reg.Authenticate(s2.Session.SessionID, s2.SessionToken); err != nil {
		t.Fatalf("s2 deveria continuar ativa aos 3 min: %v", err)
	}
	now = now.Add(6 * time.Minute)
	if _, err := reg.Authenticate(s2.Session.SessionID, s2.SessionToken); !errors.Is(err, ErrSessionExpired) {
		t.Fatalf("s2 deveria expirar por inatividade após 6 min, obtido %v", err)
	}

	// RevokePlayerSessions remove todas as sessões remanescentes do jogador.
	now = now.Add(time.Minute)
	reg.PruneExpired()
	s3, err := reg.CreateSession("player-a", "seed-4")
	if err != nil {
		t.Fatal(err)
	}
	if n := reg.RevokePlayerSessions("player-a"); n != 1 {
		t.Fatalf("esperado revogar 1 sessão, obtido %d", n)
	}
	if _, err := reg.Get(s3.Session.SessionID); !errors.Is(err, ErrSessionRevoked) {
		t.Fatalf("esperado ErrSessionRevoked para s3, obtido %v", err)
	}
	if st := reg.Stats(); st.RevokedTotal != 2 || st.ActiveSessions != 0 {
		t.Fatalf("Stats pós-revogação inesperado: %+v", st)
	}
}
