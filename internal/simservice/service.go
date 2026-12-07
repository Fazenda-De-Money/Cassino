// Package simservice expõe o Simulation Report Service isolado e somente-leitura (sem acesso a WAL, seeds ou ledger).
package simservice

import (
	"bufio"
	"bytes"
	"crypto/sha256"
	"encoding/csv"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"

	"core-zero/api"
	"core-zero/internal/mathsdk"
	"core-zero/internal/model"
	"core-zero/internal/verifier"
	"core-zero/internal/view"
)

const (
	maxVerifyBodyBytes = 1 << 20 // 1 MiB

	// Proveniência explícita para consumidores Studio / Player (T3/T4).
	DataSourceLiveReadOnly     = "LIVE_READ_ONLY"
	DataSourceSyntheticFixture = "SYNTHETIC_FIXTURE"
	DataSourceUnavailable      = "UNAVAILABLE"

	HashIntegrityDisclaimer         = "Integridade de hash e replay confirmam apenas correspondencia deterministica dos bytes/campos registrados; NAO certificam imparcialidade matematica nem seguranca criptografica do RNG."
	StatisticalConvergenceDisclaimer = "Convergencia estatistica em simulacoes (qui-quadrado, IC, variancia) detecta desvios grosseiros, mas NAO equivale a certificacao formal de seguranca criptografica do RNG."
)

var allowedLoopbackCORS = map[string]bool{
	"http://127.0.0.1:3000":      true,
	"http://localhost:3000":      true,
	"http://127.0.0.1:3002":      true,
	"http://localhost:3002":      true,
	"http://127.0.0.1:3302":      true,
	"http://player.localhost:3302": true,
}

// Config configura o serviço read-only de relatórios matemáticos e verificação independente.
type Config struct {
	Registry       *model.Registry
	ReportsDir     string
	FixturesDir    string
	AllowedOrigins []string
}

// Service disponibiliza metadados matemáticos, resultados de simulações e verificação pública em loopback.
type Service struct {
	reg            *model.Registry
	reportsDir     string
	fixturesDir    string
	allowedOrigins map[string]bool
	mux            *http.ServeMux
}

// ValidateLoopbackAddr garante bind restrito ao loopback (proíbe 0.0.0.0).
func ValidateLoopbackAddr(addr string) error {
	_, err := CanonicalLoopbackAddr(addr)
	return err
}

// CanonicalBindAddr valida o endereço de escuta em loopback estrito ou rede privada de container.
func CanonicalBindAddr(addr string, allowPrivate bool) (string, error) {
	if !allowPrivate {
		return CanonicalLoopbackAddr(addr)
	}
	host, portStr, err := net.SplitHostPort(strings.TrimSpace(addr))
	if err != nil {
		return "", fmtErrInvalidAddr(addr, err)
	}
	portNum, err := strconv.Atoi(portStr)
	if err != nil || portNum < 1 || portNum > 65535 {
		return "", errors.New("simservice: porta de bind invalida")
	}
	switch {
	case host == "":
		return net.JoinHostPort("", strconv.Itoa(portNum)), nil
	case host == "127.0.0.1" || host == "localhost" || host == "::1":
		return net.JoinHostPort(host, strconv.Itoa(portNum)), nil
	default:
		ip := net.ParseIP(host)
		if ip != nil && (ip.IsLoopback() || ip.IsPrivate()) {
			return net.JoinHostPort(ip.String(), strconv.Itoa(portNum)), nil
		}
		return "", errors.New("simservice: bind privado permite apenas loopback, IP privado RFC1918/ULA ou :porta")
	}
}

