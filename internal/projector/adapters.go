package projector

import (
	"fmt"
	"strconv"
	"strings"
)

type adaptedOutcome struct {
	betParams      BetParams
	payload        RevealPayload
	targets        []string
	accessibleText string
}

type modelAdapter interface {
	adapt(in SyntheticOutcome, rational string) (adaptedOutcome, error)
}

func adapterForModel(modelID string) (modelAdapter, error) {
	switch modelID {
	case "coinflip":
		return coinflipAdapter{}, nil
	case "dice":
		return diceAdapter{}, nil
	case "roulette_eu":
		return rouletteAdapter{}, nil
	case "slots_3x1":
		return slotsAdapter{}, nil
	case "plinko":
		return plinkoAdapter{}, nil
	case "limbo":
		return limboAdapter{}, nil
	default:
		return nil, ErrUnsupportedModel
	}
}

func resolveBetMode(in SyntheticOutcome) (BetParams, error) {
	bp := in.BetParams.Clone()
	if bp.Mode == "" {
		bp.Mode = in.Mode
	}
	if bp.Mode != in.Mode {
		return BetParams{}, fmt.Errorf("%w: bet_params.mode %q != model mode %q", ErrInvalidBetParams, bp.Mode, in.Mode)
	}
	return bp, nil
}

type coinflipAdapter struct{}

func (coinflipAdapter) adapt(in SyntheticOutcome, rational string) (adaptedOutcome, error) {
	bp, err := resolveBetMode(in)
	if err != nil {
		return adaptedOutcome{}, err
	}
	if in.Mode != "STANDARD" || bp.Target != nil || bp.Number != nil {
		return adaptedOutcome{}, fmt.Errorf("%w: coinflip supports only mode=STANDARD and choice", ErrInvalidBetParams)
	}
	if bp.Choice != "CARA" && bp.Choice != "COROA" {
		return adaptedOutcome{}, fmt.Errorf("%w: coinflip choice must be CARA or COROA", ErrInvalidBetParams)
	}
	if in.Value != "CARA" && in.Value != "COROA" {
		return adaptedOutcome{}, fmt.Errorf("%w: coinflip value %q invalid", ErrInvalidOutcome, in.Value)
	}
	expectedDraw := int64(0)
	if in.Value == "COROA" {
		expectedDraw = 1
	}
	if in.DrawIndex != nil && *in.DrawIndex != expectedDraw {
		return adaptedOutcome{}, fmt.Errorf("%w: coinflip draw_index %d != expected %d", ErrInvalidOutcome, *in.DrawIndex, expectedDraw)
	}
	won := in.Value == bp.Choice
	expectedLabel, expectedMult := "LOSS", int64(0)
	if won {
		expectedLabel, expectedMult = "WIN_MATCH", 196
	}
	if err := checkOutcomeConsistency(in, won, expectedLabel, expectedMult, 100); err != nil {
		return adaptedOutcome{}, err
	}
	text := fmt.Sprintf("Cara ou Coroa: resultado %s. Sem prêmio nesta rodada.", in.Value)
	if won {
		text = fmt.Sprintf("Cara ou Coroa: resultado %s. Vitória com multiplicador %s.", in.Value, rational)
	}
	return adaptedOutcome{
		betParams:      bp,
		payload:        CoinTossPayload{Face: in.Value, DrawIndex: expectedDraw},
		targets:        []string{"face:" + in.Value},
		accessibleText: text,
	}, nil
}

type diceAdapter struct{}

