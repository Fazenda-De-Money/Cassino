package mathsdk

import (
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"math/big"
	"os"
	"path/filepath"
	"reflect"
	"sort"
	"strings"

	"core-zero/internal/model"
	"core-zero/internal/rng"
)

const purityLimitationNote = "AVISO: O SpecDigest SHA-256 garante integridade da serialização canônica da especificação, " +
	"mas SHA-256 isoladamente NÃO equivale a prova formal de pureza matemática; a garantia combina digest canônico, " +
	"inspeção AST de dependências/estado global e testes de replay determinístico."

var forbiddenPurityImports = map[string]string{
	"time":                          "relógio do sistema proibido em modelos matemáticos puros",
	"net":                           "I/O de rede proibido em modelos matemáticos puros",
	"net/http":                      "HTTP proibido em modelos matemáticos puros",
	"os":                            "acesso a sistema de arquivos/env proibido em modelos matemáticos puros",
	"os/exec":                       "execução de processos proibida em modelos matemáticos puros",
	"math/rand":                     "PRNG não-criptográfico proibido; utilize apenas rng.Stream injetado",
	"math/rand/v2":                  "PRNG não-criptográfico proibido; utilize apenas rng.Stream injetado",
	"core-zero/internal/rng/detrng": "RNG determinístico de teste proibido em modelos matemáticos",
	"core-zero/internal/wallet":     "acesso a carteira proibido (Blind Math)",
	"core-zero/internal/ledger":     "acesso a ledger proibido (Blind Math)",
	"core-zero/internal/auth":       "acesso a sessão/auth proibido (Blind Math)",
	"database/sql":                  "acesso a banco de dados proibido em modelos matemáticos",
	"unsafe":                        "memória insegura proibida em modelos matemáticos",
	"syscall":                       "syscalls proibidas em modelos matemáticos",
	"plugin":                        "carregamento dinâmico proibido em modelos matemáticos",
}

// CanonicalSpecDocument define exatamente os campos e ordem usados no cálculo canônico de SpecDigest.
type CanonicalSpecDocument struct {
	ID               string                `json:"id"`
	Version          string                `json:"version"`
	OutcomeSpaceSize int                   `json:"outcome_space_size"`
	Paytable         []model.PaytableEntry `json:"paytable"`
	ReelStrips       [][]string            `json:"reel_strips,omitempty"`
}

// PurityReport resume o resultado da verificação de pureza matemática e integridade estrutural.
type PurityReport struct {
	ModelID             string   `json:"model_id"`
	ModelVersion        string   `json:"model_version"`
	Passed              bool     `json:"passed"`
	SpecDigestValid     bool     `json:"spec_digest_valid"`
	MetadataImmutable   bool     `json:"metadata_immutable"`
	DeterministicReplay bool     `json:"deterministic_replay"`
	ProbabilitySumExact bool     `json:"probability_sum_exact"`
	Violations          []string `json:"violations,omitempty"`
	LimitationNote      string   `json:"limitation_note"`
}

// CanonicalSpecPayload gera a representação JSON canônica determinística usada no SpecDigest.
func CanonicalSpecPayload(meta model.Metadata) ([]byte, error) {
	doc := CanonicalSpecDocument{
		ID:               meta.ID,
		Version:          meta.Version,
		OutcomeSpaceSize: meta.OutcomeSpaceSize,
		Paytable:         meta.Paytable,
		ReelStrips:       meta.ReelStrips,
	}
	return json.Marshal(doc)
}

// ComputeCanonicalSpecDigest recalcula o SHA-256 hex sobre CanonicalSpecPayload.
func ComputeCanonicalSpecDigest(meta model.Metadata) (string, error) {
	raw, err := CanonicalSpecPayload(meta)
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:]), nil
}

