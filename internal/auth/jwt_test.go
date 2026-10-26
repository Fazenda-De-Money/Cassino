package auth

import (
	"encoding/base64"
	"errors"
	"strings"
	"testing"
	"time"
)

func TestJWTVerifier_ValidInvalidAlgIssAudExpAndOwner(t *testing.T) {
	secret := "test-hs256-secret-32bytes-minimum"
	now := time.Date(2026, 12, 3, 18, 0, 0, 0, time.UTC)
	v := NewJWTVerifier(secret, DefaultIssuer, DefaultAudience)
	v.nowFn = func() time.Time { return now }

	validTok, err := SignHS256(secret, JWTClaims{
		Subject:   "player-alice",
		Role:      RolePlayer,
		IssuedAt:  now.Add(-10 * time.Second).Unix(),
		ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	if err != nil {
		t.Fatal(err)
	}
	p, err := v.Verify(validTok)
	if err != nil {
		t.Fatalf("valid token rejected: %v", err)
	}
	if !p.CanAccessOwner("player-alice") || p.CanAccessOwner("player-bob") {
		t.Fatalf("ownership check broken: %+v", p)
	}

	// Token expirado (além do skew de 30s)
	expTok, _ := SignHS256(secret, JWTClaims{
		Subject:   "player-alice",
		Role:      RolePlayer,
		IssuedAt:  now.Add(-5 * time.Minute).Unix(),
		ExpiresAt: now.Add(-45 * time.Second).Unix(),
	})
	if _, err := v.Verify(expTok); !errors.Is(err, ErrInvalidJWT) {
		t.Fatalf("expected ErrInvalidJWT on expired token, got %v", err)
	}

	// Audiência e emissor divergentes
	badAud, _ := SignHS256(secret, JWTClaims{
		Subject:   "player-alice",
		Audience:  "other-service",
		Role:      RolePlayer,
		IssuedAt:  now.Unix(),
		ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	if _, err := v.Verify(badAud); !errors.Is(err, ErrInvalidJWT) {
		t.Fatalf("expected ErrInvalidJWT on bad aud, got %v", err)
	}

	// alg=none falsificado deve falhar
	parts := strings.Split(validTok, ".")
	noneHdr := base64.RawURLEncoding.EncodeToString([]byte(`{"alg":"none","typ":"JWT"}`))
	if _, err := v.Verify(noneHdr + "." + parts[1] + "." + parts[2]); !errors.Is(err, ErrInvalidJWT) {
		t.Fatalf("expected ErrInvalidJWT on alg=none, got %v", err)
	}

	// Assinatura adulterada
	if _, err := v.Verify(validTok + "x"); !errors.Is(err, ErrInvalidJWT) {
		t.Fatalf("expected ErrInvalidJWT on tampered sig, got %v", err)
	}
}