// CanonicalLoopbackAddr valida e reconstroi o endereço loopback com host e porta canonizados.
func CanonicalLoopbackAddr(addr string) (string, error) {
	host, portStr, err := net.SplitHostPort(strings.TrimSpace(addr))
	if err != nil {
		return "", fmtErrInvalidAddr(addr, err)
	}
	var canonHost string
	switch host {
	case "127.0.0.1":
		canonHost = "127.0.0.1"
	case "localhost":
		canonHost = "localhost"
	case "::1":
		canonHost = "::1"
	default:
		return "", errors.New("simservice: bind proibido fora de loopback (127.0.0.1 / localhost / ::1)")
	}
	portNum, err := strconv.Atoi(portStr)
	if err != nil || portNum < 1 || portNum > 65535 {
		return "", errors.New("simservice: porta loopback invalida")
	}
	return net.JoinHostPort(canonHost, strconv.Itoa(portNum)), nil
}

func fmtErrInvalidAddr(addr string, err error) error {
	return errors.New("simservice: endereco invalido " + addr + ": " + err.Error())
}

// NewService instancia o Simulation Report Service validando isolamento e registro congelado.
func NewService(cfg Config) (*Service, error) {
	if cfg.Registry == nil {
		return nil, errors.New("simservice: model registry is required")
	}
	dir := strings.TrimSpace(cfg.ReportsDir)
	if dir == "" {
		dir = "reports/stats"
	}
	fixDir := strings.TrimSpace(cfg.FixturesDir)
	if fixDir == "" {
		fixDir = "contracts"
	}
	origins := make(map[string]bool, len(allowedLoopbackCORS)+len(cfg.AllowedOrigins))
	for k, v := range allowedLoopbackCORS {
		origins[k] = v
	}
	for _, raw := range cfg.AllowedOrigins {
		o := strings.TrimRight(strings.TrimSpace(raw), "/")
		if o == "" || o == "*" || (!strings.HasPrefix(o, "http://") && !strings.HasPrefix(o, "https://")) {
			return nil, errors.New("simservice: origem CORS explicita http(s) obrigatoria (wildcard proibido)")
		}
		origins[o] = true
	}
	s := &Service{
		reg:            cfg.Registry,
		reportsDir:     filepath.Clean(dir),
		fixturesDir:    filepath.Clean(fixDir),
		allowedOrigins: origins,
		mux:            http.NewServeMux(),
	}
	s.registerRoutes()
	return s, nil
}

// Handler retorna o http.Handler com headers de segurança, proveniência e CORS restrito ao loopback local.
func (s *Service) Handler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Core-Zero-Data-Source", DataSourceLiveReadOnly)
		origin := strings.TrimSpace(r.Header.Get("Origin"))
		if s.allowedOrigins[origin] {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
			w.Header().Set("Access-Control-Expose-Headers", "X-Core-Zero-Data-Source, X-Core-Zero-Hash-Disclaimer")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		s.mux.ServeHTTP(w, r)
	})
}

func (s *Service) registerRoutes() {
	s.mux.HandleFunc("GET /healthz", s.handleHealthz)
	s.mux.HandleFunc("GET /readyz", s.handleReadyz)
	s.mux.HandleFunc("GET /openapi.yaml", s.handleOpenAPI)
	s.mux.HandleFunc("GET /v1/models", s.handleListModels)
	s.mux.HandleFunc("GET /v1/models/{model_id}", s.handleGetModel)
	s.mux.HandleFunc("GET /v1/models/{model_id}/distribution", s.handleModelDistribution)
	s.mux.HandleFunc("GET /v1/simulations", s.handleListSimulations)
	s.mux.HandleFunc("GET /v1/simulations/{experiment_id}", s.handleGetSimulation)
	s.mux.HandleFunc("GET /v1/simulations/{experiment_id}/export", s.handleExportSimulation)
	s.mux.HandleFunc("GET /v1/fixtures", s.handleListFixtures)
	s.mux.HandleFunc("GET /v1/fixtures/{fixture_id}", s.handleGetFixture)
	s.mux.HandleFunc("POST /v1/verify", s.handleVerify)
}

func (s *Service) handleHealthz(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"status":      "ok",
		"service":     "simulation-report-service",
		"isolated":    true,
		"data_source": DataSourceLiveReadOnly,
	})
}

