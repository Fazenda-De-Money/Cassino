"""Definições exatas e simulador vetorizado (NumPy PCG64) dos 4 modelos experimentais."""

from __future__ import annotations

from dataclasses import dataclass
import math
import numpy as np

# Tira exata de 32 paradas idêntica a internal/model/slots.go
SLOT_STRIP: tuple[str, ...] = (
    "CHERRY", "LEMON", "CHERRY", "BAR", "CHERRY", "BELL", "LEMON", "CHERRY",
    "DIAMOND", "CHERRY", "LEMON", "BAR", "CHERRY", "LEMON", "CHERRY", "SEVEN",
    "CHERRY", "BAR", "LEMON", "CHERRY", "BELL", "LEMON", "CHERRY", "BAR",
    "DIAMOND", "CHERRY", "LEMON", "CHERRY", "BELL", "BAR", "LEMON", "CHERRY",
)

SLOT_CODE_MAP = {
    "CHERRY": 0,
    "LEMON": 1,
    "BAR": 2,
    "BELL": 3,
    "DIAMOND": 4,
    "SEVEN": 5,
}
SLOT_STRIP_CODES = np.array([SLOT_CODE_MAP[s] for s in SLOT_STRIP], dtype=np.uint8)

SLOT_TIERS: tuple[tuple[str, int, int, float], ...] = (
    ("TRIPLE_SEVEN", 1, 32768, 800.0),
    ("TRIPLE_DIAMOND", 8, 32768, 100.0),
    ("TRIPLE_BELL", 27, 32768, 50.0),
    ("TRIPLE_BAR", 125, 32768, 20.0),
    ("TRIPLE_LEMON", 512, 32768, 10.0),
    ("TRIPLE_CHERRY", 2197, 32768, 4.0),
    ("DOUBLE_CHERRY", 9633, 32768, 1.25),
    ("NO_WIN", 20265, 32768, 0.0),
)

ROULETTE_RED_NUMBERS = frozenset({
    1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
})
_ROULETTE_RED_MASK = np.array([n in ROULETTE_RED_NUMBERS for n in range(37)], dtype=bool)
_ROULETTE_BLACK_MASK = np.array([(n != 0 and n not in ROULETTE_RED_NUMBERS) for n in range(37)], dtype=bool)

_SLOT_TIER_LUT = np.empty((6, 6, 6), dtype=np.uint8)
_SLOT_PAYOUT_LUT = np.zeros((6, 6, 6), dtype=np.float64)
for _a in range(6):
    for _b in range(6):
        for _c in range(6):
            if _a == _b == _c:
                _tier = 5 - _a
                _SLOT_TIER_LUT[_a, _b, _c] = _tier
                _SLOT_PAYOUT_LUT[_a, _b, _c] = SLOT_TIERS[_tier][3]
            elif (_a == 0) + (_b == 0) + (_c == 0) == 2:
                _SLOT_TIER_LUT[_a, _b, _c] = 6
                _SLOT_PAYOUT_LUT[_a, _b, _c] = 1.25
            else:
                _SLOT_TIER_LUT[_a, _b, _c] = 7
                _SLOT_PAYOUT_LUT[_a, _b, _c] = 0.0


@dataclass(frozen=True)
class ModelSpec:
    model_id: str
    version: str
    mode: str
    categories: tuple[str, ...]
    expected_probs: np.ndarray
    theoretical_rtp: float
    house_edge: float
    theoretical_variance: float
    theoretical_std: float
    hit_frequency: float
    chisquare_label: str


@dataclass
class SimulationRawResult:
    spec: ModelSpec
    rounds: int
    seed: int
    counts: np.ndarray
    sum_r: float
    sum_r2: float
    hits: int
    checkpoints_n: np.ndarray
    checkpoints_rtp: np.ndarray
    reel_counts: list[np.ndarray] | None = None
    payout_values: np.ndarray | None = None
    payout_counts: np.ndarray | None = None


def _binary_spec(
    model_id: str,
    version: str,
    mode: str,
    categories: tuple[str, ...],
    expected_probs: np.ndarray,
    hit_prob: float,
    win_mult: float,
    chisquare_label: str,
) -> ModelSpec:
    rtp = hit_prob * win_mult
    var = hit_prob * (win_mult ** 2) - rtp ** 2
    return ModelSpec(
        model_id=model_id,
        version=version,
        mode=mode,
        categories=categories,
        expected_probs=expected_probs,
        theoretical_rtp=rtp,
        house_edge=1.0 - rtp,
        theoretical_variance=var,
        theoretical_std=math.sqrt(var),
        hit_frequency=hit_prob,
        chisquare_label=chisquare_label,
    )


