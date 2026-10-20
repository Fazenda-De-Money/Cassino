"""CLI de simulação Monte Carlo e validação cruzada de rodadas exportadas do Go."""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path
from typing import Any

import numpy as np

from .models import MODELS, SLOT_TIERS, SimulationRawResult, simulate_model
from .plots import generate_all_charts
from .stats import evaluate_simulation


def _write_csv_summary(summaries: list[dict[str, Any]], csv_path: Path) -> None:
    fields = [
        "model_id",
        "version",
        "mode",
        "rounds",
        "seed",
        "theoretical_rtp",
        "observed_rtp",
        "rtp_diff",
        "rtp_z_score",
        "theoretical_variance",
        "observed_variance",
        "theoretical_std",
        "observed_std",
        "ci95_low",
        "ci95_high",
        "within_95_ci",
        "within_99_ci",
        "chi2_statistic",
        "chi2_p_value",
        "chi2_df",
        "cochran_grouped",
        "total_variation_distance",
        "max_abs_prob_error",
    ]
    with csv_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        for s in summaries:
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


def verify_go_draws_jsonl(jsonl_paths: list[Path]) -> list[dict[str, Any]]:
    """Valida estatisticamente arquivos JSONL gerados pelo Go engine-cli (crypto/rand + HMAC-SHA256)."""
    reports: list[dict[str, Any]] = []
    slot_label_idx = {name: i for i, (name, _, _, _) in enumerate(SLOT_TIERS)}

    for path in jsonl_paths:
        rows: list[dict[str, Any]] = []
        with path.open("r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line:
                    rows.append(json.loads(line))
        if not rows:
            raise ValueError(f"Arquivo vazio: {path}")

        model_id = rows[0]["model_id"]
        if model_id not in MODELS:
            raise ValueError(f"Modelo inválido em {path}: {model_id}")
        spec = MODELS[model_id]
        counts = np.zeros(len(spec.categories), dtype=np.int64)
        sum_r = 0.0
        sum_r2 = 0.0
        hits = 0
        seen_nonces: set[int] = set()

        for idx, r in enumerate(rows):
            if r.get("model_id") != model_id:
                raise ValueError(f"Linha {idx} com model_id divergente: {r.get('model_id')} != {model_id}")
            nonce = int(r["nonce"])
            if nonce <= 0 or nonce in seen_nonces:
                raise ValueError(f"Nonce inválido ou duplicado na linha {idx}: {nonce}")
            seen_nonces.add(nonce)

            mult = float(r["multiplier_num"]) / float(r["multiplier_den"])
            sum_r += mult
            sum_r2 += mult * mult
            if r["won"]:
                hits += 1
            if model_id == "coinflip":
                val = r.get("value")
                if val == "CARA":
                    counts[0] += 1
                elif val == "COROA":
                    counts[1] += 1
                else:
                    raise ValueError(f"Valor coinflip inválido: {val!r}")
            elif model_id == "dice":
                face = int(r["value"])
                if face < 1 or face > 6:
                    raise ValueError(f"Face dice fora de [1,6]: {face}")
                counts[face - 1] += 1
            elif model_id == "roulette_eu":
                pocket = int(str(r["value"]).split(":", 1)[0])
                if pocket < 0 or pocket > 36:
                    raise ValueError(f"Casa roleta fora de [0,36]: {pocket}")
                counts[pocket] += 1
            elif model_id == "slots_3x1":
                lbl = r.get("label")
                if lbl not in slot_label_idx:
                    raise ValueError(f"Label slots inválido: {lbl!r}")
                counts[slot_label_idx[lbl]] += 1

        raw = SimulationRawResult(
            spec=spec,
            rounds=len(rows),
            seed=-1,
            counts=counts,
            sum_r=sum_r,
            sum_r2=sum_r2,
            hits=hits,
            checkpoints_n=np.array([len(rows)], dtype=np.int64),
            checkpoints_rtp=np.array([sum_r / len(rows)], dtype=np.float64),
        )
        rep = evaluate_simulation(raw)
        rep["source_file"] = str(path)
        reports.append(rep)
    return reports


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Simulador estatístico CORE_ZERO")
    parser.add_argument("--rounds", default="100000,1000000,10000000", help="Tamanhos separados por vírgula")
    parser.add_argument("--models", default="all", help="all ou lista separada por vírgula")
    parser.add_argument("--seed", type=int, default=20260402, help="Seed base determinística")
    parser.add_argument("--out-dir", default="../reports/stats", help="Diretório de saída dos relatórios")
    parser.add_argument("--verify-go-draws", nargs="*", default=[], help="JSONLs exportados pelo Go para validação")
    args = parser.parse_args(argv)

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    if args.verify_go_draws:
        go_reports = verify_go_draws_jsonl([Path(p) for p in args.verify_go_draws])
        out_go = out_dir / "go_engine_validation.json"
        out_go.write_text(json.dumps(go_reports, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"Validação de {len(go_reports)} arquivos do Go salva em {out_go}")
        return 0

    round_sizes = [int(x.strip()) for x in args.rounds.split(",") if x.strip()]
    model_ids = list(MODELS.keys()) if args.models == "all" else [m.strip() for m in args.models.split(",") if m.strip()]

    summaries: list[dict[str, Any]] = []
    sims_largest: dict[str, SimulationRawResult] = {}
    max_rounds = max(round_sizes)

    for m_idx, mid in enumerate(model_ids):
        for r_idx, n in enumerate(round_sizes):
            run_seed = args.seed + m_idx * 100 + r_idx
            raw = simulate_model(mid, n, seed=run_seed)
            rep = evaluate_simulation(raw)
            summaries.append(rep)
            if n == max_rounds:
                sims_largest[mid] = raw
            print(
                f"[{mid:11s} | N={n:10,d}] RTP_obs={rep['observed_rtp']*100:.4f}% "
                f"(theo={rep['theoretical_rtp']*100:.4f}%, z={rep['rtp_z_score']:+.2f}, "
                f"chi2_p={rep['chisquare']['p_value']:.4f})"
            )

    (out_dir / "summary_all.json").write_text(
        json.dumps(summaries, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    _write_csv_summary(summaries, out_dir / "summary_all.csv")

    if len(sims_largest) == len(MODELS):
        generate_all_charts(sims_largest, summaries, out_dir / "charts")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