func (s *Service) handleReadyz(w http.ResponseWriter, _ *http.Request) {
	specs, err := mathsdk.Catalog(s.reg)
	if err != nil {
		w.Header().Set("X-Core-Zero-Data-Source", DataSourceUnavailable)
		writeError(w, http.StatusServiceUnavailable, "catalog_unavailable", err.Error())
		return
	}
	exps := s.scanSimulations()
	reportsAvailable := len(exps) > 0
	expStatus := DataSourceUnavailable
	if reportsAvailable {
		expStatus = DataSourceLiveReadOnly
	}
	fixturesAvailable := len(s.scanFixtures()) > 0
	writeJSON(w, http.StatusOK, map[string]any{
		"status":             "ready",
		"data_source":        DataSourceLiveReadOnly,
		"models_count":       len(specs),
		"reports_available":  reportsAvailable,
		"experiments_status": expStatus,
		"fixtures_available": fixturesAvailable,
		"wal_isolated":       true,
	})
}

func (s *Service) handleOpenAPI(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "application/yaml; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(api.SimReportOpenAPI)
}

func (s *Service) handleListModels(w http.ResponseWriter, _ *http.Request) {
	specs, err := mathsdk.Catalog(s.reg)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "catalog_error", err.Error())
		return
	}
	views := make([]view.PublicModelView, 0, len(specs))
	for _, spec := range specs {
		views = append(views, view.FromModelSpec(spec))
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"currency":          model.Currency,
		"experimental_only": true,
		"models":            views,
	})
}

func (s *Service) handleGetModel(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("model_id"))
	ver := strings.TrimSpace(r.URL.Query().Get("version"))
	spec, err := mathsdk.FindModelSpec(s.reg, id, ver)
	if err != nil {
		writeError(w, http.StatusNotFound, "model_not_found", err.Error())
		return
	}
	writeJSON(w, http.StatusOK, view.FromModelSpec(spec))
}

func (s *Service) handleModelDistribution(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("model_id"))
	ver := strings.TrimSpace(r.URL.Query().Get("version"))
	spec, err := mathsdk.FindModelSpec(s.reg, id, ver)
	if err != nil {
		writeError(w, http.StatusNotFound, "model_not_found", err.Error())
		return
	}
	type cdfPoint struct {
		RuleID         string  `json:"rule_id"`
		Multiplier     float64 `json:"multiplier"`
		Probability    float64 `json:"probability"`
		CumulativeProb float64 `json:"cumulative_prob"`
	}
	ordered := append([]mathsdk.OutcomeDescriptor(nil), spec.PossibleOutcomes...)
	sort.Slice(ordered, func(i, j int) bool { return ordered[i].Multiplier < ordered[j].Multiplier })
	cdf := make([]cdfPoint, 0, len(ordered))
	var cum float64
	for _, od := range ordered {
		cum += od.Probability
		if cum > 1.0 {
			cum = 1.0
		} else if cum < 0 {
			cum = 0
		}
		cdf = append(cdf, cdfPoint{
			RuleID:         od.RuleID,
			Multiplier:     od.Multiplier,
			Probability:    od.Probability,
			CumulativeProb: cum,
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"data_source":            DataSourceLiveReadOnly,
		"model_id":               spec.ModelID,
		"version":                spec.Version,
		"spec_digest":            spec.SpecDigest,
		"declared_distribution":  spec.DeclaredDistribution,
		"possible_outcomes":      spec.PossibleOutcomes,
		"modes":                  spec.Modes,
		"paytable_cdf":           cdf,
		"statistical_disclaimer": StatisticalConvergenceDisclaimer,
	})
}

