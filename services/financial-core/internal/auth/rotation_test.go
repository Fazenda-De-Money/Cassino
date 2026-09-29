package auth_test

import (
	"testing"
	"time"

	"github.com/core-zero/financial-core/internal/auth"
)

func TestJWTRotationByKid(t *testing.T) {
	keys, err := auth.ParseKeySet("k1=secret-one-32-bytes-minimum-key,k2=secret-two-32-bytes-minimum-key")
	if err != nil {
		t.Fatalf("ParseKeySet: %v", err)
	}
	v := auth.NewVerifierWithKeys(keys, "legacy-default-secret-32-bytes-ok", auth.DefaultIssuer, auth.DefaultAudience)
	now := time.Now().UTC()

	for _, tc := range []struct {
		name   string
		kid    string
		secret string
		wantOK bool
	}{
		{"valid_k1", "k1", "secret-one-32-bytes-minimum-key", true},
		{"valid_k2", "k2", "secret-two-32-bytes-minimum-key", true},
		{"legacy_without_kid", "", "legacy-default-secret-32-bytes-ok", true},
		{"unknown_kid_rejected", "k99", "secret-one-32-bytes-minimum-key", false},
		{"mismatched_secret_for_kid", "k1", "secret-two-32-bytes-minimum-key", false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			tok, err := auth.SignHS256WithKid(tc.kid, tc.secret, auth.Claims{
				Subject:   "service-t2",
				Role:      auth.RolePayoutService,
				IssuedAt:  now.Add(-time.Minute).Unix(),
				ExpiresAt: now.Add(5 * time.Minute).Unix(),
			})
			if err != nil {
				t.Fatalf("SignHS256WithKid: %v", err)
			}
			p, vErr := v.Verify(tok)
			if tc.wantOK && (vErr != nil || p.Role != auth.RolePayoutService) {
				t.Fatalf("expected valid verify, got p=%+v err=%v", p, vErr)
			}
			if !tc.wantOK && vErr == nil {
				t.Fatalf("expected Verify failure for %s", tc.name)
			}
		})
	}

	if _, err := auth.ParseKeySet("invalid-no-equals"); err == nil {
		t.Fatalf("expected ParseKeySet error for malformed input")
	}
	if _, err := auth.ParseKeySet("k1=a,k1=b"); err == nil {
		t.Fatalf("expected ParseKeySet error for duplicate kid")
	}
}