def _build_mode_specs() -> dict[str, dict[str, ModelSpec]]:
    cf_std = _binary_spec(
        "coinflip", "v1.0.0", "STANDARD(choice=CARA)",
        ("CARA", "COROA"), np.array([0.5, 0.5], dtype=np.float64),
        0.5, 1.96, "Uniformidade binária (CARA/COROA, df=1)",
    )

    d_probs = np.full(6, 1.0 / 6.0, dtype=np.float64)
    d_cats = ("1", "2", "3", "4", "5", "6")
    dice_modes = {
        "EXACT": _binary_spec("dice", "v1.0.0", "EXACT(target=6)", d_cats, d_probs, 1.0 / 6.0, 5.76, "Uniformidade D6 (faces 1..6, df=5)"),
        "HIGH": _binary_spec("dice", "v1.0.0", "HIGH(>=4)", d_cats, d_probs, 0.5, 1.92, "Uniformidade D6 (faces 1..6, df=5)"),
        "LOW": _binary_spec("dice", "v1.0.0", "LOW(<=3)", d_cats, d_probs, 0.5, 1.92, "Uniformidade D6 (faces 1..6, df=5)"),
        "OVER_4": _binary_spec("dice", "v1.0.0", "OVER_4(>=5)", d_cats, d_probs, 1.0 / 3.0, 2.88, "Uniformidade D6 (faces 1..6, df=5)"),
    }

    r_probs = np.full(37, 1.0 / 37.0, dtype=np.float64)
    r_cats = tuple(str(i) for i in range(37))
    roulette_modes = {
        "STRAIGHT": _binary_spec("roulette_eu", "v1.0.0", "STRAIGHT(number=17)", r_cats, r_probs, 1.0 / 37.0, 36.0, "Uniformidade Roleta Europeia (0..36, df=36)"),
        "RED": _binary_spec("roulette_eu", "v1.0.0", "RED", r_cats, r_probs, 18.0 / 37.0, 2.0, "Uniformidade Roleta Europeia (0..36, df=36)"),
        "BLACK": _binary_spec("roulette_eu", "v1.0.0", "BLACK", r_cats, r_probs, 18.0 / 37.0, 2.0, "Uniformidade Roleta Europeia (0..36, df=36)"),
        "EVEN": _binary_spec("roulette_eu", "v1.0.0", "EVEN", r_cats, r_probs, 18.0 / 37.0, 2.0, "Uniformidade Roleta Europeia (0..36, df=36)"),
        "ODD": _binary_spec("roulette_eu", "v1.0.0", "ODD", r_cats, r_probs, 18.0 / 37.0, 2.0, "Uniformidade Roleta Europeia (0..36, df=36)"),
        "DOZEN_1": _binary_spec("roulette_eu", "v1.0.0", "DOZEN_1(1..12)", r_cats, r_probs, 12.0 / 37.0, 3.0, "Uniformidade Roleta Europeia (0..36, df=36)"),
        "DOZEN_2": _binary_spec("roulette_eu", "v1.0.0", "DOZEN_2(13..24)", r_cats, r_probs, 12.0 / 37.0, 3.0, "Uniformidade Roleta Europeia (0..36, df=36)"),
        "DOZEN_3": _binary_spec("roulette_eu", "v1.0.0", "DOZEN_3(25..36)", r_cats, r_probs, 12.0 / 37.0, 3.0, "Uniformidade Roleta Europeia (0..36, df=36)"),
    }

    s_probs = np.array([num / den for _, num, den, _ in SLOT_TIERS], dtype=np.float64)
    s_mults = np.array([m for _, _, _, m in SLOT_TIERS], dtype=np.float64)
    s_rtp = float(np.sum(s_probs * s_mults))
    s_var = float(np.sum(s_probs * (s_mults ** 2)) - s_rtp ** 2)
    s_hit = float(np.sum(s_probs[s_mults > 0]))
    slots_std = ModelSpec(
        model_id="slots_3x1", version="v1.0.0", mode="STANDARD",
        categories=tuple(name for name, _, _, _ in SLOT_TIERS),
        expected_probs=s_probs, theoretical_rtp=s_rtp, house_edge=1.0 - s_rtp,
        theoretical_variance=s_var, theoretical_std=math.sqrt(s_var),
        hit_frequency=s_hit, chisquare_label="Aderência aos 8 tiers da paytable slots_3x1",
    )

    return {
        "coinflip": {"STANDARD": cf_std},
        "dice": dice_modes,
        "roulette_eu": roulette_modes,
        "slots_3x1": {"STANDARD": slots_std},
    }


