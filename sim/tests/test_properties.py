"""Testes baseados em propriedades (Hypothesis) para simulador, HMACStreamPy e métricas."""

from __future__ import annotations

from hypothesis import given, settings, strategies as st
import pytest

from simulator import evaluate_simulation, resolve_chunk_size, simulate_model
from simulator.cross_verify import HMACStreamPy, compute_payout_py, validate_params_py

SEED_HEX = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"


@settings(max_examples=40)
@given(
    rounds=st.integers(min_value=1, max_value=10_000_000),
    chunk_size=st.integers(min_value=1, max_value=5_000_000),
    max_mem_mb=st.integers(min_value=16, max_value=2048),
)
def test_property_chunk_size_respects_bounds(rounds: int, chunk_size: int, max_mem_mb: int) -> None:
    eff = resolve_chunk_size(rounds, chunk_size, max_mem_mb)
    assert 1 <= eff <= rounds
    assert eff <= chunk_size
    assert eff <= max(10_000, (max_mem_mb * 1024 * 1024) // 64)


@settings(max_examples=40)
@given(
    bound=st.integers(min_value=1, max_value=10_000),
    nonce=st.integers(min_value=1, max_value=10_000),
)
def test_property_hmac_stream_py_bounded_and_deterministic(bound: int, nonce: int) -> None:
    s1 = HMACStreamPy(SEED_HEX, "hyp-client", nonce)
    s2 = HMACStreamPy(SEED_HEX, "hyp-client", nonce)
    v1 = s1.uint64n(bound)
    v2 = s2.uint64n(bound)
    assert 0 <= v1 < bound
    assert v1 == v2
    assert s1.draws == s2.draws


@settings(max_examples=30)
@given(
    target=st.integers(min_value=-20, max_value=20),
    number=st.integers(min_value=-20, max_value=60),
)
def test_property_param_validation_domains(target: int, number: int) -> None:
    if 1 <= target <= 6:
        assert validate_params_py("dice", {"mode": "EXACT", "target": target})["target"] == target
    else:
        with pytest.raises(ValueError):
            validate_params_py("dice", {"mode": "EXACT", "target": target})

    if 0 <= number <= 36:
        assert validate_params_py("roulette_eu", {"mode": "STRAIGHT", "number": number})["number"] == number
    else:
        with pytest.raises(ValueError):
            validate_params_py("roulette_eu", {"mode": "STRAIGHT", "number": number})


@settings(max_examples=20)
@given(
    rounds=st.integers(min_value=10, max_value=2000),
    seed=st.integers(min_value=1, max_value=100_000),
)
def test_property_simulation_invariants(rounds: int, seed: int) -> None:
    raw = simulate_model("dice", rounds=rounds, seed=seed, mode="HIGH", max_mem_mb=64)
    rep = evaluate_simulation(raw)
    assert int(raw.counts.sum()) == rounds
    assert rep["sample_size"] == rounds
    assert 0.0 <= rep["observed_hit_frequency"] <= 1.0
    assert abs(rep["empirical_cdf"][-1]["cumulative_prob"] - 1.0) < 1e-12
    assert compute_payout_py(500, 192, 100) == 960