// VerifyModelPurity valida digest canônico, imutabilidade defensiva, consistência probabilística
// e determinismo de replay sem estado oculto mutável.
func VerifyModelPurity(m model.MathModel, newStream func() (rng.Stream, error), sampleParams map[string]any) PurityReport {
	rep := PurityReport{
		LimitationNote: purityLimitationNote,
	}
	if m == nil || newStream == nil {
		rep.Violations = append(rep.Violations, "modelo ou construtor de stream nulo")
		return rep
	}

	id, ver, digest := m.Identity()
	meta := m.Metadata()
	rep.ModelID = id
	rep.ModelVersion = ver

	computedDigest, err := ComputeCanonicalSpecDigest(meta)
	if err != nil {
		rep.Violations = append(rep.Violations, fmt.Sprintf("erro ao calcular spec_digest: %v", err))
	} else if subtle.ConstantTimeCompare([]byte(computedDigest), []byte(digest)) != 1 ||
		subtle.ConstantTimeCompare([]byte(computedDigest), []byte(meta.SpecDigest)) != 1 {
		rep.Violations = append(rep.Violations, fmt.Sprintf("spec_digest divergente: got %s want %s", computedDigest, digest))
	} else {
		rep.SpecDigestValid = true
	}

	// Verifica imutabilidade defensiva: mutar a cópia retornada não pode alterar Metadata() nem Identity().
	mutated := m.Metadata()
	if len(mutated.Paytable) > 0 {
		mutated.Paytable[0].MultiplierNum = -999
	}
	if len(mutated.Modes) > 0 {
		mutated.Modes[0].TheoreticalRTP = -1
	}
	if len(mutated.ReelStrips) > 0 && len(mutated.ReelStrips[0]) > 0 {
		mutated.ReelStrips[0][0] = "TAMPERED"
	}
	after := m.Metadata()
	afterDigest, dErr := ComputeCanonicalSpecDigest(after)
	if dErr == nil && reflect.DeepEqual(meta, after) && subtle.ConstantTimeCompare([]byte(afterDigest), []byte(digest)) == 1 {
		rep.MetadataImmutable = true
	} else {
		rep.Violations = append(rep.Violations, "Metadata() não é defensivamente imutável")
	}

	// Verifica probabilidades racionais declaradas.
	probSum := new(big.Rat)
	probOK := len(meta.Paytable) > 0
	for _, entry := range meta.Paytable {
		if entry.ProbabilityDen <= 0 || entry.ProbabilityNum <= 0 || entry.ProbabilityNum > entry.ProbabilityDen {
			probOK = false
			rep.Violations = append(rep.Violations, fmt.Sprintf("probabilidade inválida na regra %s", entry.RuleID))
			continue
		}
		probSum.Add(probSum, big.NewRat(entry.ProbabilityNum, entry.ProbabilityDen))
	}
	if (meta.ID == "coinflip" || meta.ID == "slots_3x1") && probSum.Cmp(big.NewRat(1, 1)) != 0 {
		probOK = false
		rep.Violations = append(rep.Violations, fmt.Sprintf("soma de probabilidades de %s deve ser 1, obtido %s", meta.ID, probSum.RatString()))
	}
	rep.ProbabilitySumExact = probOK

	// Verifica determinismo puro via duas avaliações independentes com o mesmo stream e parâmetros.
	s1, err1 := newStream()
	s2, err2 := newStream()
	if err1 != nil || err2 != nil {
		rep.Violations = append(rep.Violations, fmt.Sprintf("falha ao criar stream de verificação: %v / %v", err1, err2))
	} else {
		out1, _, e1 := EvaluateBlind(m, s1, sampleParams)
		out2, _, e2 := EvaluateBlind(m, s2, sampleParams)
		if e1 != nil || e2 != nil {
			rep.Violations = append(rep.Violations, fmt.Sprintf("falha ao avaliar replay de pureza: %v / %v", e1, e2))
		} else if !reflect.DeepEqual(out1, out2) {
			rep.Violations = append(rep.Violations, "avaliação não-determinística detectada entre duas execuções idênticas")
		} else {
			rep.DeterministicReplay = true
		}
	}

	rep.Passed = len(rep.Violations) == 0 &&
		rep.SpecDigestValid &&
		rep.MetadataImmutable &&
		rep.DeterministicReplay &&
		rep.ProbabilitySumExact
	return rep
}

