package securitylab_test

import (
	"fmt"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"
)

func TestMain(m *testing.M) {
	if os.Getenv("SEC_LAB_SKIP_AUTO_LIFECYCLE") == "true" {
		os.Exit(m.Run())
	}

	host := envOr("SEC_LAB_PGHOST", "127.0.0.1")
	port := envOr("SEC_LAB_PGPORT", "5435")
	startedHere := false

	conn, err := net.DialTimeout("tcp", net.JoinHostPort(host, port), 500*time.Millisecond)
	if err == nil {
		_ = conn.Close()
	} else {
		scriptPath, absErr := filepath.Abs(filepath.Join("..", "rls", "lab_lifecycle.sh"))
		if absErr == nil {
			initCmd := exec.Command(scriptPath, "init")
			if out, initErr := initCmd.CombinedOutput(); initErr != nil {
				fmt.Fprintf(os.Stderr, "security-lab auto-init warning: %v\n%s\n", initErr, string(out))
			} else {
				startedHere = true
			}
		}
	}

	code := m.Run()

	if startedHere {
		if scriptPath, absErr := filepath.Abs(filepath.Join("..", "rls", "lab_lifecycle.sh")); absErr == nil {
			_ = exec.Command(scriptPath, "stop").Run()
		}
	}
	os.Exit(code)
}
