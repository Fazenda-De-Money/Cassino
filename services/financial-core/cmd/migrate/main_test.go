package main

import (
	"context"
	"testing"
)

func TestRunCLIValidatesActionsAndEnvFailClosed(t *testing.T) {
	t.Setenv("MIGRATION_DATABASE_URL", "")
	t.Setenv("DATABASE_URL", "")

	if code := runCLI(context.Background(), "invalid-action", false); code != 2 {
		t.Fatalf("expected exit code 2 for invalid action, got %d", code)
	}
	if code := runCLI(context.Background(), "rotate-passwords", false); code != 2 {
		t.Fatalf("expected exit code 2 without DB URL, got %d", code)
	}
	if code := runCLIWithOptions(context.Background(), "rotate-passwords", false, false); code != 2 {
		t.Fatalf("expected exit code 2 without DB URL under strict options, got %d", code)
	}
}
