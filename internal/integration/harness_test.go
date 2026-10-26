package integration_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"
)

type liveFCHarness struct {
	t           *testing.T
	pgDataDir   string
	pgSockDir   string
	pgPort      int
	fcURL       string
	fcCmd       *exec.Cmd
	clientKey   string
	adminKey    string
	tokenSecret string
	httpCli     *http.Client
}

func allocFreeLoopbackPort(t *testing.T) int {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen free port: %v", err)
	}
	port := ln.Addr().(*net.TCPAddr).Port
	_ = ln.Close()
	return port
}

func startEphemeralFinancialCore(t *testing.T) *liveFCHarness {
	t.Helper()
	for _, bin := range []string{"initdb", "pg_ctl", "createdb", "go"} {
		if _, err := exec.LookPath(bin); err != nil {
			t.Skipf("required tool %q not installed: %v", bin, err)
		}
	}
	fcRepoDir := filepath.Clean(filepath.Join("..", "..", "..", "core-zero-financial-core"))
	if _, err := os.Stat(filepath.Join(fcRepoDir, "cmd", "core-zero", "main.go")); err != nil {
		t.Skipf("financial core repo not found at %s: %v", fcRepoDir, err)
	}

	tmpDir := t.TempDir()
	pgData := filepath.Join(tmpDir, "pgdata")
	pgLog := filepath.Join(tmpDir, "postgres.log")
	pgSock, err := os.MkdirTemp("", "czpg-*")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.RemoveAll(pgSock) })

	pgPort := allocFreeLoopbackPort(t)
	fcPort := allocFreeLoopbackPort(t)

	runCmdOrFatal(t, tmpDir, nil, "initdb", "-D", pgData, "-U", "corezero", "--auth=trust", "-E", "UTF8")
	pgOpts := fmt.Sprintf("-k %s -h 127.0.0.1 -p %d -c synchronous_commit=on -c fsync=on", pgSock, pgPort)
	runCmdOrFatal(t, tmpDir, nil, "pg_ctl", "-D", pgData, "-l", pgLog, "-o", pgOpts, "start")
	t.Cleanup(func() {
		stopCmd := exec.Command("pg_ctl", "-D", pgData, "-m", "fast", "stop")
		_ = stopCmd.Run()
	})
	runCmdOrFatal(t, tmpDir, nil, "createdb", "-h", "127.0.0.1", "-p", fmt.Sprintf("%d", pgPort), "-U", "corezero", "corezero")

	fcBin := filepath.Join(tmpDir, "core-zero-fc")
	buildCmd := exec.Command("go", "build", "-o", fcBin, "./cmd/core-zero")
	buildCmd.Dir = fcRepoDir
	if out, err := buildCmd.CombinedOutput(); err != nil {
		t.Fatalf("build core-zero-financial-core failed: %v\n%s", err, string(out))
	}

	clientKey := "fc-client-key-local-06c"
	adminKey := "fc-admin-key-local-06c"
	tokenSecret := "fc-hs256-test-secret-07b-32bytes"
	fcAddr := fmt.Sprintf("127.0.0.1:%d", fcPort)
	fcURL := "http://" + fcAddr
	fcLogFile, err := os.Create(filepath.Join(tmpDir, "fc.log"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = fcLogFile.Close() })

	fcCmd := exec.Command(fcBin)
	fcCmd.Dir = tmpDir
	fcCmd.Stdout = fcLogFile
	fcCmd.Stderr = fcLogFile
	fcCmd.Env = append(os.Environ(),
		fmt.Sprintf("DATABASE_URL=postgres://corezero@127.0.0.1:%d/corezero?sslmode=disable", pgPort),
		"HTTP_ADDR="+fcAddr,
		"REDIS_ADDR=",
		"CORE_ZERO_CLIENT_API_KEY=" + clientKey,
		"CORE_ZERO_ADMIN_API_KEY=" + adminKey,
		"CORE_ZERO_TOKEN_SECRET=" + tokenSecret,
		"CORE_ZERO_TOKEN_ISSUER=core-zero-pam",
		"CORE_ZERO_TOKEN_AUDIENCE=core-zero-financial-core",
		"CORE_ZERO_ALLOW_INSECURE_DEV=false",
	)
	if err := fcCmd.Start(); err != nil {
		t.Fatalf("start core-zero-fc: %v", err)
	}
	t.Cleanup(func() {
		if fcCmd.Process != nil {
			_ = fcCmd.Process.Signal(syscall.SIGTERM)
			done := make(chan error, 1)
			go func() { done <- fcCmd.Wait() }()
			select {
			case <-done:
			case <-time.After(3 * time.Second):
				_ = fcCmd.Process.Kill()
				<-done
			}
		}
	})

	h := &liveFCHarness{
		t:           t,
		pgDataDir:   pgData,
		pgSockDir:   pgSock,
		pgPort:      pgPort,
		fcURL:       fcURL,
		fcCmd:       fcCmd,
		clientKey:   clientKey,
		adminKey:    adminKey,
		tokenSecret: tokenSecret,
		httpCli:     &http.Client{Timeout: 5 * time.Second},
	}
	h.waitReady(10*time.Second, filepath.Join(tmpDir, "fc.log"))
	return h
}

