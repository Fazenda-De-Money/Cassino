package projector

// ModelProfile define metadados imutáveis de apresentação e limites T1 dos modelos V1 congelados.
type ModelProfile struct {
	ModelID                 string
	Category                string
	SpecDigest              string
	SceneProfile            string
	DefaultRendererKind     string
	DefaultFallbackRenderer string
	AssetBundleID           string
	SimplifiedAssetBundleID string
	AnimationKey            string
	DefaultMotionMS         int64
	DefaultMaxDurationMS    int64
	MaxStakeMinor           int64
	AllowedModes            []string
}

var modelProfiles = map[string]ModelProfile{
	"coinflip": {
		ModelID:                 "coinflip",
		Category:                "coinflip",
		SpecDigest:              "19d804a1d37372ac032146c6c1392833ea079db889cfb14173f00b9e78ae01e8",
		SceneProfile:            "coin_toss",
		DefaultRendererKind:     "svg_dom",
		DefaultFallbackRenderer: "text_summary",
		AssetBundleID:           "core-zero-coin-svg-v1",
		SimplifiedAssetBundleID: "core-zero-coin-svg-v1",
		AnimationKey:            "coin_flip_spin",
		DefaultMotionMS:         900,
		DefaultMaxDurationMS:    2200,
		MaxStakeMinor:           100_000,
		AllowedModes:            []string{"STANDARD"},
	},
	"dice": {
		ModelID:                 "dice",
		Category:                "dice",
		SpecDigest:              "b891f4020cc8b057ae0a5de42c1d894b633733db8e4162c2a33a5f0b9c922626",
		SceneProfile:            "dice_d6",
		DefaultRendererKind:     "svg_dom",
		DefaultFallbackRenderer: "text_summary",
		AssetBundleID:           "core-zero-dice-svg-v1",
		SimplifiedAssetBundleID: "core-zero-dice-svg-v1",
		AnimationKey:            "dice_tumble_d6",
		DefaultMotionMS:         1000,
		DefaultMaxDurationMS:    2400,
		MaxStakeMinor:           100_000,
		AllowedModes:            []string{"EXACT", "HIGH", "LOW", "OVER_4"},
	},
	"roulette_eu": {
		ModelID:                 "roulette_eu",
		Category:                "roulette",
		SpecDigest:              "6c78a05cff7d36a7104742beaf7c3e4b7d952c53c75ded1dc84ecc5dbd972779",
		SceneProfile:            "european_roulette",
		DefaultRendererKind:     "pixi_webgl",
		DefaultFallbackRenderer: "svg_dom",
		AssetBundleID:           "core-zero-roulette-pixi-v1",
		SimplifiedAssetBundleID: "core-zero-roulette-svg-v1",
		AnimationKey:            "roulette_wheel_spin",
		DefaultMotionMS:         2200,
		DefaultMaxDurationMS:    3800,
		MaxStakeMinor:           100_000,
		AllowedModes:            []string{"STRAIGHT", "RED", "BLACK", "EVEN", "ODD", "DOZEN_1", "DOZEN_2", "DOZEN_3"},
	},
	"slots_3x1": {
		ModelID:                 "slots_3x1",
		Category:                "slots",
		SpecDigest:              "7347f4ac808c659794791d41241f99b089208732b0a7d730caea3a273fb29062",
		SceneProfile:            "slots_3x1",
		DefaultRendererKind:     "pixi_webgl",
		DefaultFallbackRenderer: "svg_dom",
		AssetBundleID:           "core-zero-slots3x1-pixi-v1",
		SimplifiedAssetBundleID: "core-zero-slots3x1-svg-v1",
		AnimationKey:            "slots_3x1_reel_spin",
		DefaultMotionMS:         1400,
		DefaultMaxDurationMS:    2800,
		MaxStakeMinor:           50_000,
		AllowedModes:            []string{"STANDARD"},
	},
	"plinko": {
		ModelID:                 "plinko",
		Category:                "plinko",
		SpecDigest:              "38148e5e48772a16b3e61bf5695e7aba6a1b41746cd1a16c9414b2316377529b",
		SceneProfile:            "plinko_8",
		DefaultRendererKind:     "svg_dom",
		DefaultFallbackRenderer: "text_summary",
		AssetBundleID:           "core-zero-plinko8-svg-v1",
		SimplifiedAssetBundleID: "core-zero-plinko8-svg-v1",
		AnimationKey:            "plinko_drop_8",
		DefaultMotionMS:         1600,
		DefaultMaxDurationMS:    3000,
		MaxStakeMinor:           100_000,
		AllowedModes:            []string{"LOW", "MEDIUM", "HIGH"},
	},
	"limbo": {
		ModelID:                 "limbo",
		Category:                "limbo",
		SpecDigest:              "b145a7f3886c07df0c7fba3e4093c64bbbf33c88a3d6b49f3ef56c5ba0af79cb",
		SceneProfile:            "limbo_target",
		DefaultRendererKind:     "svg_dom",
		DefaultFallbackRenderer: "text_summary",
		AssetBundleID:           "core-zero-limbo-svg-v1",
		SimplifiedAssetBundleID: "core-zero-limbo-svg-v1",
		AnimationKey:            "limbo_multiplier_rise",
		DefaultMotionMS:         1100,
		DefaultMaxDurationMS:    2500,
		MaxStakeMinor:           100_000,
		AllowedModes:            []string{"TARGET_2X", "TARGET_4X", "TARGET_10X", "TARGET_25X", "TARGET_100X"},
	},
}