func validSafeExperimentID(id string) bool {
	if id == "" || len(id) > 64 {
		return false
	}
	for _, r := range id {
		isAlphaNum := (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9')
		if !isAlphaNum && r != '-' && r != '_' {
			return false
		}
	}
	return true
}

func (s *Service) scanSimulations() []map[string]any {
	expDir := filepath.Join(s.reportsDir, "experiments")
	entries, err := os.ReadDir(expDir)
	items := make([]map[string]any, 0)
	if err != nil {
		return items
	}
	root, rErr := os.OpenRoot(expDir)
	if rErr != nil {
		return items
	}
	defer root.Close()
	for _, ent := range entries {
		name := ent.Name()
		if ent.IsDir() || !strings.HasSuffix(name, ".json") || strings.HasSuffix(name, ".verification.json") {
			continue
		}
		if ent.Type()&os.ModeSymlink != 0 {
			continue
		}
		raw, readErr := root.ReadFile(name)
		if readErr != nil {
			continue
		}
		var parsed struct {
			RunMetadata map[string]any `json:"run_metadata"`
			Results     []struct {
				ModelID string `json:"model_id"`
			} `json:"results"`
		}
		if json.Unmarshal(raw, &parsed) != nil || parsed.RunMetadata == nil {
			continue
		}
		seenModels := make(map[string]bool)
		models := make([]string, 0, len(parsed.Results))
		for _, res := range parsed.Results {
			if res.ModelID != "" && !seenModels[res.ModelID] {
				seenModels[res.ModelID] = true
				models = append(models, res.ModelID)
			}
		}
		expID := strings.TrimSuffix(name, ".json")
		items = append(items, map[string]any{
			"experiment_id":           expID,
			"generated_at_utc":        parsed.RunMetadata["generated_at_utc"],
			"total_samples_processed": parsed.RunMetadata["total_samples_processed"],
			"results_count":           len(parsed.Results),
			"models":                  models,
			"data_source":             DataSourceLiveReadOnly,
		})
	}
	return items
}

func (s *Service) handleListSimulations(w http.ResponseWriter, _ *http.Request) {
	items := s.scanSimulations()
	source := DataSourceLiveReadOnly
	if len(items) == 0 {
		source = DataSourceUnavailable
		w.Header().Set("X-Core-Zero-Data-Source", DataSourceUnavailable)
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"data_source":            source,
		"statistical_disclaimer": StatisticalConvergenceDisclaimer,
		"experiments":            items,
	})
}

func (s *Service) readExperimentFile(expID, ext string) ([]byte, error) {
	if !validSafeExperimentID(expID) {
		return nil, errors.New("simservice: experiment_id invalido")
	}
	expDir := filepath.Join(s.reportsDir, "experiments")
	fileName := expID + "." + ext
	root, err := os.OpenRoot(expDir)
	if err != nil {
		return nil, err
	}
	defer root.Close()
	if info, err := root.Lstat(fileName); err == nil && info.Mode()&os.ModeSymlink != 0 {
		return nil, errors.New("simservice: symlink proibido")
	}
	return root.ReadFile(fileName)
}

func (s *Service) handleGetSimulation(w http.ResponseWriter, r *http.Request) {
	expID := strings.TrimSpace(r.PathValue("experiment_id"))
	raw, err := s.readExperimentFile(expID, "json")
	if err != nil {
		writeError(w, http.StatusNotFound, "experiment_not_found", "experimento nao encontrado")
		return
	}
	var parsed map[string]any
	if err := json.Unmarshal(raw, &parsed); err != nil {
		writeError(w, http.StatusInternalServerError, "invalid_report", "relatorio JSON malformado")
		return
	}
	writeJSON(w, http.StatusOK, parsed)
}