func (diceAdapter) adapt(in SyntheticOutcome, rational string) (adaptedOutcome, error) {
	bp, err := resolveBetMode(in)
	if err != nil {
		return adaptedOutcome{}, err
	}
	if bp.Choice != "" || bp.Number != nil {
		return adaptedOutcome{}, fmt.Errorf("%w: dice rejects choice/number", ErrInvalidBetParams)
	}
	face, err := parseStrictIntRange(in.Value, 1, 6)
	if err != nil {
		return adaptedOutcome{}, fmt.Errorf("%w: dice value %q must be 1..6", ErrInvalidOutcome, in.Value)
	}
	var won bool
	var multWin int64
	switch in.Mode {
	case "EXACT":
		if bp.Target == nil || *bp.Target < 1 || *bp.Target > 6 {
			return adaptedOutcome{}, fmt.Errorf("%w: dice EXACT requires target 1..6", ErrInvalidBetParams)
		}
		won = face == *bp.Target
		multWin = 576
	case "HIGH":
		if bp.Target != nil {
			return adaptedOutcome{}, fmt.Errorf("%w: dice %s rejects target", ErrInvalidBetParams, in.Mode)
		}
		won = face >= 4
		multWin = 192
	case "LOW":
		if bp.Target != nil {
			return adaptedOutcome{}, fmt.Errorf("%w: dice %s rejects target", ErrInvalidBetParams, in.Mode)
		}
		won = face <= 3
		multWin = 192
	case "OVER_4":
		if bp.Target != nil {
			return adaptedOutcome{}, fmt.Errorf("%w: dice %s rejects target", ErrInvalidBetParams, in.Mode)
		}
		won = face >= 5
		multWin = 288
	default:
		return adaptedOutcome{}, fmt.Errorf("%w: unsupported dice mode %q", ErrInvalidBetParams, in.Mode)
	}

	expectedLabel, expectedMult := "LOSS", int64(0)
	if won {
		expectedLabel, expectedMult = "WIN_"+in.Mode, multWin
	}
	if err := checkOutcomeConsistency(in, won, expectedLabel, expectedMult, 100); err != nil {
		return adaptedOutcome{}, err
	}
	targets := []string{"face:" + in.Value}
	text := fmt.Sprintf("Dado D6: face sorteada %d no modo %s. Sem prêmio nesta rodada.", face, in.Mode)
	if won {
		targets = []string{"mode:" + in.Mode, "face:" + in.Value}
		text = fmt.Sprintf("Dado D6: face sorteada %d no modo %s. Vitória com multiplicador %s.", face, in.Mode, rational)
	}
	return adaptedOutcome{
		betParams:      bp,
		payload:        DiceD6Payload{DiceFace: face},
		targets:        targets,
		accessibleText: text,
	}, nil
}

type rouletteAdapter struct{}

func (rouletteAdapter) adapt(in SyntheticOutcome, rational string) (adaptedOutcome, error) {
	bp, err := resolveBetMode(in)
	if err != nil {
		return adaptedOutcome{}, err
	}
	if bp.Choice != "" || bp.Target != nil {
		return adaptedOutcome{}, fmt.Errorf("%w: roulette_eu rejects choice/target", ErrInvalidBetParams)
	}
	parts := strings.Split(in.Value, ":")
	if len(parts) != 2 {
		return adaptedOutcome{}, fmt.Errorf("%w: roulette_eu value %q must be <pocket>:<COLOR>", ErrInvalidOutcome, in.Value)
	}
	pocket, err := parseStrictIntRange(parts[0], 0, 36)
	if err != nil {
		return adaptedOutcome{}, fmt.Errorf("%w: roulette pocket %q out of 0..36", ErrInvalidOutcome, parts[0])
	}
	color := RouletteColor(pocket)
	if parts[1] != color {
		return adaptedOutcome{}, fmt.Errorf("%w: roulette color %q != %q", ErrInvalidOutcome, parts[1], color)
	}

	won, multWin, err := evalRouletteWin(in.Mode, bp.Number, pocket, color)
	if err != nil {
		return adaptedOutcome{}, err
	}
	expectedLabel, expectedMult := "LOSS", int64(0)
	if won {
		expectedLabel, expectedMult = "WIN_"+in.Mode, multWin
	}
	if err := checkOutcomeConsistency(in, won, expectedLabel, expectedMult, 100); err != nil {
		return adaptedOutcome{}, err
	}
	pocketTarget := fmt.Sprintf("pocket:%d", pocket)
	targets := []string{pocketTarget}
	if won && in.Mode != "STRAIGHT" {
		targets = []string{pocketTarget, "zone:" + in.Mode}
	}
	text := fmt.Sprintf("Roleta Europeia: casa %d %s. Sem prêmio no modo %s.", pocket, color, in.Mode)
	if won {
		text = fmt.Sprintf("Roleta Europeia: casa %d %s. Vitória no modo %s com multiplicador %s.", pocket, color, in.Mode, rational)
	} else if pocket == 0 {
		text = fmt.Sprintf("Roleta Europeia: casa 0 GREEN. Zero não pontua no modo %s.", in.Mode)
	}
	return adaptedOutcome{
		betParams:      bp,
		payload:        EuropeanRoulettePayload{Pocket: pocket, Color: color},
		targets:        targets,
		accessibleText: text,
	}, nil
}

