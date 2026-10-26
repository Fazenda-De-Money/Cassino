"""Testes unitários e de paridade cruzada (Go vs Python) do simulador estatístico."""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pytest

from simulator.cli import verify_go_draws_jsonl
from simulator.models import MODELS, SLOT_STRIP_CODES, _SLOT_PAYOUT_LUT, _SLOT_TIER_LUT, simulate_model
from simulator.stats import CERTIFICATION_DISCLAIMER, evaluate_simulation


def test_exhaustive_python_models_parity() -> None:
    # Coinflip
    cf = MODELS["coinflip"]
    assert abs(cf.theoretical_rtp - 0.98) < 1e-12
    assert abs(cf.theoretical_variance - 0.9604) < 1e-12

    # Dice EXACT
    d = MODELS["dice"]
    assert abs(d.theoretical_rtp - 0.96) < 1e-12
    assert abs(d.theoretical_variance - 4.608) < 1e-12

    # Roulette STRAIGHT
    r = MODELS["roulette_eu"]
    assert abs(r.theoretical_rtp - 36.0 / 37.0) < 1e-12
    assert abs(r.theoretical_variance - (46656.0 / 1369.0)) < 1e-12

    # Slots 3x1: enumeração exaustiva 32^3 = 32.768
    a_idx, b_idx, c_idx = np.meshgrid(np.arange(32), np.arange(32), np.arange(32), indexing="ij")
    sa = SLOT_STRIP_CODES[a_idx.ravel()]
    sb = SLOT_STRIP_CODES[b_idx.ravel()]
    sc = SLOT_STRIP_CODES[c_idx.ravel()]
    tiers = _SLOT_TIER_LUT[sa, sb, sc]
    payouts = _SLOT_PAYOUT_LUT[sa, sb, sc]

    counts = np.bincount(tiers, minlength=8)
    s = MODELS["slots_3x1"]
    assert np.allclose(counts / 32768.0, s.expected_probs, atol=1e-12)
    er = float(np.mean(payouts))
    var = float(np.var(payouts))
    assert abs(er - s.theoretical_rtp) < 1e-12
    assert abs(var - s.theoretical_variance) < 1e-12


def test_cochran_grouping_on_100k_slots() -> None:
    raw = simulate_model("slots_3x1", 100_000, seed=42)
    rep = evaluate_simulation(raw)
    assert rep["chisquare"]["cochran_grouped"] is True
    assert rep["chisquare"]["min_expected_count"] >= 5.0
    assert CERTIFICATION_DISCLAIMER in rep["certification_disclaimer"]


def test_go_vectors_cross_parity() -> None:
    vec_path = Path(__file__).resolve().parents[2] / "reports" / "stats" / "go_test_vectors.json"
    if not vec_path.exists():
        return
    vectors = json.loads(vec_path.read_text(encoding="utf-8"))
    assert len(vectors) >= 8
    for v in vectors:
        assert v["model_id"] in MODELS
        if v["model_id"] == "slots_3x1":
            syms = v["outcome"]["symbols"]
            code_map = {"CHERRY": 0, "LEMON": 1, "BAR": 2, "BELL": 3, "DIAMOND": 4, "SEVEN": 5}
            a, b, c = (code_map[x] for x in syms)
            mult = float(_SLOT_PAYOUT_LUT[a, b, c])
            expected_payout = int(round(v["stake"] * mult))
            assert expected_payout == v["payout"]


def test_regression_aud009_small_rounds_checkpoints() -> None:
    for n in (1, 100, 999):
        raw = simulate_model("coinflip", n, seed=7)
        assert raw.rounds == n
        assert len(raw.checkpoints_n) >= 1
        assert int(raw.checkpoints_n[-1]) == n


def test_regression_aud009_verify_go_draws_rejects_invalid_and_duplicate_nonce(tmp_path: Path) -> None:
    dup_file = tmp_path / "dup.jsonl"
    dup_file.write_text(
        "\n".join([
            json.dumps({"model_id": "coinflip", "nonce": 1, "label": "WIN_MATCH", "value": "CARA", "won": True, "multiplier_num": 196, "multiplier_den": 100}),
            json.dumps({"model_id": "coinflip", "nonce": 1, "label": "LOSS", "value": "COROA", "won": False, "multiplier_num": 0, "multiplier_den": 100}),
        ]),
        encoding="utf-8",
    )
    with pytest.raises(ValueError, match="Nonce"):
        verify_go_draws_jsonl([dup_file])

    bad_val_file = tmp_path / "bad_val.jsonl"
    bad_val_file.write_text(
        json.dumps({"model_id": "coinflip", "nonce": 1, "label": "LOSS", "value": "INVALID_SIDE", "won": False, "multiplier_num": 0, "multiplier_den": 100}),
        encoding="utf-8",
    )
    with pytest.raises(ValueError, match="inválido"):
        verify_go_draws_jsonl([bad_val_file])


def test_simulate_model_validation_and_slots_reel_counts() -> None:
    res = simulate_model("slots_3x1", rounds=250, seed=42, chunk_size=100)
    assert res.reel_counts is not None
    assert len(res.reel_counts) == 3
    for reel in res.reel_counts:
        assert int(reel.sum()) == 250

    with pytest.raises(ValueError, match="desconhecido"):
        simulate_model("invalid_model", rounds=10, seed=1)
    with pytest.raises(ValueError, match="rounds"):
        simulate_model("coinflip", rounds=0, seed=1)
    with pytest.raises(ValueError, match="chunk_size"):
        simulate_model("coinflip", rounds=10, seed=1, chunk_size=0)
