package projector

import (
	"bytes"
	"os"
	"path/filepath"
	"sync"
	"testing"
)

func sampleOutcomesForAllModels() []SyntheticOutcome {
	dTarget := 6
	rNum := 17
	return []SyntheticOutcome{
		{
			RoundID: "det-coin-win", ModelID: "coinflip", Mode: "STANDARD",
			Label: "WIN_MATCH", Value: "CARA", Won: true, StakeMinor: 1000, PayoutMinor: 1960,
			MultiplierNum: 196, MultiplierDen: 100, BetParams: BetParams{Mode: "STANDARD", Choice: "CARA"},
		},
		{
			RoundID: "det-coin-loss", ModelID: "coinflip", Mode: "STANDARD",
			Label: "LOSS", Value: "COROA", Won: false, StakeMinor: 1000, PayoutMinor: 0,
			MultiplierNum: 0, MultiplierDen: 100, BetParams: BetParams{Mode: "STANDARD", Choice: "CARA"},
		},
		{
			RoundID: "det-dice-exact", ModelID: "dice", Mode: "EXACT",
			Label: "WIN_EXACT", Value: "6", Won: true, StakeMinor: 1000, PayoutMinor: 5760,
			MultiplierNum: 576, MultiplierDen: 100, BetParams: BetParams{Mode: "EXACT", Target: &dTarget},
		},
		{
			RoundID: "det-dice-over4", ModelID: "dice", Mode: "OVER_4",
			Label: "WIN_OVER_4", Value: "5", Won: true, StakeMinor: 1000, PayoutMinor: 2880,
			MultiplierNum: 288, MultiplierDen: 100, BetParams: BetParams{Mode: "OVER_4"},
		},
		{
			RoundID: "det-roulette-straight", ModelID: "roulette_eu", Mode: "STRAIGHT",
			Label: "WIN_STRAIGHT", Value: "17:BLACK", Won: true, StakeMinor: 1000, PayoutMinor: 36000,
			MultiplierNum: 3600, MultiplierDen: 100, BetParams: BetParams{Mode: "STRAIGHT", Number: &rNum},
		},
		{
			RoundID: "det-roulette-zero", ModelID: "roulette_eu", Mode: "DOZEN_1",
			Label: "LOSS", Value: "0:GREEN", Won: false, StakeMinor: 1000, PayoutMinor: 0,
			MultiplierNum: 0, MultiplierDen: 100, BetParams: BetParams{Mode: "DOZEN_1"},
		},
		{
			RoundID: "det-slots-seven", ModelID: "slots_3x1", Mode: "STANDARD",
			Label: "TRIPLE_SEVEN", Value: "SEVEN|SEVEN|SEVEN", Won: true, StakeMinor: 1000, PayoutMinor: 800000,
			MultiplierNum: 80000, MultiplierDen: 100, BetParams: BetParams{Mode: "STANDARD"},
			Symbols: []string{"SEVEN", "SEVEN", "SEVEN"}, ReelStops: []int{15, 15, 15},
		},
		{
			RoundID: "det-slots-nowin", ModelID: "slots_3x1", Mode: "STANDARD",
			Label: "NO_WIN", Value: "LEMON|BAR|BELL", Won: false, StakeMinor: 1000, PayoutMinor: 0,
			MultiplierNum: 0, MultiplierDen: 100, BetParams: BetParams{Mode: "STANDARD"},
			Symbols: []string{"LEMON", "BAR", "BELL"},
		},
	}
}

func TestProjectDeterminism1000Runs(t *testing.T) {
	for _, out := range sampleOutcomesForAllModels() {
		t.Run(out.RoundID, func(t *testing.T) {
			baseline, err := ProjectJSON(out, ProjectOptions{Mode: PresentationNormal}, false)
			if err != nil {
				t.Fatalf("baseline ProjectJSON failed: %v", err)
			}
			for i := 0; i < 1000; i++ {
				got, err := ProjectJSON(out, ProjectOptions{Mode: PresentationNormal}, false)
				if err != nil {
					t.Fatalf("iter %d failed: %v", i, err)
				}
				if !bytes.Equal(got, baseline) {
					t.Fatalf("non-deterministic output at iter %d", i)
				}
			}
		})
	}
}