func evalRouletteWin(mode string, number *int, pocket int, color string) (bool, int64, error) {
	if mode == "STRAIGHT" {
		if number == nil || *number < 0 || *number > 36 {
			return false, 0, fmt.Errorf("%w: roulette STRAIGHT requires number 0..36", ErrInvalidBetParams)
		}
		return pocket == *number, 3600, nil
	}
	if number != nil {
		return false, 0, fmt.Errorf("%w: roulette %s rejects number", ErrInvalidBetParams, mode)
	}
	switch mode {
	case "RED":
		return color == "RED", 200, nil
	case "BLACK":
		return color == "BLACK", 200, nil
	case "EVEN":
		return pocket != 0 && pocket%2 == 0, 200, nil
	case "ODD":
		return pocket%2 == 1, 200, nil
	case "DOZEN_1":
		return pocket >= 1 && pocket <= 12, 300, nil
	case "DOZEN_2":
		return pocket >= 13 && pocket <= 24, 300, nil
	case "DOZEN_3":
		return pocket >= 25 && pocket <= 36, 300, nil
	default:
		return false, 0, fmt.Errorf("%w: unsupported roulette mode %q", ErrInvalidBetParams, mode)
	}
}

type slotsAdapter struct{}

func (slotsAdapter) adapt(in SyntheticOutcome, rational string) (adaptedOutcome, error) {
	bp, err := resolveBetMode(in)
	if err != nil {
		return adaptedOutcome{}, err
	}
	if in.Mode != "STANDARD" || bp.Choice != "" || bp.Target != nil || bp.Number != nil {
		return adaptedOutcome{}, fmt.Errorf("%w: slots_3x1 supports only mode=STANDARD", ErrInvalidBetParams)
	}
	if len(in.Symbols) != 3 {
		return adaptedOutcome{}, fmt.Errorf("%w: slots_3x1 requires exactly 3 symbols", ErrInvalidOutcome)
	}
	if in.Value != strings.Join(in.Symbols, "|") {
		return adaptedOutcome{}, fmt.Errorf("%w: slots value %q != joined symbols", ErrInvalidOutcome, in.Value)
	}
	stops := make([]int, 3)
	for i, sym := range in.Symbols {
		if len(in.ReelStops) > 0 {
			if len(in.ReelStops) != 3 {
				return adaptedOutcome{}, fmt.Errorf("%w: reel_stops must have length 3", ErrInvalidOutcome)
			}
			stripSym, ok := slotStopSymbol(in.ReelStops[i])
			if !ok || stripSym != sym {
				return adaptedOutcome{}, fmt.Errorf("%w: reel_stops[%d]=%d does not match symbol %q", ErrInvalidOutcome, i, in.ReelStops[i], sym)
			}
			stops[i] = in.ReelStops[i]
		} else {
			idx, ok := firstSlotStop(sym)
			if !ok {
				return adaptedOutcome{}, fmt.Errorf("%w: unknown slot symbol %q", ErrInvalidOutcome, sym)
			}
			stops[i] = idx
		}
	}

	label, multNum, targets := evaluateSlotsPaytable(in.Symbols)
	won := multNum > 0
	if err := checkOutcomeConsistency(in, won, label, multNum, 100); err != nil {
		return adaptedOutcome{}, err
	}
	text := fmt.Sprintf("Slots 3x1: símbolos %s, %s e %s. Sem combinação premiada nesta rodada.", in.Symbols[0], in.Symbols[1], in.Symbols[2])
	if won {
		text = fmt.Sprintf("Slots 3x1: símbolos %s, %s e %s. Combinação %s com multiplicador %s.", in.Symbols[0], in.Symbols[1], in.Symbols[2], label, rational)
	}
	return adaptedOutcome{
		betParams:      bp,
		payload:        Slots3x1Payload{ReelStops: stops, Symbols: append([]string(nil), in.Symbols...)},
		targets:        targets,
		accessibleText: text,
	}, nil
}

