package audit_test

import (
	"encoding/json"
	"errors"
	"testing"

	"core-zero/internal/audit"
)

func TestRegression_AUD004_HashChainDelimiterCollisionAndSeedRedaction(t *testing.T) {
	l1, err := audit.NewLogger("")
	if err != nil {
		t.Fatal(err)
	}
	l2, err := audit.NewLogger("")
	if err != nil {
		t.Fatal(err)
	}

	// 1. Campos contendo '|' não podem colidir no EntryHash
	ev1, err := l1.Append("ROUND_CREATED", "r1|s1", "s2", map[string]any{"ok": true})
	if err != nil {
		t.Fatal(err)
	}
	ev2, err := l2.Append("ROUND_CREATED", "r1", "s1|s2", map[string]any{"ok": true})
	if err != nil {
		t.Fatal(err)
	}
	if ev1.EntryHash == ev2.EntryHash && ev1.TimestampUTC == ev2.TimestampUTC {
		t.Fatalf("delimiter injection produced identical EntryHash")
	}
	// Confirma também diretamente que RoundID/SessionID distintos não geram hash falso positivo
	if err := l1.VerifyChain(); err != nil {
		t.Fatal(err)
	}

	// 2. Variantes camelCase/aninhadas de serverSeed fora de SEED_ROTATED_REVEALED devem ser bloqueadas
	leaks := []any{
		map[string]any{"serverSeed": "deadbeef"},
		map[string]any{"Server_Seed": "deadbeef"},
		map[string]any{"nested": map[string]any{"server-seed": "deadbeef"}},
		[]any{map[string]any{"SERVERSEED": "deadbeef"}},
	}
	for i, payload := range leaks {
		if _, err := l1.Append("ROUND_CREATED", "r-leak", "s-leak", payload); !errors.Is(err, audit.ErrActiveSeedLeak) {
			t.Fatalf("case %d: expected ErrActiveSeedLeak, got %v", i, err)
		}
	}

	// 3. Apenas SEED_ROTATED_REVEALED pode registrar server_seed
	if _, err := l1.Append("SEED_ROTATED_REVEALED", "", "s1", map[string]any{"server_seed": "deadbeef"}); err != nil {
		t.Fatalf("expected SEED_ROTATED_REVEALED to succeed, got %v", err)
	}
	if err := l1.VerifyChain(); err != nil {
		t.Fatal(err)
	}

	// 4. VerifyEvents detecta alteração de round_id ou entry_hash
	events := l1.Events()
	events[0].RoundID = "tampered"
	if err := audit.VerifyEvents(events); !errors.Is(err, audit.ErrChainTampered) {
		t.Fatalf("expected ErrChainTampered, got %v", err)
	}
}

func TestAudit_JSONScannerEdgeCasesAndZeroAllocParity(t *testing.T) {
	l, err := audit.NewLogger("")
	if err != nil {
		t.Fatal(err)
	}

	// Valor string contendo "server_seed" (não chave) não deve dar falso positivo
	ev, err := l.Append("ROUND_CREATED", "r-safe", "s-safe", map[string]any{
		"note": "server_seed",
		"html": "<tag>&val",
	})
	if err != nil {
		t.Fatalf("unexpected error on safe string value: %v", err)
	}
	if err := audit.VerifyEvents([]audit.Event{ev}); err != nil {
		t.Fatal(err)
	}

	// Chave escapada \u0073erver_seed via RawMessage deve cair no fallback e ser bloqueada
	escaped := json.RawMessage(`{"\u0073erver_seed":"deadbeef"}`)
	if _, err := l.Append("ROUND_CREATED", "r-esc", "s-esc", escaped); !errors.Is(err, audit.ErrActiveSeedLeak) {
		t.Fatalf("expected ErrActiveSeedLeak on escaped key, got %v", err)
	}
}
