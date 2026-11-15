package view_test

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"core-zero/internal/auth"
	"core-zero/internal/engine"
	"core-zero/internal/mathsdk"
	"core-zero/internal/model"
	"core-zero/internal/view"
)

func TestPlayerRoundViewAllowlist_StripsInternalAndSecretFields(t *testing.T) {
	rec := &engine.RoundRecord{
		RoundID:              "round-dto-1",
		SessionID:            "sess-1",
		PlayerID:             "player-a",
		ModelID:              "coinflip",
		ModelVersion:         "v1.0.0",
		ModelSpecDigest:      "digest123",
		Stake:                500,
		BetParams:            map[string]any{"choice": "CARA"},
		ParamsDigest:         "internal-params-digest",
		State:                engine.StateSettled,
		ReservationID:        "res_internal_id",
		SeedID:               "seed_internal_id",
		ServerSeedHash:       "abc",
		ClientSeed:           "client-seed",
		Nonce:                1,
		Outcome:              &model.Outcome{ModelID: "coinflip", Label: "WIN_MATCH", Value: "CARA", Won: true, MultiplierNum: 196, MultiplierDen: 100},
		Payout:               980,
		OutcomeIntegrityHash: "hash-outcome",
		CreatedAtUTC:         "2026-12-03T00:00:00Z",
		UpdatedAtUTC:         "2026-12-03T00:00:01Z",
		LastError:            "internal stack detail must never leak",
	}

	// Bloqueia acesso cruzado de outro jogador ou sessão.
	if _, err := view.FromRoundForPlayer(rec, "player-b", "sess-1"); !errors.Is(err, view.ErrViewAccessDenied) {
		t.Fatalf("esperado ErrViewAccessDenied para outro jogador, obtido %v", err)
	}
	if _, err := view.FromRoundForPlayer(rec, "player-a", "sess-2"); !errors.Is(err, view.ErrViewAccessDenied) {
		t.Fatalf("esperado ErrViewAccessDenied para outra sessão, obtido %v", err)
	}

	pv, err := view.FromRoundForPlayer(rec, "player-a", "sess-1")
	if err != nil {
		t.Fatal(err)
	}
	raw, err := json.Marshal(pv)
	if err != nil {
		t.Fatal(err)
	}
	var m map[string]any
	if err := json.Unmarshal(raw, &m); err != nil {
		t.Fatal(err)
	}

	allowed := map[string]bool{
		"round_id": true, "session_id": true, "player_id": true,
		"model_id": true, "model_version": true, "model_spec_digest": true,
		"state": true, "stake": true, "payout": true, "bet_params": true,
		"server_seed_hash": true, "client_seed": true, "nonce": true,
		"outcome": true, "outcome_integrity_hash": true,
		"created_at_utc": true, "updated_at_utc": true,
	}
	for k := range m {
		if !allowed[k] {
			t.Fatalf("campo fora da allowlist em PlayerRoundView: %q", k)
		}
	}
	for _, forbidden := range []string{"last_error", "reservation_id", "params_digest", "seed_id", "server_seed", "token", "token_hash"} {
		if _, leaked := m[forbidden]; leaked {
			t.Fatalf("campo proibido %q vazou em PlayerRoundView", forbidden)
		}
	}

	av, err := view.FromRoundForAdmin(rec)
	if err != nil || av.ReservationID != "res_internal_id" || av.ParamsDigest != "internal-params-digest" {
		t.Fatalf("AdminRoundView inválido: %+v (%v)", av, err)
	}
}

func TestVerificationAndPublicModelAndSessionViews(t *testing.T) {
	rawSeed := make([]byte, 32)
	for i := range rawSeed {
		rawSeed[i] = byte(i + 1)
	}
	seedHex := hex.EncodeToString(rawSeed)
	sum := sha256.Sum256(rawSeed)
	seedHash := hex.EncodeToString(sum[:])

	rec := &engine.RoundRecord{
		RoundID:        "r-v-1",
		SessionID:      "s-v-1",
		PlayerID:       "p-v-1",
		ModelID:        "coinflip",
		ModelVersion:   "v1.0.0",
		ServerSeedHash: seedHash,
		ClientSeed:     "cs",
		Nonce:          1,
		Outcome:        &model.Outcome{Won: true},
	}

	// Rejeita semente revelada que não bate com ServerSeedHash.
	if _, err := view.FromRoundForVerification(rec, hex.EncodeToString(make([]byte, 32))); !errors.Is(err, view.ErrSeedMismatch) {
		t.Fatalf("esperado ErrSeedMismatch para semente incompatível, obtido %v", err)
	}

	// Sem revelação ainda: verifiable_now=false e sem campo revealed_server_seed.
	pre, err := view.FromRoundForVerification(rec, "")
	if err != nil || pre.VerifiableNow || pre.RevealedServerSeed != "" {
		t.Fatalf("estado pré-revelação inesperado: %+v (%v)", pre, err)
	}

	// Com revelação válida: verifiable_now=true.
	post, err := view.FromRoundForVerification(rec, seedHex)
	if err != nil || !post.VerifiableNow || post.RevealedServerSeed != seedHex {
		t.Fatalf("estado pós-revelação inesperado: %+v (%v)", post, err)
	}

	specs, err := mathsdk.Catalog(model.NewDefaultRegistry())
	if err != nil {
		t.Fatal(err)
	}
	pub := view.FromModelSpec(specs[0])
	if !pub.ExperimentalOnly || pub.SpecDigest == "" {
		t.Fatalf("PublicModelView incompleto: %+v", pub)
	}

	sv := view.FromSession(auth.Session{
		SessionID:    "sess-x",
		PlayerID:     "player-x",
		ActiveSeedID: "seed-x",
		SeedIDs:      []string{"seed-x"},
		CreatedAt:    time.Now().UTC(),
		ExpiresAt:    time.Now().UTC().Add(time.Hour),
	})
	rawSess, _ := json.Marshal(sv)
	var sessMap map[string]any
	_ = json.Unmarshal(rawSess, &sessMap)
	if _, ok := sessMap["token"]; ok {
		t.Fatal("SessionPublicView não pode expor token")
	}
}
