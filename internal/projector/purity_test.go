package projector

import (
	"go/ast"
	"go/parser"
	"go/token"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"core-zero/internal/model"
)

func TestProjectorASTPurityGate(t *testing.T) {
	forbidden := map[string]string{
		"core-zero/internal/rng":        "RNG proibido no projetor",
		"core-zero/internal/rng/detrng": "detrng proibido no projetor",
		"core-zero/internal/model":      "model/rng acoplamento proibido no pacote de produção",
		"core-zero/internal/ledger":     "ledger proibido no projetor",
		"core-zero/internal/wallet":     "wallet proibido no projetor",
		"core-zero/internal/engine":     "engine proibido no projetor",
		"core-zero/internal/auth":       "auth proibido no projetor",
		"math/rand":                     "PRNG proibido no projetor",
		"math/rand/v2":                  "PRNG proibido no projetor",
		"crypto/rand":                   "entropia proibida no projetor",
		"net":                           "I/O de rede proibido no projetor",
		"net/http":                      "HTTP proibido no projetor",
		"os":                            "filesystem/env proibido no projetor",
		"os/exec":                       "exec proibido no projetor",
		"time":                          "relógio proibido no projetor",
		"database/sql":                  "banco de dados proibido no projetor",
		"unsafe":                        "unsafe proibido no projetor",
		"syscall":                       "syscall proibido no projetor",
		"plugin":                        "plugin proibido no projetor",
	}

	entries, err := os.ReadDir(".")
	if err != nil {
		t.Fatal(err)
	}
	fset := token.NewFileSet()
	checked := 0
	for _, ent := range entries {
		name := ent.Name()
		if ent.IsDir() || !strings.HasSuffix(name, ".go") || strings.HasSuffix(name, "_test.go") {
			continue
		}
		checked++
		fileAST, err := parser.ParseFile(fset, filepath.Clean(name), nil, parser.ParseComments)
		if err != nil {
			t.Fatalf("parse %s: %v", name, err)
		}
		for _, imp := range fileAST.Imports {
			path := strings.Trim(imp.Path.Value, `"`)
			if reason, banned := forbidden[path]; banned {
				t.Fatalf("%s imports forbidden package %q (%s)", name, path, reason)
			}
		}
		for _, decl := range fileAST.Decls {
			gd, ok := decl.(*ast.GenDecl)
			if !ok || gd.Tok != token.VAR {
				continue
			}
			for _, spec := range gd.Specs {
				vs := spec.(*ast.ValueSpec)
				for _, ident := range vs.Names {
					if ident.IsExported() && !strings.HasPrefix(ident.Name, "Err") {
						t.Fatalf("%s exports mutable global variable %q", name, ident.Name)
					}
				}
			}
		}
	}
	if checked < 6 {
		t.Fatalf("expected at least 6 production files in internal/projector, checked %d", checked)
	}
}

func TestProjectorParityWithModelPackage(t *testing.T) {
	reg := model.NewDefaultRegistry()
	for id, profile := range modelProfiles {
		m, err := reg.Get(id, ModelVersionTag)
		if err != nil {
			t.Fatalf("model %s not in default registry: %v", id, err)
		}
		gotID, gotVer, gotDigest := m.Identity()
		if gotID != profile.ModelID || gotVer != ModelVersionTag || gotDigest != profile.SpecDigest {
			t.Fatalf("identity mismatch for %s: model=(%s,%s,%s) projector=(%s,%s,%s)",
				id, gotID, gotVer, gotDigest, profile.ModelID, ModelVersionTag, profile.SpecDigest)
		}
	}

	for pocket := 0; pocket <= 36; pocket++ {
		if got, want := RouletteColor(pocket), model.RouletteColor(pocket); got != want {
			t.Fatalf("RouletteColor(%d)=%q != model %q", pocket, got, want)
		}
	}

	slotsMeta := model.NewSlotsModel().Metadata()
	if len(slotsMeta.ReelStrips) == 0 || len(slotsMeta.ReelStrips[0]) != len(defaultSlotStrip) {
		t.Fatalf("slot strip length mismatch")
	}
	for i, want := range slotsMeta.ReelStrips[0] {
		if defaultSlotStrip[i] != want {
			t.Fatalf("defaultSlotStrip[%d]=%q != model %q", i, defaultSlotStrip[i], want)
		}
	}

	stakes := []int64{100, 1000, 10000, 50000}
	mults := []int64{0, 125, 192, 196, 200, 288, 300, 400, 576, 1000, 2000, 3600, 5000, 10000, 80000}
	for _, st := range stakes {
		for _, num := range mults {
			got, gotErr := ComputeExactPayout(st, num, 100)
			want, wantErr := model.ComputePayout(st, num, 100)
			if (gotErr != nil) != (wantErr != nil) || got != want {
				t.Fatalf("ComputePayout(%d, %d/100): got=(%d,%v) want=(%d,%v)", st, num, got, gotErr, want, wantErr)
			}
		}
	}
}
