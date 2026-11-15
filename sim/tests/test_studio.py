"""Testes do Simulation Studio, modos parametrizáveis, métricas avançadas e exportação."""

from __future__ import annotations

import csv
import hashlib
import json
from pathlib import Path

from simulator import (
    ANALYSIS_LIMITATIONS,
    evaluate_simulation,
    get_model_spec,
    resolve_chunk_size,
    run_experiment,
    simulate_model,
)
from simulator.cli import main as cli_main


def test_multi_mode_specs_and_tail_metrics() -> None:
    for mid, mode in [
        ("coinflip", "STANDARD"),
        ("dice", "HIGH"),
        ("dice", "OVER_4"),
        ("roulette_eu", "RED"),
        ("roulette_eu", "DOZEN_1"),
        ("slots_3x1", "STANDARD"),
    ]:
        _, spec = get_model_spec(mid, mode)
        raw = simulate_model(mid, rounds=20_000, seed=12345, mode=mode, max_mem_mb=64)
        rep = evaluate_simulation(raw)
        assert rep["sample_size"] == 20_000
        assert rep["observed_median"] is not None
        assert len(rep["empirical_cdf"]) >= 2
        assert abs(rep["empirical_cdf"][-1]["cumulative_prob"] - 1.0) < 1e-12
        assert rep["tail_risk"]["cvar_top_1pct"] >= rep["observed_rtp"]
        assert rep["tail_risk"]["prob_no_win"] >= 0.0
        assert len(rep["analysis_limitations"]) == len(ANALYSIS_LIMITATIONS)
        assert abs(spec.theoretical_rtp - rep["theoretical_rtp"]) < 1e-12


def test_reproducibility_workers_and_memory_cap(tmp_path: Path) -> None:
    c1 = resolve_chunk_size(rounds=5_000_000, chunk_size=2_000_000, max_mem_mb=16)
    assert c1 <= (16 * 1024 * 1024) // 64

    out1 = tmp_path / "run1"
    out2 = tmp_path / "run2"
    r1 = run_experiment(
        model_ids=["coinflip", "dice"],
        modes=["default"],
        round_sizes=[10_000],
        seed=777,
        out_dir=out1,
        workers=1,
        max_mem_mb=64,
        experiment_id="repro-check",
    )
    r2 = run_experiment(
        model_ids=["coinflip", "dice"],
        modes=["default"],
        round_sizes=[10_000],
        seed=777,
        out_dir=out2,
        workers=2,
        max_mem_mb=64,
        experiment_id="repro-check",
    )

    res1 = r1["report"]["results"]
    res2 = r2["report"]["results"]
    assert res1 == res2
    a1 = r1["verification"]["artifacts"]
    a2 = r2["verification"]["artifacts"]
    for deterministic_file in ("summary_all.json", "summary_all.csv", "experiments/repro-check.csv"):
        assert a1[deterministic_file]["sha256"] == a2[deterministic_file]["sha256"]


def test_exports_csv_json_jsonl_and_verification_manifest(tmp_path: Path) -> None:
    out_dir = tmp_path / "exports"
    rc = cli_main([
        "--rounds", "5000",
        "--models", "coinflip,slots_3x1",
        "--modes", "STANDARD",
        "--seed", "99",
        "--workers", "2",
        "--max-mem-mb", "64",
        "--formats", "json,csv,jsonl",
        "--experiment-id", "exp-09b",
        "--skip-charts",
        "--out-dir", str(out_dir),
    ])
    assert rc == 0

    for rel in (
        "summary_all.json",
        "experiment_report.json",
        "summary_all.csv",
        "experiment_results.jsonl",
        "verification.json",
        "experiments/exp-09b.json",
        "experiments/exp-09b.csv",
        "experiments/exp-09b.jsonl",
    ):
        assert (out_dir / rel).exists(), f"artefato ausente: {rel}"

    manifest = json.loads((out_dir / "verification.json").read_text(encoding="utf-8"))
    for rel, meta in manifest["artifacts"].items():
        digest = hashlib.sha256((out_dir / rel).read_bytes()).hexdigest()
        assert digest == meta["sha256"]

    with (out_dir / "summary_all.csv").open("r", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
        assert len(rows) == 2
        assert rows[1]["cvar_top_0_1pct"] != ""

    lines = (out_dir / "experiment_results.jsonl").read_text(encoding="utf-8").splitlines()
    assert len(lines) == 2
    assert json.loads(lines[0])["experiment_id"] == "exp-09b"