MODEL_MODE_SPECS: dict[str, dict[str, ModelSpec]] = _build_mode_specs()
DEFAULT_MODE_BY_MODEL: dict[str, str] = {
    "coinflip": "STANDARD",
    "dice": "EXACT",
    "roulette_eu": "STRAIGHT",
    "slots_3x1": "STANDARD",
}
MODELS: dict[str, ModelSpec] = {
    mid: MODEL_MODE_SPECS[mid][DEFAULT_MODE_BY_MODEL[mid]] for mid in DEFAULT_MODE_BY_MODEL
}


def get_model_spec(model_id: str, mode: str | None = None) -> tuple[str, ModelSpec]:
    if model_id not in MODEL_MODE_SPECS:
        raise ValueError(f"Modelo desconhecido: {model_id}")
    resolved_mode = (mode or DEFAULT_MODE_BY_MODEL[model_id]).strip().upper()
    if resolved_mode not in MODEL_MODE_SPECS[model_id]:
        raise ValueError(f"Modo inválido {resolved_mode!r} para modelo {model_id}")
    return resolved_mode, MODEL_MODE_SPECS[model_id][resolved_mode]


def resolve_chunk_size(rounds: int, chunk_size: int, max_mem_mb: int) -> int:
    if rounds <= 0:
        raise ValueError("rounds deve ser > 0")
    if chunk_size <= 0:
        raise ValueError("chunk_size deve ser > 0")
    if max_mem_mb < 16:
        raise ValueError("max_mem_mb deve ser >= 16")
    # ~64 bytes/rodada de pico considerando draws + payouts + máscaras temporárias.
    mem_cap = max(10_000, (max_mem_mb * 1024 * 1024) // 64)
    return min(rounds, chunk_size, mem_cap)


def _log_checkpoints(n_total: int) -> np.ndarray:
    start = min(1000, n_total)
    num = min(80, n_total)
    pts = np.unique(np.geomspace(start, n_total, num=num, dtype=np.int64))
    if pts[-1] != n_total:
        pts = np.append(pts, n_total)
    return pts


def _payout_histogram_spec(model_id: str, mode_key: str) -> tuple[np.ndarray, float]:
    if model_id == "slots_3x1":
        # SLOT_TIERS ordenados por multiplicador decrescente; histograma crescente facilita CDF/quantis.
        vals = np.array([m for _, _, _, m in reversed(SLOT_TIERS)], dtype=np.float64)
        return vals, 0.0
    mult_map = {
        ("coinflip", "STANDARD"): 1.96,
        ("dice", "EXACT"): 5.76,
        ("dice", "HIGH"): 1.92,
        ("dice", "LOW"): 1.92,
        ("dice", "OVER_4"): 2.88,
        ("roulette_eu", "STRAIGHT"): 36.0,
        ("roulette_eu", "RED"): 2.0,
        ("roulette_eu", "BLACK"): 2.0,
        ("roulette_eu", "EVEN"): 2.0,
        ("roulette_eu", "ODD"): 2.0,
        ("roulette_eu", "DOZEN_1"): 3.0,
        ("roulette_eu", "DOZEN_2"): 3.0,
        ("roulette_eu", "DOZEN_3"): 3.0,
    }
    win_mult = mult_map[(model_id, mode_key)]
    return np.array([0.0, win_mult], dtype=np.float64), win_mult


def _roulette_win_mask(mode_key: str, draws: np.ndarray) -> np.ndarray:
    if mode_key == "STRAIGHT":
        return draws == 17
    if mode_key == "RED":
        return _ROULETTE_RED_MASK[draws]
    if mode_key == "BLACK":
        return _ROULETTE_BLACK_MASK[draws]
    if mode_key == "EVEN":
        return (draws != 0) & ((draws & 1) == 0)
    if mode_key == "ODD":
        return (draws & 1) == 1
    if mode_key == "DOZEN_1":
        return (draws >= 1) & (draws <= 12)
    if mode_key == "DOZEN_2":
        return (draws >= 13) & (draws <= 24)
    return (draws >= 25) & (draws <= 36)


def simulate_model(
    model_id: str,
    rounds: int,
    seed: int,
    chunk_size: int = 1_000_000,
    *,
    mode: str | None = None,
    max_mem_mb: int = 512,
) -> SimulationRawResult:
    """Executa simulação Monte Carlo vetorizada usando PCG64 + SeedSequence com teto de memória."""
    mode_key, spec = get_model_spec(model_id, mode)
    effective_chunk = resolve_chunk_size(rounds, chunk_size, max_mem_mb)

    rng = np.random.Generator(np.random.PCG64(np.random.SeedSequence(seed)))
    counts = np.zeros(len(spec.categories), dtype=np.int64)
    reel_counts = [np.zeros(32, dtype=np.int64) for _ in range(3)] if model_id == "slots_3x1" else None
    payout_values, win_mult = _payout_histogram_spec(model_id, mode_key)
    payout_counts = np.zeros(len(payout_values), dtype=np.int64)

    checkpoints = _log_checkpoints(rounds)
    cp_rtp = np.zeros(len(checkpoints), dtype=np.float64)
    cp_idx = 0
    done = 0
    sum_r = 0.0
    sum_r2 = 0.0
    hits = 0

    def _record_checkpoints(payouts_chunk: np.ndarray, start_n: int) -> None:
        nonlocal cp_idx, sum_r, sum_r2, hits
        n_c = len(payouts_chunk)
        end_n = start_n + n_c
        if cp_idx < len(checkpoints) and checkpoints[cp_idx] <= end_n:
            csum = np.cumsum(payouts_chunk, dtype=np.float64)
            while cp_idx < len(checkpoints) and checkpoints[cp_idx] <= end_n:
                local_pos = int(checkpoints[cp_idx] - start_n)
                cp_rtp[cp_idx] = (sum_r + csum[local_pos - 1]) / float(checkpoints[cp_idx])
                cp_idx += 1
        sum_r += float(np.sum(payouts_chunk, dtype=np.float64))
        sum_r2 += float(np.sum(payouts_chunk * payouts_chunk, dtype=np.float64))
        hits += int(np.count_nonzero(payouts_chunk > 0))

    while done < rounds:
        cur = min(effective_chunk, rounds - done)
        if model_id == "coinflip":
            draws = rng.integers(0, 2, size=cur, dtype=np.int64)
            counts += np.bincount(draws, minlength=2)
            won = draws == 0
            payouts = np.where(won, win_mult, 0.0)
        elif model_id == "dice":
            draws = rng.integers(0, 6, size=cur, dtype=np.int64)
            counts += np.bincount(draws, minlength=6)
            if mode_key == "EXACT":
                won = draws == 5
            elif mode_key == "HIGH":
                won = draws >= 3
            elif mode_key == "LOW":
                won = draws <= 2
            else:
                won = draws >= 4
            payouts = np.where(won, win_mult, 0.0)
        elif model_id == "roulette_eu":
            draws = rng.integers(0, 37, size=cur, dtype=np.int64)
            counts += np.bincount(draws, minlength=37)
            won = _roulette_win_mask(mode_key, draws)
            payouts = np.where(won, win_mult, 0.0)
        elif model_id == "slots_3x1":
            idx_a = rng.integers(0, 32, size=cur, dtype=np.int64)
            idx_b = rng.integers(0, 32, size=cur, dtype=np.int64)
            idx_c = rng.integers(0, 32, size=cur, dtype=np.int64)
            if reel_counts is None:
                raise RuntimeError("reel_counts deve ser inicializado para slots_3x1")
            reel_counts[0] += np.bincount(idx_a, minlength=32)
            reel_counts[1] += np.bincount(idx_b, minlength=32)
            reel_counts[2] += np.bincount(idx_c, minlength=32)
            sym_a, sym_b, sym_c = SLOT_STRIP_CODES[idx_a], SLOT_STRIP_CODES[idx_b], SLOT_STRIP_CODES[idx_c]
            tiers = _SLOT_TIER_LUT[sym_a, sym_b, sym_c]
            tier_counts = np.bincount(tiers, minlength=8)
            counts += tier_counts
            # payout_values está em ordem crescente (inverso de SLOT_TIERS)
            payout_counts += tier_counts[::-1]
            payouts = _SLOT_PAYOUT_LUT[sym_a, sym_b, sym_c]
            _record_checkpoints(payouts, done)
            done += cur
            continue
        else:
            raise ValueError(model_id)

        win_count = int(np.count_nonzero(won))
        payout_counts[0] += cur - win_count
        payout_counts[1] += win_count
        _record_checkpoints(payouts, done)
        done += cur

    return SimulationRawResult(
        spec=spec, rounds=rounds, seed=seed, counts=counts,
        sum_r=sum_r, sum_r2=sum_r2, hits=hits,
        checkpoints_n=checkpoints, checkpoints_rtp=cp_rtp,
        reel_counts=reel_counts, payout_values=payout_values, payout_counts=payout_counts,
    )