func (s *Service) handleExportSimulation(w http.ResponseWriter, r *http.Request) {
	expID := strings.TrimSpace(r.PathValue("experiment_id"))
	if !validSafeExperimentID(expID) {
		writeError(w, http.StatusBadRequest, "invalid_experiment_id", "experiment_id invalido")
		return
	}
	format := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("format")))
	if format == "" {
		format = "json"
	}
	if format != "json" && format != "csv" && format != "jsonl" {
		writeError(w, http.StatusBadRequest, "invalid_format", "formato suportado: json, csv, jsonl")
		return
	}
	raw, err := s.readExperimentFile(expID, format)
	if err != nil {
		writeError(w, http.StatusNotFound, "export_not_found", "artefato de exportacao nao encontrado")
		return
	}
	switch format {
	case "json":
		var parsed map[string]any
		if err := json.Unmarshal(raw, &parsed); err != nil {
			writeError(w, http.StatusInternalServerError, "invalid_report", "relatorio JSON malformado")
			return
		}
		w.Header().Set("Content-Disposition", "attachment; filename=\""+expID+".json\"")
		writeJSON(w, http.StatusOK, parsed)
	case "jsonl":
		var rows []map[string]any
		sc := bufio.NewScanner(bytes.NewReader(raw))
		sc.Buffer(make([]byte, 0, 64*1024), 4*1024*1024)
		for sc.Scan() {
			line := bytes.TrimSpace(sc.Bytes())
			if len(line) == 0 {
				continue
			}
			var obj map[string]any
			if err := json.Unmarshal(line, &obj); err != nil {
				writeError(w, http.StatusInternalServerError, "invalid_report", "linha JSONL malformada")
				return
			}
			rows = append(rows, obj)
		}
		w.Header().Set("Content-Type", "application/x-ndjson; charset=utf-8")
		w.Header().Set("Content-Disposition", "attachment; filename=\""+expID+".jsonl\"")
		w.WriteHeader(http.StatusOK)
		enc := json.NewEncoder(w)
		for _, obj := range rows {
			_ = enc.Encode(obj)
		}
	case "csv":
		records, err := csv.NewReader(bytes.NewReader(raw)).ReadAll()
		if err != nil {
			writeError(w, http.StatusInternalServerError, "invalid_report", "CSV malformado")
			return
		}
		w.Header().Set("Content-Type", "text/csv; charset=utf-8")
		w.Header().Set("Content-Disposition", "attachment; filename=\""+expID+".csv\"")
		w.WriteHeader(http.StatusOK)
		cw := csv.NewWriter(w)
		_ = cw.WriteAll(records)
	}
}

type fixtureMeta struct {
	FixtureID string `json:"fixture_id"`
	Group     string `json:"group"`
	ModelID   string `json:"model_id"`
	BookID    string `json:"book_id"`
	SHA256    string `json:"sha256"`
	Source    string `json:"data_source"`
}

func (s *Service) scanFixtures() []fixtureMeta {
	groups := []struct {
		name string
		dir  string
	}{
		{name: "frozen", dir: filepath.Join(s.fixturesDir, "presentation-fixtures")},
		{name: "projector", dir: filepath.Join(s.fixturesDir, "projector-fixtures")},
	}
	out := make([]fixtureMeta, 0, 16)
	for _, g := range groups {
		entries, err := os.ReadDir(g.dir)
		if err != nil {
			continue
		}
		root, rErr := os.OpenRoot(g.dir)
		if rErr != nil {
			continue
		}
		for _, ent := range entries {
			name := ent.Name()
			if ent.IsDir() || !strings.HasSuffix(name, ".fixture.json") || ent.Type()&os.ModeSymlink != 0 {
				continue
			}
			raw, readErr := root.ReadFile(name)
			if readErr != nil {
				continue
			}
			var parsed struct {
				BookID string `json:"book_id"`
				Model  struct {
					ModelID string `json:"model_id"`
				} `json:"model"`
			}
			if json.Unmarshal(raw, &parsed) != nil || parsed.BookID == "" {
				continue
			}
			sum := sha256.Sum256(raw)
			out = append(out, fixtureMeta{
				FixtureID: strings.TrimSuffix(name, ".fixture.json"),
				Group:     g.name,
				ModelID:   parsed.Model.ModelID,
				BookID:    parsed.BookID,
				SHA256:    hex.EncodeToString(sum[:]),
				Source:    DataSourceSyntheticFixture,
			})
		}
		_ = root.Close()
	}
	sort.Slice(out, func(i, j int) bool { return out[i].FixtureID < out[j].FixtureID })
	return out
}

func (s *Service) handleListFixtures(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("X-Core-Zero-Data-Source", DataSourceSyntheticFixture)
	w.Header().Set("X-Core-Zero-Hash-Disclaimer", HashIntegrityDisclaimer)
	fixtures := s.scanFixtures()
	writeJSON(w, http.StatusOK, map[string]any{
		"data_source":               DataSourceSyntheticFixture,
		"hash_integrity_disclaimer": HashIntegrityDisclaimer,
		"fixtures":                  fixtures,
	})
}

