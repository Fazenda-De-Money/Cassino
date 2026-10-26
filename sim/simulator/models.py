"""Definições exatas e simulador vetorizado (NumPy PCG64) dos 4 modelos experimentais."""

from __future__ import annotations

from dataclasses import dataclass
import math
from typing import Callable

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

# Tabela lookup 6x6x6 -> (tier_idx, payout_multiplier) para avaliação O(1) vetorizada de 10M rodadas.
_SLOT_TIER_LUT = np.empty((6, 6, 6), dtype=np.uint8)
_SLOT_PAYOUT_LUT = np.zeros((6, 6, 6), dtype=np.float64)
for _a in range(6):
    for _b in range(6):
        for _c in range(6):
            if _a == _b == _c:
                # 5=SEVEN->0, 4=DIAMOND->1, 3=BELL->2, 2=BAR->3, 1=LEMON->4, 0=CHERRY->5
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


def _build_specs() -> dict[str, ModelSpec]:
    # 1. coinflip (CARA vs COROA, 1.96x)
    cf_rtp = 0.5 * 1.96
    cf_var = 0.5 * (1.96 ** 2) - cf_rtp ** 2
    coinflip = ModelSpec(
        model_id="coinflip",
        version="v1.0.0",
        mode="STANDARD(choice=CARA)",
        categories=("CARA", "COROA"),
        expected_probs=np.array([0.5, 0.5], dtype=np.float64),
        theoretical_rtp=cf_rtp,
        house_edge=1.0 - cf_rtp,
        theoretical_variance=cf_var,
        theoretical_std=math.sqrt(cf_var),
        hit_frequency=0.5,
        chisquare_label="Uniformidade binária (CARA/COROA, df=1)",
    )

    # 2. dice EXACT target=6 (1..6, 5.76x)
    d_p = 1.0 / 6.0
    d_rtp = d_p * 5.76
    d_var = d_p * (5.76 ** 2) - d_rtp ** 2
    dice = ModelSpec(
        model_id="dice",
        version="v1.0.0",
        mode="EXACT(target=6)",
        categories=("1", "2", "3", "4", "5", "6"),
        expected_probs=np.full(6, 1.0 / 6.0, dtype=np.float64),
        theoretical_rtp=d_rtp,
        house_edge=1.0 - d_rtp,
        theoretical_variance=d_var,
        theoretical_std=math.sqrt(d_var),
        hit_frequency=d_p,
        chisquare_label="Uniformidade D6 (faces 1..6, df=5)",
    )

    # 3. roulette_eu STRAIGHT number=17 (0..36, 36x)
    r_p = 1.0 / 37.0
    r_rtp = 36.0 / 37.0
    r_var = r_p * (36.0 ** 2) - r_rtp ** 2
    roulette = ModelSpec(
        model_id="roulette_eu",
        version="v1.0.0",
        mode="STRAIGHT(number=17)",
        categories=tuple(str(i) for i in range(37)),
        expected_probs=np.full(37, 1.0 / 37.0, dtype=np.float64),
        theoretical_rtp=r_rtp,
        house_edge=1.0 - r_rtp,
        theoretical_variance=r_var,
        theoretical_std=math.sqrt(r_var),
        hit_frequency=r_p,
        chisquare_label="Uniformidade Roleta Europeia (0..36, df=36)",
    )

    # 4. slots_3x1 (8 tiers de pagamento sobre 32^3 = 32.768)
    probs = np.array([num / den for _, num, den, _ in SLOT_TIERS], dtype=np.float64)
    mults = np.array([m for _, _, _, m in SLOT_TIERS], dtype=np.float64)
    s_rtp = float(np.sum(probs * mults))
    s_var = float(np.sum(probs * (mults ** 2)) - s_rtp ** 2)
    s_hit = float(np.sum(probs[mults > 0]))
    slots = ModelSpec(
        model_id="slots_3x1",
        version="v1.0.0",
        mode="STANDARD",
        categories=tuple(name for name, _, _, _ in SLOT_TIERS),
        expected_probs=probs,
        theoretical_rtp=s_rtp,
        house_edge=1.0 - s_rtp,
        theoretical_variance=s_var,
        theoretical_std=math.sqrt(s_var),
        hit_frequency=s_hit,
        chisquare_label="Aderência aos 8 tiers da paytable slots_3x1",
    )

    return {
        "coinflip": coinflip,
        "dice": dice,
        "roulette_eu": roulette,
        "slots_3x1": slots,
    }


