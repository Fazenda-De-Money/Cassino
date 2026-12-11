package db

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/pem"
	"errors"
	"math/big"
	"net"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
)

func TestBuildPoolConfigStrictTLSValidation(t *testing.T) {
	cases := []struct {
		name    string
		dsn     string
		wantErr bool
	}{
		{"rejects_disable", "postgres://cz_fc_runtime:secret@db.example.supabase.co:5432/postgres?sslmode=disable", true},
		{"rejects_require_without_ca", "postgres://cz_fc_runtime:secret@db.example.supabase.co:5432/postgres?sslmode=require", true},
		{"rejects_missing_sslmode", "postgres://cz_fc_runtime:secret@db.example.supabase.co:5432/postgres", true},
		{"accepts_verify_full", "postgres://cz_fc_runtime.ref:secret@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=verify-full", false},
		{"accepts_verify_ca", "postgres://cz_fc_runtime:secret@db.example.supabase.co:5432/postgres?sslmode=verify-ca", false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			opts := PoolOptions{MaxConns: 8, MinConns: 1, RequireTLS: true, ForbidPostgresRole: true}
			cfg, err := BuildPoolConfig(tc.dsn, opts)
			if tc.wantErr {
				if err == nil {
					t.Fatalf("expected error for %s, got nil", tc.name)
				}
				return
			}
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if cfg.MaxConns != 8 || cfg.MinConns != 1 {
				t.Fatalf("unexpected pool limits: max=%d min=%d", cfg.MaxConns, cfg.MinConns)
			}
		})
	}
}

func TestBuildPoolConfigForbidsAdminRolesIncludingSupavisor(t *testing.T) {
	forbidden := []string{
		"postgres://postgres:secret@127.0.0.1:5432/postgres?sslmode=verify-full",
		"postgres://postgres.nwuoaknmmrlgxkzdzunv:secret@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=verify-full",
		"postgres://service_role.proj:secret@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=verify-full",
		"postgres://supabase_admin:secret@127.0.0.1:5432/postgres?sslmode=verify-full",
	}
	for _, dsn := range forbidden {
		if _, err := BuildPoolConfig(dsn, PoolOptions{RequireTLS: true, ForbidPostgresRole: true}); err == nil {
			t.Fatalf("expected managed admin role rejection for %s", SanitizeDSN(dsn))
		}
	}

	okDSN := "postgres://cz_fc_runtime.nwuoaknmmrlgxkzdzunv:secret@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=verify-full"
	if _, err := BuildPoolConfig(okDSN, PoolOptions{RequireTLS: true, ForbidPostgresRole: true}); err != nil {
		t.Fatalf("expected cz_fc_runtime.<ref> allowed, got: %v", err)
	}
}

func TestBuildPoolConfigRootCAAndRuntimeParams(t *testing.T) {
	certPath := writeSelfSignedTestCA(t)
	dsn := "postgres://cz_fc_runtime:secret@127.0.0.1:5437/corezero?sslmode=verify-full"
	opts := PoolOptions{
		MaxConns:           8,
		MinConns:           1,
		ConnectTimeout:     10 * time.Second,
		StatementTimeoutMS: 15000,
		LockTimeoutMS:      5000,
		IdleInTxTimeoutMS:  15000,
		QueryExecMode:      "simple_protocol",
		RequireTLS:         true,
		SSLRootCert:        certPath,
		ForbidPostgresRole: true,
		ApplicationName:    "core-zero-test",
	}
	cfg, err := BuildPoolConfig(dsn, opts)
	if err != nil {
		t.Fatalf("BuildPoolConfig failed: %v", err)
	}
	if cfg.ConnConfig.TLSConfig == nil || cfg.ConnConfig.TLSConfig.RootCAs == nil {
		t.Fatalf("expected RootCAs configured")
	}
	if cfg.ConnConfig.TLSConfig.MinVersion < tls.VersionTLS12 {
		t.Fatalf("expected TLS >= 1.2")
	}
	if cfg.ConnConfig.DefaultQueryExecMode != pgx.QueryExecModeSimpleProtocol {
		t.Fatalf("expected simple_protocol, got %v", cfg.ConnConfig.DefaultQueryExecMode)
	}
	if cfg.ConnConfig.ConnectTimeout != 10*time.Second {
		t.Fatalf("unexpected connect timeout: %v", cfg.ConnConfig.ConnectTimeout)
	}
	if cfg.ConnConfig.RuntimeParams["statement_timeout"] != "15000" ||
		cfg.ConnConfig.RuntimeParams["lock_timeout"] != "5000" ||
		cfg.ConnConfig.RuntimeParams["idle_in_transaction_session_timeout"] != "15000" ||
		cfg.ConnConfig.RuntimeParams["application_name"] != "core-zero-test" {
		t.Fatalf("unexpected runtime params: %+v", cfg.ConnConfig.RuntimeParams)
	}

	badCert := filepath.Join(t.TempDir(), "bad.pem")
	if err := os.WriteFile(badCert, []byte("not-a-cert"), 0o600); err != nil {
		t.Fatal(err)
	}
	opts.SSLRootCert = badCert
	if _, err := BuildPoolConfig(dsn, opts); err == nil {
		t.Fatalf("expected error on invalid PEM")
	}
}