// CheckSourcePurity analisa arquivos Go não-teste em modelDir via AST, falhando fechado se encontrar
// imports proibidos (relógio, rede, os, math/rand, wallet, ledger, detrng) ou mutação de estado global.
func CheckSourcePurity(modelDir string) ([]string, error) {
	cleanDir := filepath.Clean(modelDir)
	root, err := os.OpenRoot(cleanDir)
	if err != nil {
		return nil, fmt.Errorf("mathsdk: open root %s: %w", cleanDir, err)
	}
	defer root.Close()

	entries, err := os.ReadDir(cleanDir)
	if err != nil {
		return nil, fmt.Errorf("mathsdk: read dir %s: %w", cleanDir, err)
	}

	var names []string
	for _, ent := range entries {
		name := ent.Name()
		if ent.IsDir() || !strings.HasSuffix(name, ".go") || strings.HasSuffix(name, "_test.go") {
			continue
		}
		names = append(names, name)
	}
	sort.Strings(names)
	if len(names) == 0 {
		return nil, fmt.Errorf("mathsdk: nenhum arquivo Go encontrado em %s", cleanDir)
	}

	fset := token.NewFileSet()
	parsed := make(map[string]*ast.File, len(names))
	packageVars := make(map[string]struct{})
	var violations []string

	for _, name := range names {
		src, err := root.ReadFile(name)
		if err != nil {
			return nil, fmt.Errorf("mathsdk: read %s: %w", name, err)
		}
		f, err := parser.ParseFile(fset, name, src, 0)
		if err != nil {
			return nil, fmt.Errorf("mathsdk: parse %s: %w", name, err)
		}
		parsed[name] = f

		for _, imp := range f.Imports {
			importPath := strings.Trim(imp.Path.Value, `"`)
			if reason, bad := forbiddenPurityImports[importPath]; bad {
				pos := fset.Position(imp.Pos())
				violations = append(violations, fmt.Sprintf("%s:%d import proibido %q (%s)", pos.Filename, pos.Line, importPath, reason))
			}
		}

		for _, decl := range f.Decls {
			gd, ok := decl.(*ast.GenDecl)
			if !ok || gd.Tok != token.VAR {
				continue
			}
			for _, spec := range gd.Specs {
				vs, ok := spec.(*ast.ValueSpec)
				if !ok {
					continue
				}
				for _, ident := range vs.Names {
					if ident.Name != "_" {
						packageVars[ident.Name] = struct{}{}
					}
				}
			}
		}
	}

	for _, name := range names {
		f := parsed[name]
		ast.Inspect(f, func(n ast.Node) bool {
			fd, ok := n.(*ast.FuncDecl)
			if !ok {
				return true
			}
			if fd.Body == nil {
				return false
			}
			localShadow := collectFuncParamsAndLocals(fd)
			ast.Inspect(fd.Body, func(inner ast.Node) bool {
				switch stmt := inner.(type) {
				case *ast.AssignStmt:
					if stmt.Tok == token.DEFINE {
						for _, lhs := range stmt.Lhs {
							if id, ok := lhs.(*ast.Ident); ok {
								localShadow[id.Name] = struct{}{}
							}
						}
						return true
					}
					for _, lhs := range stmt.Lhs {
						if id := baseIdent(lhs); id != nil {
							if _, isGlobal := packageVars[id.Name]; isGlobal {
								if _, shadowed := localShadow[id.Name]; !shadowed {
									pos := fset.Position(stmt.Pos())
									violations = append(violations, fmt.Sprintf("%s:%d mutação de variável global %q em %s", pos.Filename, pos.Line, id.Name, fd.Name.Name))
								}
							}
						}
					}
				case *ast.IncDecStmt:
					if id := baseIdent(stmt.X); id != nil {
						if _, isGlobal := packageVars[id.Name]; isGlobal {
							if _, shadowed := localShadow[id.Name]; !shadowed {
								pos := fset.Position(stmt.Pos())
								violations = append(violations, fmt.Sprintf("%s:%d incremento/decremento global %q em %s", pos.Filename, pos.Line, id.Name, fd.Name.Name))
							}
						}
					}
				}
				return true
			})
			return false
		})
	}

	sort.Strings(violations)
	return violations, nil
}

func collectFuncParamsAndLocals(fd *ast.FuncDecl) map[string]struct{} {
	locals := make(map[string]struct{})
	addFieldList := func(fl *ast.FieldList) {
		if fl == nil {
			return
		}
		for _, field := range fl.List {
			for _, id := range field.Names {
				locals[id.Name] = struct{}{}
			}
		}
	}
	addFieldList(fd.Recv)
	if fd.Type != nil {
		addFieldList(fd.Type.Params)
		addFieldList(fd.Type.Results)
	}
	return locals
}

func baseIdent(expr ast.Expr) *ast.Ident {
	switch e := expr.(type) {
	case *ast.Ident:
		return e
	case *ast.IndexExpr:
		return baseIdent(e.X)
	case *ast.SelectorExpr:
		return baseIdent(e.X)
	default:
		return nil
	}
}
