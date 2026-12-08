package httpapi

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"
	"time"

	"core-zero/internal/auth"
	"core-zero/internal/model"
	"core-zero/internal/verifier"
	"core-zero/internal/view"
)

func TestHTTPAPI_CrashFlightLifecycleAndProvablyFairVerify(t *testing.T) {
	env := newHTTPTestEnv(t, 10)

	rr := doJSONReq(t, env.handler, http.MethodPost, "/v1/sessions", map[string]any{"player_id": "player-1"}, nil)
	if rr.Code != http.StatusCreated {
		t.Fatalf("criar sessão: %d %s", rr.Code, rr.Body.String())
	}
	var created struct {
		Session      auth.Session `json:"session"`
		SessionToken string       `json:"session_token"`
	}
	if err := json.NewDecoder(rr.Body).Decode(&created); err != nil {
		t.Fatal(err)
	}
	sid := created.Session.SessionID
	auth := map[string]string{"X-Session-Token": created.SessionToken, "X-Session-ID": sid}

	bet := doJSONReq(t, env.handler, http.MethodPost, "/v1/crash/rounds", map[string]any{
		"round_id": "crash-http-1", "session_id": sid, "stake": 1_000,
	}, map[string]string{"X-Session-Token": created.SessionToken})
	if bet.Code != http.StatusOK {
		t.Fatalf("decolagem: %d %s", bet.Code, bet.Body.String())
	}
	if body := bet.Body.String(); strings.Contains(body, "crash_x100") || strings.Contains(body, `"outcome"`) {
		t.Fatalf("resposta em voo não pode revelar a queda: %s", body)
	}
	var flying view.CrashRoundView
	_ = json.Unmarshal(bet.Body.Bytes(), &flying)
	if flying.State != "IN_FLIGHT" || flying.StartedAtUnixMs == 0 || flying.GrowthPerMs <= 0 || flying.MinCashoutX100 != model.CrashMinCashoutX100 {
		t.Fatalf("projeção de voo incompleta: %+v", flying)
	}

	if rot := doJSONReq(t, env.handler, http.MethodPost, "/v1/sessions/"+sid+"/rotate-seed", nil, auth); rot.Code != http.StatusConflict || !strings.Contains(rot.Body.String(), "round_in_flight") {
		t.Fatalf("rotação de semente durante o voo deveria dar 409 round_in_flight: %d %s", rot.Code, rot.Body.String())
	}
	if other := doJSONReq(t, env.handler, http.MethodPost, "/v1/crash/rounds/crash-http-1/cashout", nil, map[string]string{"X-Session-ID": sid}); other.Code != http.StatusUnauthorized {
		t.Fatalf("cash-out sem token deveria dar 401, obtido %d", other.Code)
	}

	time.Sleep(150 * time.Millisecond)
	cash := doJSONReq(t, env.handler, http.MethodPost, "/v1/crash/rounds/crash-http-1/cashout", nil, auth)
	if cash.Code != http.StatusOK {
		t.Fatalf("cash-out: %d %s", cash.Code, cash.Body.String())
	}
	var done view.CrashRoundView
	_ = json.Unmarshal(cash.Body.Bytes(), &done)
	switch done.Resolution {
	case "MANUAL_CASHOUT":
		if done.CashoutX100 < model.CrashMinCashoutX100 || done.CashoutX100 > done.CrashX100 || done.Payout != done.CashoutX100*10 {
			t.Fatalf("cash-out manual inconsistente: %+v", done)
		}
	case "CRASHED":
		if done.Payout != 0 || done.CashoutX100 != 0 || done.ResolvedAtMs != done.CrashAtMs {
			t.Fatalf("queda deve liquidar zero no instante da queda: %+v", done)
		}
	default:
		t.Fatalf("voo deveria estar resolvido: %+v", done)
	}
	if done.State != "SETTLED" || done.Outcome == nil {
		t.Fatalf("voo resolvido deveria estar liquidado com outcome: %+v", done)
	}

	again := doJSONReq(t, env.handler, http.MethodGet, "/v1/crash/rounds/crash-http-1?wait_ms=0", nil, auth)
	var polled view.CrashRoundView
	_ = json.Unmarshal(again.Body.Bytes(), &polled)
	if again.Code != http.StatusOK || polled.Payout != done.Payout || polled.CrashX100 != done.CrashX100 {
		t.Fatalf("consulta após o voo deveria repetir o desfecho: %d %+v", again.Code, polled)
	}

	rot := doJSONReq(t, env.handler, http.MethodPost, "/v1/sessions/"+sid+"/rotate-seed", nil, auth)
	if rot.Code != http.StatusOK {
		t.Fatalf("rotação após o voo deveria funcionar: %d %s", rot.Code, rot.Body.String())
	}
	var rotated struct {
		RevealedServerSeed string `json:"revealed_server_seed"`
	}
	_ = json.Unmarshal(rot.Body.Bytes(), &rotated)
	ver := doJSONReq(t, env.handler, http.MethodPost, "/v1/verify", map[string]any{
		"server_seed_hex":           rotated.RevealedServerSeed,
		"expected_server_seed_hash": done.ServerSeedHash,
		"client_seed":               done.ClientSeed,
		"nonce":                     done.Nonce,
		"model_id":                  done.ModelID,
		"model_version":             done.ModelVersion,
		"expected_spec_digest":      done.ModelSpecDigest,
		"stake":                     done.Stake,
		"bet_params":                done.VerifyBetParams,
		"expected_outcome":          done.Outcome,
		"expected_payout":           done.Payout,
	}, nil)
	var report verifier.Report
	_ = json.Unmarshal(ver.Body.Bytes(), &report)
	if ver.Code != http.StatusOK || !report.Valid {
		t.Fatalf("verificação independente do voo falhou: %d %s", ver.Code, ver.Body.String())
	}
}