func evaluateSlotsPaytable(syms []string) (string, int64, []string) {
	if syms[0] == syms[1] && syms[1] == syms[2] {
		allReels := []string{"reel:0", "reel:1", "reel:2"}
		switch syms[0] {
		case "SEVEN":
			return "TRIPLE_SEVEN", 80000, allReels
		case "DIAMOND":
			return "TRIPLE_DIAMOND", 10000, allReels
		case "BELL":
			return "TRIPLE_BELL", 5000, allReels
		case "BAR":
			return "TRIPLE_BAR", 2000, allReels
		case "LEMON":
			return "TRIPLE_LEMON", 1000, allReels
		case "CHERRY":
			return "TRIPLE_CHERRY", 400, allReels
		}
	}
	cherryTargets := make([]string, 0, 2)
	for i, s := range syms {
		if s == "CHERRY" {
			cherryTargets = append(cherryTargets, fmt.Sprintf("reel:%d", i))
		}
	}
	if len(cherryTargets) == 2 {
		return "DOUBLE_CHERRY", 125, cherryTargets
	}
	return "NO_WIN", 0, []string{}
}

func checkOutcomeConsistency(in SyntheticOutcome, won bool, label string, multNum, multDen int64) error {
	if in.Won != won || in.Label != label || in.MultiplierNum != multNum || in.MultiplierDen != multDen {
		return fmt.Errorf("%w: outcome mismatch (got won=%v label=%q %d/%d; want won=%v label=%q %d/%d)",
			ErrInvalidOutcome, in.Won, in.Label, in.MultiplierNum, in.MultiplierDen, won, label, multNum, multDen)
	}
	return nil
}

func parseStrictIntRange(s string, minV, maxV int) (int, error) {
	n, err := strconv.Atoi(s)
	if err != nil || strconv.Itoa(n) != s || n < minV || n > maxV {
		return 0, ErrInvalidOutcome
	}
	return n, nil
}

type plinkoAdapter struct{}

func (plinkoAdapter) adapt(in SyntheticOutcome, rational string) (adaptedOutcome, error) {
	bp, err := resolveBetMode(in)
	if err != nil {
		return adaptedOutcome{}, err
	}
	if bp.Choice != "" || bp.Target != nil || bp.Number != nil {
		return adaptedOutcome{}, fmt.Errorf("%w: plinko rejects choice/target/number", ErrInvalidBetParams)
	}
	parts := strings.Split(in.Value, ":")
	if len(parts) != 2 {
		return adaptedOutcome{}, fmt.Errorf("%w: plinko value %q must be <bucket>:<path>", ErrInvalidOutcome, in.Value)
	}
	bucket, err := parseStrictIntRange(parts[0], 0, 8)
	if err != nil {
		return adaptedOutcome{}, fmt.Errorf("%w: plinko bucket %q out of 0..8", ErrInvalidOutcome, parts[0])
	}
	pathStr := parts[1]
	if len(pathStr) != 8 {
		return adaptedOutcome{}, fmt.Errorf("%w: plinko path %q must have 8 steps", ErrInvalidOutcome, pathStr)
	}
	path := make([]string, 8)
	rCount := 0
	for i := 0; i < 8; i++ {
		ch := pathStr[i : i+1]
		if ch != "L" && ch != "R" {
			return adaptedOutcome{}, fmt.Errorf("%w: invalid plinko step %q", ErrInvalidOutcome, ch)
		}
		if ch == "R" {
			rCount++
		}
		path[i] = ch
	}
	if rCount != bucket {
		return adaptedOutcome{}, fmt.Errorf("%w: plinko bucket %d != R count %d", ErrInvalidOutcome, bucket, rCount)
	}
	if len(in.Symbols) > 0 && (len(in.Symbols) != 8 || strings.Join(in.Symbols, "") != pathStr) {
		return adaptedOutcome{}, fmt.Errorf("%w: plinko symbols diverge from path %q", ErrInvalidOutcome, pathStr)
	}

	multNum, ok := plinkoBucketMult(in.Mode, bucket)
	if !ok {
		return adaptedOutcome{}, fmt.Errorf("%w: unsupported plinko mode %q", ErrInvalidBetParams, in.Mode)
	}
	won := multNum > 0
	expectedLabel := "NO_WIN"
	if won {
		expectedLabel = fmt.Sprintf("%s_BUCKET_%d", in.Mode, bucket)
	}
	if err := checkOutcomeConsistency(in, won, expectedLabel, multNum, 100); err != nil {
		return adaptedOutcome{}, err
	}

	targets := []string{fmt.Sprintf("bucket:%d", bucket)}
	if won {
		targets = []string{fmt.Sprintf("bucket:%d", bucket), "mode:" + in.Mode}
	}
	text := fmt.Sprintf("Plinko %s: canaleta %d (%s). Sem prêmio nesta rodada.", in.Mode, bucket, pathStr)
	if won {
		text = fmt.Sprintf("Plinko %s: canaleta %d (%s). Prêmio com multiplicador %s.", in.Mode, bucket, pathStr, rational)
	}
	return adaptedOutcome{
		betParams:      bp,
		payload:        Plinko8Payload{Path: path, Bucket: bucket},
		targets:        targets,
		accessibleText: text,
	}, nil
}