func runCmdOrFatal(t *testing.T, dir string, env []string, name string, args ...string) {
	t.Helper()
	cmd := exec.Command(name, args...)
	cmd.Dir = dir
	if env != nil {
		cmd.Env = env
	}
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("%s %v failed: %v\n%s", name, args, err, string(out))
	}
}

func (h *liveFCHarness) waitReady(timeout time.Duration, logPath string) {
	h.t.Helper()
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		resp, err := h.httpCli.Get(h.fcURL + "/readyz")
		if err == nil {
			_ = resp.Body.Close()
			if resp.StatusCode == http.StatusOK {
				return
			}
		}
		time.Sleep(100 * time.Millisecond)
	}
	rawLog, _ := os.ReadFile(logPath)
	h.t.Fatalf("financial core not ready within %s; log:\n%s", timeout, string(rawLog))
}

func (h *liveFCHarness) stopFinancialCore() {
	if h.fcCmd != nil && h.fcCmd.Process != nil {
		_ = h.fcCmd.Process.Signal(syscall.SIGTERM)
		_ = h.fcCmd.Wait()
		h.fcCmd = nil
	}
}

func (h *liveFCHarness) fcJSON(method, path, apiKey, idemKey string, body any) (int, []byte) {
	h.t.Helper()
	var reader io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			h.t.Fatal(err)
		}
		reader = bytes.NewReader(raw)
	}
	req, err := http.NewRequestWithContext(context.Background(), method, h.fcURL+path, reader)
	if err != nil {
		h.t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	if apiKey != "" {
		req.Header.Set("X-API-Key", apiKey)
	}
	if idemKey != "" {
		req.Header.Set("Idempotency-Key", idemKey)
	}
	resp, err := h.httpCli.Do(req)
	if err != nil {
		h.t.Fatalf("fc %s %s failed: %v", method, path, err)
	}
	defer resp.Body.Close()
	data, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, data
}

func (h *liveFCHarness) createWalletAndGrant(ownerID string, amount int64) string {
	h.t.Helper()
	code, raw := h.fcJSON(http.MethodPost, "/v1/wallets", h.clientKey, "cw-"+ownerID, map[string]any{
		"owner_id": ownerID,
		"currency": "FCRED",
	})
	if code != http.StatusCreated && code != http.StatusOK {
		h.t.Fatalf("create wallet %s failed (%d): %s", ownerID, code, string(raw))
	}
	var w struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(raw, &w); err != nil || w.ID == "" {
		h.t.Fatalf("parse wallet response: %v (%s)", err, string(raw))
	}
	if amount > 0 {
		code, raw = h.fcJSON(http.MethodPost, "/v1/grants", h.adminKey, "grant-"+ownerID, map[string]any{
			"wallet_id":    w.ID,
			"amount":       amount,
			"reference_id": "init-" + ownerID,
			"description":  "initial experimental credits",
		})
		if code != http.StatusCreated && code != http.StatusOK {
			h.t.Fatalf("grant %s failed (%d): %s", ownerID, code, string(raw))
		}
	}
	return w.ID
}

func (h *liveFCHarness) getOwnerBalance(ownerID string) (available, reserved int64) {
	h.t.Helper()
	code, raw := h.fcJSON(http.MethodGet, "/v1/owners/"+strings.TrimSpace(ownerID)+"/wallet?currency=FCRED", h.adminKey, "", nil)
	if code != http.StatusOK {
		h.t.Fatalf("get owner wallet %s (%d): %s", ownerID, code, string(raw))
	}
	var dto struct {
		AvailableBalance int64 `json:"available_balance"`
		ReservedBalance  int64 `json:"reserved_balance"`
	}
	if err := json.Unmarshal(raw, &dto); err != nil {
		h.t.Fatal(err)
	}
	return dto.AvailableBalance, dto.ReservedBalance
}

func (h *liveFCHarness) runReconciliation() (status string, discrepancyCount int32) {
	h.t.Helper()
	code, raw := h.fcJSON(http.MethodPost, "/v1/reconciliations", h.adminKey, "", nil)
	if code != http.StatusCreated && code != http.StatusOK {
		h.t.Fatalf("reconciliation failed (%d): %s", code, string(raw))
	}
	var rep struct {
		Status           string `json:"status"`
		DiscrepancyCount int32  `json:"discrepancy_count"`
	}
	if err := json.Unmarshal(raw, &rep); err != nil {
		h.t.Fatal(err)
	}
	return rep.Status, rep.DiscrepancyCount
}
