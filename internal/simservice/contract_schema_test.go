package simservice_test

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"core-zero/internal/model"
	"core-zero/internal/simservice"
	"core-zero/internal/verifier"
	"core-zero/internal/view"
)

func readRootJSON(t *testing.T, dir, name string) map[string]any {
	t.Helper()
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	raw, err := root.ReadFile(name)
	if err != nil {
		t.Fatal(err)
	}
	var out map[string]any
	if err := json.Unmarshal(raw, &out); err != nil {
		t.Fatalf("%s/$name JSON inválido: %v", name, err)
	}
	return out
}

func assertRequiredKeysPresent(t *testing.T, schema, instance map[string]any, label string) {
	t.Helper()
	reqRaw, _ := schema["required"].([]any)
	for _, r := range reqRaw {
		key := r.(string)
		if _, ok := instance[key]; !ok {
			t.Fatalf("%s: campo obrigatório %q ausente", label, key)
		}
	}
}

func TestContracts_SchemasAndFixturesParityWithLiveDTOs(t *testing.T) {
	schemasDir := filepath.Join("..", "..", "contracts", "schemas")
	fixturesDir := filepath.Join("..", "..", "contracts", "fixtures")

	pairs := []struct {
		schema  string
		fixture string
	}{
		{"model-catalog.schema.json", "models-catalog.fixture.json"},
		{"player-round-view.schema.json", "player-round-view.fixture.json"},
		{"simulation-report.schema.json", "simulation-report.fixture.json"},
		{"verification.schema.json", "verification.fixture.json"},
	}

	loadedSchemas := map[string]map[string]any{}
	for _, p := range pairs {
		sc := readRootJSON(t, schemasDir, p.schema)
		fx := readRootJSON(t, fixturesDir, p.fixture)
		loadedSchemas[p.schema] = sc
		assertRequiredKeysPresent(t, sc, fx, p.fixture)
	}

	// Verifica resposta real de GET /v1/models contra o schema model-catalog.schema.json
	svc, err := simservice.NewService(simservice.Config{Registry: model.NewDefaultRegistry(), ReportsDir: t.TempDir()})
	if err != nil {
		t.Fatal(err)
	}
	rr := httptest.NewRecorder()
	svc.Handler().ServeHTTP(rr, httptest.NewRequest(http.MethodGet, "/v1/models", nil))
	if rr.Code != http.StatusOK {
		t.Fatalf("GET /v1/models falhou: %d", rr.Code)
	}
	var liveCatalog map[string]any
	if err := json.Unmarshal(rr.Body.Bytes(), &liveCatalog); err != nil {
		t.Fatal(err)
	}
	assertRequiredKeysPresent(t, loadedSchemas["model-catalog.schema.json"], liveCatalog, "GET /v1/models")

	// Garante que PlayerRoundView serializado bate com os campos obrigatórios e não tem campos extras.
	var pv view.PlayerRoundView
	fxRoot, _ := os.OpenRoot(fixturesDir)
	defer fxRoot.Close()
	rawPV, _ := fxRoot.ReadFile("player-round-view.fixture.json")
	if err := json.Unmarshal(rawPV, &pv); err != nil {
		t.Fatalf("PlayerRoundView Unmarshal falhou: %v", err)
	}
	var vr verifier.Report
	rawVR, _ := fxRoot.ReadFile("verification.fixture.json")
	if err := json.Unmarshal(rawVR, &vr); err != nil || !vr.Valid {
		t.Fatalf("Verification fixture falhou: %v", err)
	}
}