func TestProjectConcurrentDeterminism(t *testing.T) {
	outcomes := sampleOutcomesForAllModels()
	modes := []PresentationMode{
		PresentationNormal,
		PresentationSimplified,
		PresentationReducedMotion,
		PresentationInterrupted,
		PresentationCancelledPreReveal,
		PresentationReplay,
	}

	type key struct {
		idx  int
		mode PresentationMode
	}
	baselines := make(map[key][]byte, len(outcomes)*len(modes))
	for i, out := range outcomes {
		for _, m := range modes {
			raw, err := ProjectJSON(out, ProjectOptions{Mode: m}, false)
			if err != nil {
				t.Fatalf("baseline (%s,%s) failed: %v", out.RoundID, m, err)
			}
			baselines[key{i, m}] = raw
		}
	}

	const goroutines = 64
	const iterations = 100
	var wg sync.WaitGroup
	errs := make(chan string, goroutines*iterations)

	for g := 0; g < goroutines; g++ {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			for it := 0; it < iterations; it++ {
				idx := (id + it) % len(outcomes)
				mode := modes[(id*3+it)%len(modes)]
				raw, err := ProjectJSON(outcomes[idx], ProjectOptions{Mode: mode}, false)
				if err != nil {
					errs <- err.Error()
					return
				}
				if !bytes.Equal(raw, baselines[key{idx, mode}]) {
					errs <- "concurrent output mismatch for " + outcomes[idx].RoundID
					return
				}
			}
		}(g)
	}
	wg.Wait()
	close(errs)
	for msg := range errs {
		t.Fatal(msg)
	}
}

func TestProjectInputImmutability(t *testing.T) {
	target := 5
	draw := int64(0)
	in := SyntheticOutcome{
		RoundID:       "immut-slots-01",
		ModelID:       "slots_3x1",
		Mode:          "STANDARD",
		Label:         "DOUBLE_CHERRY",
		Value:         "CHERRY|LEMON|CHERRY",
		Won:           true,
		StakeMinor:    1000,
		PayoutMinor:   1250,
		MultiplierNum: 125,
		MultiplierDen: 100,
		BetParams:     BetParams{Mode: "STANDARD", Target: &target},
		DrawIndex:     &draw,
		Symbols:       []string{"CHERRY", "LEMON", "CHERRY"},
		ReelStops:     []int{0, 1, 2},
	}
	// Clear dice-specific pointer before projection
	in.BetParams.Target = nil

	book, err := Project(in, ProjectOptions{Mode: PresentationNormal})
	if err != nil {
		t.Fatalf("Project failed: %v", err)
	}
	// Mutate caller slices/pointers after projection
	in.Symbols[0] = "SEVEN"
	in.ReelStops[0] = 15
	draw = 1

	rev := book.Ops[2].(RevealResultOp)
	sp := rev.Payload.(Slots3x1Payload)
	if sp.Symbols[0] != "CHERRY" || sp.ReelStops[0] != 0 {
		t.Fatalf("caller mutation leaked into projected EventBook: %+v", sp)
	}
}

func TestProjectAllSlotsPaytableAndRouletteModes(t *testing.T) {
	slotCases := []struct {
		syms  []string
		label string
		mult  int64
		tier  string
	}{
		{[]string{"SEVEN", "SEVEN", "SEVEN"}, "TRIPLE_SEVEN", 80000, "high_win"},
		{[]string{"DIAMOND", "DIAMOND", "DIAMOND"}, "TRIPLE_DIAMOND", 10000, "high_win"},
		{[]string{"BELL", "BELL", "BELL"}, "TRIPLE_BELL", 5000, "high_win"},
		{[]string{"BAR", "BAR", "BAR"}, "TRIPLE_BAR", 2000, "high_win"},
		{[]string{"LEMON", "LEMON", "LEMON"}, "TRIPLE_LEMON", 1000, "high_win"},
		{[]string{"CHERRY", "CHERRY", "CHERRY"}, "TRIPLE_CHERRY", 400, "standard_win"},
		{[]string{"CHERRY", "BAR", "CHERRY"}, "DOUBLE_CHERRY", 125, "standard_win"},
		{[]string{"BAR", "LEMON", "BELL"}, "NO_WIN", 0, "no_win"},
	}
	for _, sc := range slotCases {
		out := SyntheticOutcome{
			RoundID: "slot-" + sc.label, ModelID: "slots_3x1", Mode: "STANDARD",
			Label: sc.label, Value: sc.syms[0] + "|" + sc.syms[1] + "|" + sc.syms[2],
			Won: sc.mult > 0, StakeMinor: 1000, PayoutMinor: 10 * sc.mult,
			MultiplierNum: sc.mult, MultiplierDen: 100,
			BetParams: BetParams{Mode: "STANDARD"}, Symbols: sc.syms,
		}
		book, err := Project(out, ProjectOptions{})
		if err != nil {
			t.Fatalf("%s failed: %v", sc.label, err)
		}
		pb := book.Ops[4].(PayoutBannerOp)
		if pb.Tier != sc.tier {
			t.Fatalf("%s tier=%q want %q", sc.label, pb.Tier, sc.tier)
		}
	}

	rouletteModes := []struct {
		mode  string
		value string
		won   bool
		mult  int64
	}{
		{"RED", "1:RED", true, 200},
		{"BLACK", "2:BLACK", true, 200},
		{"EVEN", "4:BLACK", true, 200},
		{"ODD", "3:RED", true, 200},
		{"DOZEN_1", "12:RED", true, 300},
		{"DOZEN_2", "13:BLACK", true, 300},
		{"DOZEN_3", "36:RED", true, 300},
	}
	for _, rm := range rouletteModes {
		label := "LOSS"
		if rm.won {
			label = "WIN_" + rm.mode
		}
		out := SyntheticOutcome{
			RoundID: "roul-" + rm.mode, ModelID: "roulette_eu", Mode: rm.mode,
			Label: label, Value: rm.value, Won: rm.won,
			StakeMinor: 1000, PayoutMinor: 10 * rm.mult,
			MultiplierNum: rm.mult, MultiplierDen: 100,
			BetParams: BetParams{Mode: rm.mode},
		}
		if _, err := Project(out, ProjectOptions{Mode: PresentationSimplified}); err != nil {
			t.Fatalf("roulette mode %s simplified failed: %v", rm.mode, err)
		}
	}
}

