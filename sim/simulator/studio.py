"""Orquestrador reproduzível de simulações Monte Carlo com limite de workers, memória e exportação."""

from __future__ import annotations

from concurrent.futures import ProcessPoolExecutor
import csv
from dataclasses import dataclass
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import platform
import time
from typing import Any

import numpy as np
import scipy

from .models import DEFAULT_MODE_BY_MODEL, MODEL_MODE_SPECS, SimulationRawResult, get_model_spec, resolve_chunk_size, simulate_model
from .stats import CERTIFICATION_DISCLAIMER, evaluate_simulation

MAX_SAFE_WORKERS = 4


@dataclass(frozen=True)
class SimulationTask:
    model_id: str
    mode: str
    rounds: int
    seed: int
    chunk_size: int
    max_mem_mb: int


def _execute_task(task: SimulationTask) -> tuple[SimulationRawResult, dict[str, Any]]:
    raw = simulate_model(
        task.model_id,
        task.rounds,
        seed=task.seed,
        chunk_size=task.chunk_size,
        mode=task.mode,
        max_mem_mb=task.max_mem_mb,
    )
    return raw, evaluate_simulation(raw)


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def resolve_worker_count(requested_workers: int) -> int:
    if requested_workers <= 0:
        raise ValueError("workers deve ser >= 1")
    hw_cap = min(os.cpu_count() or 1, MAX_SAFE_WORKERS)
    return min(requested_workers, hw_cap)


def resolve_tasks(
    model_ids: list[str],
    modes: list[str] | None,
    round_sizes: list[int],
    base_seed: int,
    chunk_size: int,
    max_mem_mb: int,
) -> list[SimulationTask]:
    tasks: list[SimulationTask] = []
    for m_idx, mid in enumerate(model_ids):
        if mid not in MODEL_MODE_SPECS:
            raise ValueError(f"Modelo desconhecido: {mid}")
        if not modes or modes == ["default"]:
            target_modes = [DEFAULT_MODE_BY_MODEL[mid]]
        elif modes == ["all"]:
            target_modes = list(MODEL_MODE_SPECS[mid].keys())
        else:
            target_modes = [m.strip().upper() for m in modes if m.strip()]
            # Valida existência de cada modo explicitado
            for md in target_modes:
                get_model_spec(mid, md)

        for md_idx, md in enumerate(target_modes):
            for r_idx, n in enumerate(round_sizes):
                effective_chunk = resolve_chunk_size(n, chunk_size, max_mem_mb)
                run_seed = base_seed + m_idx * 1000 + md_idx * 50 + r_idx
                tasks.append(SimulationTask(
                    model_id=mid,
                    mode=md,
                    rounds=n,
                    seed=run_seed,
                    chunk_size=effective_chunk,
                    max_mem_mb=max_mem_mb,
                ))
    return tasks


def write_csv_summary(summaries: list[dict[str, Any]], csv_path: Path) -> None:
    fields = [
        "model_id", "version", "mode", "rounds", "seed",
        "theoretical_rtp", "observed_rtp", "rtp_diff", "rtp_z_score",
        "theoretical_variance", "observed_variance", "theoretical_std", "observed_std",
        "observed_median", "p95", "p99", "cvar_top_1pct", "cvar_top_0_1pct", "etl_40x",
        "ci95_low", "ci95_high", "within_95_ci", "within_99_ci",
        "chi2_statistic", "chi2_p_value", "chi2_df", "cochran_grouped",
        "total_variation_distance", "max_abs_prob_error",
    ]
    with csv_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        for s in summaries:
            tail = s.get("tail_risk") or {}
            q = s.get("quantiles") or {}
            writer.writerow({
                "model_id": s["model_id"],
                "version": s["version"],
                "mode": s["mode"],
                "rounds": s["rounds"],
                "seed": s["seed"],
                "theoretical_rtp": f"{s['theoretical_rtp']:.10f}",
                "observed_rtp": f"{s['observed_rtp']:.10f}",
                "rtp_diff": f"{s['rtp_diff']:.10f}",
                "rtp_z_score": f"{s['rtp_z_score']:.6f}",
                "theoretical_variance": f"{s['theoretical_variance']:.10f}",
                "observed_variance": f"{s['observed_variance']:.10f}",
                "theoretical_std": f"{s['theoretical_std']:.10f}",
                "observed_std": f"{s['observed_std']:.10f}",
                "observed_median": "" if s.get("observed_median") is None else f"{s['observed_median']:.6f}",
                "p95": "" if q.get("p95") is None else f"{q['p95']:.6f}",
                "p99": "" if q.get("p99") is None else f"{q['p99']:.6f}",
                "cvar_top_1pct": "" if tail.get("cvar_top_1pct") is None else f"{tail['cvar_top_1pct']:.6f}",
                "cvar_top_0_1pct": "" if tail.get("cvar_top_0_1pct") is None else f"{tail['cvar_top_0_1pct']:.6f}",
                "etl_40x": "" if tail.get("etl_40x") is None else f"{tail['etl_40x']:.6f}",
                "ci95_low": f"{s['ci_95_theoretical_band'][0]:.10f}",
                "ci95_high": f"{s['ci_95_theoretical_band'][1]:.10f}",
                "within_95_ci": s["within_95_ci"],
                "within_99_ci": s["within_99_ci"],
                "chi2_statistic": f"{s['chisquare']['statistic']:.6f}",
                "chi2_p_value": f"{s['chisquare']['p_value']:.6f}",
                "chi2_df": s["chisquare"]["degrees_of_freedom"],
                "cochran_grouped": s["chisquare"]["cochran_grouped"],
                "total_variation_distance": f"{s['total_variation_distance']:.10f}",
                "max_abs_prob_error": f"{s['max_abs_prob_error']:.10f}",
            })