MODELS: dict[str, ModelSpec] = _build_specs()


def _log_checkpoints(n_total: int) -> np.ndarray:
    start = min(1000, n_total)
    num = min(80, n_total)
    pts = np.unique(np.geomspace(start, n_total, num=num, dtype=np.int64))
    if pts[-1] != n_total:
        pts = np.append(pts, n_total)
    return pts


def simulate_model(
    model_id: str,
    rounds: int,
    seed: int,
    chunk_size: int = 1_000_000,
) -> SimulationRawResult:
    """Executa simulação Monte Carlo vetorizada usando PCG64 + SeedSequence."""
    if model_id not in MODELS:
        raise ValueError(f"Modelo desconhecido: {model_id}")
    if rounds <= 0:
        raise ValueError("rounds deve ser > 0")
    if chunk_size <= 0:
        raise ValueError("chunk_size deve ser > 0")

    spec = MODELS[model_id]
    rng = np.random.Generator(np.random.PCG64(np.random.SeedSequence(seed)))
    counts = np.zeros(len(spec.categories), dtype=np.int64)
    reel_counts = [np.zeros(32, dtype=np.int64) for _ in range(3)] if model_id == "slots_3x1" else None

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
        # Verifica se algum checkpoint cai dentro deste chunk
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
        cur = min(chunk_size, rounds - done)
        if model_id == "coinflip":
            draws = rng.integers(0, 2, size=cur, dtype=np.int64)
            counts += np.bincount(draws, minlength=2)
            payouts = np.where(draws == 0, 1.96, 0.0)
        elif model_id == "dice":
            draws = rng.integers(0, 6, size=cur, dtype=np.int64)
            counts += np.bincount(draws, minlength=6)
            payouts = np.where(draws == 5, 5.76, 0.0)
        elif model_id == "roulette_eu":
            draws = rng.integers(0, 37, size=cur, dtype=np.int64)
            counts += np.bincount(draws, minlength=37)
            payouts = np.where(draws == 17, 36.0, 0.0)
        elif model_id == "slots_3x1":
            idx_a = rng.integers(0, 32, size=cur, dtype=np.int64)
            idx_b = rng.integers(0, 32, size=cur, dtype=np.int64)
            idx_c = rng.integers(0, 32, size=cur, dtype=np.int64)
            if reel_counts is None:
                raise RuntimeError("reel_counts deve ser inicializado para slots_3x1")
            reel_counts[0] += np.bincount(idx_a, minlength=32)
            reel_counts[1] += np.bincount(idx_b, minlength=32)
            reel_counts[2] += np.bincount(idx_c, minlength=32)
            sym_a = SLOT_STRIP_CODES[idx_a]
            sym_b = SLOT_STRIP_CODES[idx_b]
            sym_c = SLOT_STRIP_CODES[idx_c]
            tiers = _SLOT_TIER_LUT[sym_a, sym_b, sym_c]
            counts += np.bincount(tiers, minlength=8)
            payouts = _SLOT_PAYOUT_LUT[sym_a, sym_b, sym_c]
        else:
            raise ValueError(model_id)

        _record_checkpoints(payouts, done)
        done += cur

    return SimulationRawResult(
        spec=spec,
        rounds=rounds,
        seed=seed,
        counts=counts,
        sum_r=sum_r,
        sum_r2=sum_r2,
        hits=hits,
        checkpoints_n=checkpoints,
        checkpoints_rtp=cp_rtp,
        reel_counts=reel_counts,
    )