func TestProjectorFixturesParityAndRejectedFiles(t *testing.T) {
	dir := filepath.Join("..", "..", "contracts", "projector-fixtures")
	target4 := 4
	coinWin := SyntheticOutcome{
		RoundID: "proj-round-coinflip-win-001", ModelID: "coinflip", Mode: "STANDARD",
		Label: "WIN_MATCH", Value: "CARA", Won: true, StakeMinor: 1000, PayoutMinor: 1960,
		MultiplierNum: 196, MultiplierDen: 100, BetParams: BetParams{Mode: "STANDARD", Choice: "CARA"},
	}
	slotsBell := SyntheticOutcome{
		RoundID: "proj-round-slots-bell-001", ModelID: "slots_3x1", Mode: "STANDARD",
		Label: "TRIPLE_BELL", Value: "BELL|BELL|BELL", Won: true, StakeMinor: 1000, PayoutMinor: 50000,
		MultiplierNum: 5000, MultiplierDen: 100, BetParams: BetParams{Mode: "STANDARD"},
		Symbols: []string{"BELL", "BELL", "BELL"}, ReelStops: []int{5, 20, 28},
	}
	rouletteRed := SyntheticOutcome{
		RoundID: "proj-round-roulette-red-001", ModelID: "roulette_eu", Mode: "RED",
		Label: "WIN_RED", Value: "19:RED", Won: true, StakeMinor: 1000, PayoutMinor: 2000,
		MultiplierNum: 200, MultiplierDen: 100, BetParams: BetParams{Mode: "RED"},
	}
	diceLoss := SyntheticOutcome{
		RoundID: "proj-round-dice-loss-001", ModelID: "dice", Mode: "EXACT",
		Label: "LOSS", Value: "2", Won: false, StakeMinor: 1000, PayoutMinor: 0,
		MultiplierNum: 0, MultiplierDen: 100, BetParams: BetParams{Mode: "EXACT", Target: &target4},
	}

	checks := []struct {
		file string
		out  SyntheticOutcome
		opts ProjectOptions
	}{
		{"normal-coinflip-win.fixture.json", coinWin, ProjectOptions{Mode: PresentationNormal}},
		{"normal-slots-triple-bell-win.fixture.json", slotsBell, ProjectOptions{Mode: PresentationNormal}},
		{"simplified-roulette-svg-fallback.fixture.json", rouletteRed, ProjectOptions{Mode: PresentationSimplified}},
		{"reduced-motion-slots-instant-fade.fixture.json", slotsBell, ProjectOptions{Mode: PresentationReducedMotion}},
		{"interrupted-roulette-finalized.fixture.json", rouletteRed, ProjectOptions{Mode: PresentationInterrupted}},
		{"cancelled-dice-pre-reveal.fixture.json", diceLoss, ProjectOptions{Mode: PresentationCancelledPreReveal}},
		{"replay-coinflip-idempotent.fixture.json", coinWin, ProjectOptions{Mode: PresentationReplay}},
	}
	for _, c := range checks {
		want, err := os.ReadFile(filepath.Join(dir, c.file))
		if err != nil {
			t.Fatalf("read %s: %v", c.file, err)
		}
		got, err := ProjectJSON(c.out, c.opts, true)
		if err != nil {
			t.Fatalf("ProjectJSON %s: %v", c.file, err)
		}
		if !bytes.Equal(got, want) {
			t.Fatalf("fixture %s does not match ProjectJSON output", c.file)
		}
		if _, err := ValidateRawEventBookJSON(want); err != nil {
			t.Fatalf("ValidateRawEventBookJSON %s: %v", c.file, err)
		}
	}

	entries, err := os.ReadDir(filepath.Join(dir, "rejected"))
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != 8 {
		t.Fatalf("expected 8 rejected fixtures, got %d", len(entries))
	}
	for _, ent := range entries {
		raw, err := os.ReadFile(filepath.Join(dir, "rejected", ent.Name()))
		if err != nil {
			t.Fatal(err)
		}
		if _, err := ValidateRawEventBookJSON(raw); err == nil {
			t.Fatalf("rejected fixture %s unexpectedly passed Go Layer B validation", ent.Name())
		}
	}
}