func (s *Service) handleGetFixture(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("fixture_id"))
	if !validSafeExperimentID(id) {
		writeError(w, http.StatusBadRequest, "invalid_fixture_id", "fixture_id invalido")
		return
	}
	groups := []struct {
		name string
		dir  string
	}{
		{name: "frozen", dir: filepath.Join(s.fixturesDir, "presentation-fixtures")},
		{name: "projector", dir: filepath.Join(s.fixturesDir, "projector-fixtures")},
	}
	fileName := id + ".fixture.json"
	for _, g := range groups {
		root, err := os.OpenRoot(g.dir)
		if err != nil {
			continue
		}
		if info, stErr := root.Lstat(fileName); stErr != nil || info.Mode()&os.ModeSymlink != 0 {
			_ = root.Close()
			continue
		}
		raw, readErr := root.ReadFile(fileName)
		_ = root.Close()
		if readErr != nil {
			continue
		}
		var book map[string]any
		if json.Unmarshal(raw, &book) != nil {
			writeError(w, http.StatusInternalServerError, "invalid_fixture", "fixture JSON malformada")
			return
		}
		sum := sha256.Sum256(raw)
		w.Header().Set("X-Core-Zero-Data-Source", DataSourceSyntheticFixture)
		w.Header().Set("X-Core-Zero-Hash-Disclaimer", HashIntegrityDisclaimer)
		writeJSON(w, http.StatusOK, map[string]any{
			"data_source":               DataSourceSyntheticFixture,
			"fixture_id":                id,
			"group":                     g.name,
			"sha256":                    hex.EncodeToString(sum[:]),
			"hash_integrity_disclaimer": HashIntegrityDisclaimer,
			"event_book":                book,
		})
		return
	}
	writeError(w, http.StatusNotFound, "fixture_not_found", "fixture nao encontrada")
}

func (s *Service) handleVerify(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxVerifyBodyBytes)
	var body struct {
		ServerSeedHex          string         `json:"server_seed_hex"`
		ExpectedServerSeedHash string         `json:"expected_server_seed_hash"`
		ClientSeed             string         `json:"client_seed"`
		Nonce                  uint64         `json:"nonce"`
		ModelID                string         `json:"model_id"`
		ModelVersion           string         `json:"model_version"`
		ExpectedSpecDigest     string         `json:"expected_spec_digest"`
		Stake                  int64          `json:"stake"`
		BetParams              map[string]any `json:"bet_params"`
		ExpectedOutcome        model.Outcome  `json:"expected_outcome"`
		ExpectedPayout         int64          `json:"expected_payout"`
	}
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", err.Error())
		return
	}
	var trailing any
	if err := dec.Decode(&trailing); err != io.EOF {
		writeError(w, http.StatusBadRequest, "invalid_json", "unexpected trailing JSON content")
		return
	}
	rep := verifier.Verify(s.reg, verifier.VerifyInput{
		ServerSeedHex:          body.ServerSeedHex,
		ExpectedServerSeedHash: body.ExpectedServerSeedHash,
		ClientSeed:             body.ClientSeed,
		Nonce:                  body.Nonce,
		ModelID:                body.ModelID,
		ModelVersion:           body.ModelVersion,
		ExpectedSpecDigest:     body.ExpectedSpecDigest,
		Stake:                  body.Stake,
		BetParams:              body.BetParams,
		ExpectedOutcome:        body.ExpectedOutcome,
		ExpectedPayout:         body.ExpectedPayout,
	})
	w.Header().Set("X-Core-Zero-Hash-Disclaimer", HashIntegrityDisclaimer)
	writeJSON(w, http.StatusOK, rep)
}

func writeError(w http.ResponseWriter, status int, code, msg string) {
	writeJSON(w, status, map[string]string{"code": code, "error": msg})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}