def write_jsonl_summary(summaries: list[dict[str, Any]], jsonl_path: Path, run_metadata: dict[str, Any]) -> None:
    with jsonl_path.open("w", encoding="utf-8") as f:
        for item in summaries:
            line = {
                "experiment_id": run_metadata["experiment_id"],
                "generated_at_utc": run_metadata["generated_at_utc"],
                **item,
            }
            f.write(json.dumps(line, ensure_ascii=False) + "\n")


def run_experiment(
    *,
    model_ids: list[str],
    modes: list[str] | None,
    round_sizes: list[int],
    seed: int,
    out_dir: Path,
    chunk_size: int = 1_000_000,
    workers: int = 1,
    max_mem_mb: int = 512,
    formats: tuple[str, ...] = ("json", "csv", "jsonl"),
    experiment_id: str = "default-experiment",
) -> dict[str, Any]:
    if not experiment_id or any(c in experiment_id for c in ("/", "\\", "..")):
        raise ValueError("experiment_id inválido")
    safe_workers = resolve_worker_count(workers)
    tasks = resolve_tasks(model_ids, modes, round_sizes, seed, chunk_size, max_mem_mb)

    t0 = time.monotonic()
    raw_by_key: dict[tuple[str, str, int], SimulationRawResult] = {}
    summaries: list[dict[str, Any]] = []

    if safe_workers > 1 and len(tasks) > 1:
        with ProcessPoolExecutor(max_workers=safe_workers) as pool:
            outputs = list(pool.map(_execute_task, tasks))
    else:
        outputs = [_execute_task(t) for t in tasks]

    for task, (raw, rep) in zip(tasks, outputs, strict=True):
        raw_by_key[(task.model_id, task.mode, task.rounds)] = raw
        summaries.append(rep)

    elapsed_ms = int((time.monotonic() - t0) * 1000)
    total_samples = sum(t.rounds for t in tasks)
    run_metadata = {
        "experiment_id": experiment_id,
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "python_version": platform.python_version(),
        "numpy_version": np.__version__,
        "scipy_version": scipy.__version__,
        "seed": seed,
        "workers_requested": workers,
        "workers_effective": safe_workers,
        "max_mem_mb": max_mem_mb,
        "chunk_size": chunk_size,
        "elapsed_ms": elapsed_ms,
        "total_samples_processed": total_samples,
        "disclaimer": CERTIFICATION_DISCLAIMER,
    }
    report = {
        "run_metadata": run_metadata,
        "results": summaries,
    }

    out_dir.mkdir(parents=True, exist_ok=True)
    exp_dir = out_dir / "experiments"
    exp_dir.mkdir(parents=True, exist_ok=True)

    written: list[Path] = []
    if "json" in formats:
        p_sum = out_dir / "summary_all.json"
        p_sum.write_text(json.dumps(summaries, indent=2, ensure_ascii=False), encoding="utf-8")
        p_rep = out_dir / "experiment_report.json"
        p_rep.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
        p_exp = exp_dir / f"{experiment_id}.json"
        p_exp.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
        written.extend([p_sum, p_rep, p_exp])
    if "csv" in formats:
        p_csv = out_dir / "summary_all.csv"
        write_csv_summary(summaries, p_csv)
        p_ecsv = exp_dir / f"{experiment_id}.csv"
        write_csv_summary(summaries, p_ecsv)
        written.extend([p_csv, p_ecsv])
    if "jsonl" in formats:
        p_jsonl = out_dir / "experiment_results.jsonl"
        write_jsonl_summary(summaries, p_jsonl, run_metadata)
        p_ejsonl = exp_dir / f"{experiment_id}.jsonl"
        write_jsonl_summary(summaries, p_ejsonl, run_metadata)
        written.extend([p_jsonl, p_ejsonl])

    artifacts = {
        str(p.relative_to(out_dir)): {
            "sha256": _sha256_file(p),
            "bytes": p.stat().st_size,
        }
        for p in written
    }
    manifest = {
        "experiment_id": experiment_id,
        "generated_at_utc": run_metadata["generated_at_utc"],
        "total_samples_processed": total_samples,
        "artifacts": artifacts,
    }
    (out_dir / "verification.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    (exp_dir / f"{experiment_id}.verification.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")

    return {"report": report, "raw_by_key": raw_by_key, "verification": manifest}