func TestSanitizeAndRedactErrorNeverLeaksPassword(t *testing.T) {
	secret := "Sup3rS3cret#123"
	dsn := "postgres://cz_fc_runtime:Sup3rS3cret%23123@db.host.internal:5432/postgres?sslmode=verify-full"
	san := SanitizeDSN(dsn)
	if strings.Contains(san, "Sup3rS3cret") {
		t.Fatalf("SanitizeDSN leaked password: %s", san)
	}
	err := RedactError(errors.New("dial failed for "+dsn+" password="+secret), dsn)
	if strings.Contains(err.Error(), "Sup3rS3cret") {
		t.Fatalf("RedactError leaked password: %v", err)
	}
}

func writeSelfSignedTestCA(t *testing.T) string {
	t.Helper()
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	tmpl := &x509.Certificate{
		SerialNumber:          big.NewInt(1),
		Subject:               pkix.Name{CommonName: "core-zero-test-ca"},
		NotBefore:             time.Now().Add(-time.Hour),
		NotAfter:              time.Now().Add(time.Hour),
		KeyUsage:              x509.KeyUsageCertSign | x509.KeyUsageCRLSign,
		BasicConstraintsValid: true,
		IsCA:                  true,
		IPAddresses:           []net.IP{net.ParseIP("127.0.0.1")},
	}
	der, err := x509.CreateCertificate(rand.Reader, tmpl, tmpl, &key.PublicKey, key)
	if err != nil {
		t.Fatal(err)
	}
	pemBytes := pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der})
	path := filepath.Join(t.TempDir(), "ca.pem")
	if err := os.WriteFile(path, pemBytes, 0o600); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestBuildPoolConfigRejectsStaticMigrationDefaultPasswords(t *testing.T) {
	staticDSNs := []string{
		"postgres://cz_fc_runtime:cz-fc-15a1-local-scram@127.0.0.1:5432/postgres?sslmode=disable",
		"postgres://cz_fc_runtime:cz-fc-06a-local-scram@127.0.0.1:5432/postgres?sslmode=disable",
	}
	for _, dsn := range staticDSNs {
		_, err := BuildPoolConfig(dsn, PoolOptions{ForbidPostgresRole: true})
		if err == nil {
			t.Fatalf("expected static default password rejection for %s", SanitizeDSN(dsn))
		}
		if strings.Contains(err.Error(), "local-scram") {
			t.Fatalf("error leaked password fragment: %v", err)
		}
	}

	rotatedDSN := "postgres://cz_fc_runtime:rotated-ephemeral-secret@127.0.0.1:5432/postgres?sslmode=disable"
	if _, err := BuildPoolConfig(rotatedDSN, PoolOptions{ForbidPostgresRole: true}); err != nil {
		t.Fatalf("expected rotated password allowed, got: %v", err)
	}
}