var rouletteRedSet = map[int]bool{
	1: true, 3: true, 5: true, 7: true, 9: true, 12: true,
	14: true, 16: true, 18: true, 19: true, 21: true, 23: true,
	25: true, 27: true, 30: true, 32: true, 34: true, 36: true,
}

var defaultSlotStrip = [32]string{
	"CHERRY", "LEMON", "CHERRY", "BAR", "CHERRY", "BELL", "LEMON", "CHERRY",
	"DIAMOND", "CHERRY", "LEMON", "BAR", "CHERRY", "LEMON", "CHERRY", "SEVEN",
	"CHERRY", "BAR", "LEMON", "CHERRY", "BELL", "LEMON", "CHERRY", "BAR",
	"DIAMOND", "CHERRY", "LEMON", "CHERRY", "BELL", "BAR", "LEMON", "CHERRY",
}

// LookupProfile retorna cópia do perfil congelado do modelo ou erro tipado.
func LookupProfile(modelID string) (ModelProfile, error) {
	p, ok := modelProfiles[modelID]
	if !ok {
		return ModelProfile{}, ErrUnsupportedModel
	}
	p.AllowedModes = append([]string(nil), p.AllowedModes...)
	return p, nil
}

// RouletteColor retorna a cor canônica da roleta europeia para casas 0..36.
func RouletteColor(pocket int) string {
	if pocket == 0 {
		return "GREEN"
	}
	if rouletteRedSet[pocket] {
		return "RED"
	}
	return "BLACK"
}

func slotStopSymbol(stop int) (string, bool) {
	if stop < 0 || stop >= len(defaultSlotStrip) {
		return "", false
	}
	return defaultSlotStrip[stop], true
}

func firstSlotStop(symbol string) (int, bool) {
	for i, s := range defaultSlotStrip {
		if s == symbol {
			return i, true
		}
	}
	return -1, false
}

func (p ModelProfile) allowsMode(mode string) bool {
	for _, m := range p.AllowedModes {
		if m == mode {
			return true
		}
	}
	return false
}

func plinkoBucketMult(mode string, bucket int) (int64, bool) {
	if bucket < 0 || bucket > 8 {
		return 0, false
	}
	switch mode {
	case "LOW":
		mults := [9]int64{550, 210, 110, 100, 42, 100, 110, 210, 550}
		return mults[bucket], true
	case "MEDIUM":
		mults := [9]int64{1300, 300, 140, 85, 0, 85, 140, 300, 1300}
		return mults[bucket], true
	case "HIGH":
		mults := [9]int64{2900, 450, 150, 30, 0, 30, 150, 450, 2900}
		return mults[bucket], true
	default:
		return 0, false
	}
}

func limboTargetForMode(mode string) (int64, bool) {
	switch mode {
	case "TARGET_2X":
		return 200, true
	case "TARGET_4X":
		return 400, true
	case "TARGET_10X":
		return 1000, true
	case "TARGET_25X":
		return 2500, true
	case "TARGET_100X":
		return 10000, true
	default:
		return 0, false
	}
}

func computeLimboResultX100(roll int) int64 {
	if roll < 0 || roll >= 9600 {
		return 100
	}
	return 960000 / int64(roll+1)
}
