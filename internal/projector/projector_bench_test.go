package projector

import "testing"

func benchOutcomes() (coin, dice, roulette, slots SyntheticOutcome) {
	t6 := 6
	coin = SyntheticOutcome{
		RoundID: "bench-coin", ModelID: "coinflip", Mode: "STANDARD",
		Label: "WIN_MATCH", Value: "CARA", Won: true, StakeMinor: 1000, PayoutMinor: 1960,
		MultiplierNum: 196, MultiplierDen: 100, BetParams: BetParams{Mode: "STANDARD", Choice: "CARA"},
	}
	dice = SyntheticOutcome{
		RoundID: "bench-dice", ModelID: "dice", Mode: "EXACT",
		Label: "WIN_EXACT", Value: "6", Won: true, StakeMinor: 1000, PayoutMinor: 5760,
		MultiplierNum: 576, MultiplierDen: 100, BetParams: BetParams{Mode: "EXACT", Target: &t6},
	}
	roulette = SyntheticOutcome{
		RoundID: "bench-roul", ModelID: "roulette_eu", Mode: "RED",
		Label: "WIN_RED", Value: "19:RED", Won: true, StakeMinor: 1000, PayoutMinor: 2000,
		MultiplierNum: 200, MultiplierDen: 100, BetParams: BetParams{Mode: "RED"},
	}
	slots = SyntheticOutcome{
		RoundID: "bench-slots", ModelID: "slots_3x1", Mode: "STANDARD",
		Label: "TRIPLE_BELL", Value: "BELL|BELL|BELL", Won: true, StakeMinor: 1000, PayoutMinor: 50000,
		MultiplierNum: 5000, MultiplierDen: 100, BetParams: BetParams{Mode: "STANDARD"},
		Symbols: []string{"BELL", "BELL", "BELL"}, ReelStops: []int{5, 20, 28},
	}
	return coin, dice, roulette, slots
}

func benchmarkProjectModel(b *testing.B, out SyntheticOutcome) {
	b.ReportAllocs()
	for i := 0; i < b.N; i++ {
		book, err := Project(out, ProjectOptions{Mode: PresentationNormal})
		if err != nil {
			b.Fatal(err)
		}
		if len(book.Ops) != 6 {
			b.Fatal("unexpected ops len")
		}
	}
}

func BenchmarkProjectCoinFlip(b *testing.B) {
	c, _, _, _ := benchOutcomes()
	benchmarkProjectModel(b, c)
}

func BenchmarkProjectDice(b *testing.B) {
	_, d, _, _ := benchOutcomes()
	benchmarkProjectModel(b, d)
}

func BenchmarkProjectRoulette(b *testing.B) {
	_, _, r, _ := benchOutcomes()
	benchmarkProjectModel(b, r)
}

func BenchmarkProjectSlots(b *testing.B) {
	_, _, _, s := benchOutcomes()
	benchmarkProjectModel(b, s)
}

func BenchmarkProjectJSONSlots(b *testing.B) {
	_, _, _, s := benchOutcomes()
	b.ReportAllocs()
	for i := 0; i < b.N; i++ {
		raw, err := ProjectJSON(s, ProjectOptions{Mode: PresentationNormal}, false)
		if err != nil || len(raw) == 0 {
			b.Fatal(err)
		}
	}
}

func BenchmarkProjectParallel(b *testing.B) {
	_, _, r, _ := benchOutcomes()
	b.ReportAllocs()
	b.RunParallel(func(pb *testing.PB) {
		for pb.Next() {
			if _, err := Project(r, ProjectOptions{Mode: PresentationNormal}); err != nil {
				b.Fatal(err)
			}
		}
	})
}

func BenchmarkValidateEventBook(b *testing.B) {
	_, _, _, s := benchOutcomes()
	book, err := Project(s, ProjectOptions{Mode: PresentationNormal})
	if err != nil {
		b.Fatal(err)
	}
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if err := ValidateEventBook(book); err != nil {
			b.Fatal(err)
		}
	}
}

func BenchmarkValidateRawJSON(b *testing.B) {
	_, _, r, _ := benchOutcomes()
	raw, err := ProjectJSON(r, ProjectOptions{Mode: PresentationNormal}, false)
	if err != nil {
		b.Fatal(err)
	}
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if _, err := ValidateRawEventBookJSON(raw); err != nil {
			b.Fatal(err)
		}
	}
}

func TestPayloadSizeReport(t *testing.T) {
	c, d, r, s := benchOutcomes()
	cases := []struct {
		name string
		out  SyntheticOutcome
		mode PresentationMode
	}{
		{"coinflip_normal", c, PresentationNormal},
		{"dice_normal", d, PresentationNormal},
		{"roulette_normal", r, PresentationNormal},
		{"roulette_simplified", r, PresentationSimplified},
		{"slots_normal", s, PresentationNormal},
		{"slots_reduced_motion", s, PresentationReducedMotion},
	}
	for _, tc := range cases {
		compact, err := ProjectJSON(tc.out, ProjectOptions{Mode: tc.mode}, false)
		if err != nil {
			t.Fatal(err)
		}
		indented, err := ProjectJSON(tc.out, ProjectOptions{Mode: tc.mode}, true)
		if err != nil {
			t.Fatal(err)
		}
		t.Logf("PAYLOAD_SIZE model_mode=%s compact_bytes=%d indented_bytes=%d", tc.name, len(compact), len(indented))
	}
}