type limboAdapter struct{}

func (limboAdapter) adapt(in SyntheticOutcome, rational string) (adaptedOutcome, error) {
	bp, err := resolveBetMode(in)
	if err != nil {
		return adaptedOutcome{}, err
	}
	if bp.Choice != "" || bp.Target != nil || bp.Number != nil {
		return adaptedOutcome{}, fmt.Errorf("%w: limbo rejects choice/target/number", ErrInvalidBetParams)
	}
	targetX100, ok := limboTargetForMode(in.Mode)
	if !ok {
		return adaptedOutcome{}, fmt.Errorf("%w: unsupported limbo mode %q", ErrInvalidBetParams, in.Mode)
	}
	parts := strings.Split(in.Value, ":")
	if len(parts) != 2 {
		return adaptedOutcome{}, fmt.Errorf("%w: limbo value %q must be <roll>:<result_x100>", ErrInvalidOutcome, in.Value)
	}
	roll, err := parseStrictIntRange(parts[0], 0, 9999)
	if err != nil {
		return adaptedOutcome{}, fmt.Errorf("%w: limbo roll %q out of 0..9999", ErrInvalidOutcome, parts[0])
	}
	expectedResult := computeLimboResultX100(roll)
	if strconv.FormatInt(expectedResult, 10) != parts[1] {
		return adaptedOutcome{}, fmt.Errorf("%w: limbo result_x100 %q != expected %d", ErrInvalidOutcome, parts[1], expectedResult)
	}
	won := expectedResult >= targetX100
	expectedLabel, expectedMult := "LOSS", int64(0)
	if won {
		expectedLabel, expectedMult = "WIN_"+in.Mode, targetX100
	}
	if err := checkOutcomeConsistency(in, won, expectedLabel, expectedMult, 100); err != nil {
		return adaptedOutcome{}, err
	}

	targets := []string{
		fmt.Sprintf("target:%d", targetX100),
		fmt.Sprintf("result:%d", expectedResult),
	}
	text := fmt.Sprintf("Limbo %s: resultado %d.%02dx abaixo do alvo %d.%02dx. Sem prêmio.",
		in.Mode, expectedResult/100, expectedResult%100, targetX100/100, targetX100%100)
	if won {
		text = fmt.Sprintf("Limbo %s: resultado %d.%02dx atingiu alvo %d.%02dx. Vitória com multiplicador %s.",
			in.Mode, expectedResult/100, expectedResult%100, targetX100/100, targetX100%100, rational)
	}
	return adaptedOutcome{
		betParams:      bp,
		payload:        LimboTargetPayload{Roll: roll, ResultX100: expectedResult, TargetX100: targetX100},
		targets:        targets,
		accessibleText: text,
	}, nil
}
