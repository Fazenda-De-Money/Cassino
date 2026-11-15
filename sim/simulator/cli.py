"""CLI de simulação Monte Carlo, exportação reprodutível e validação cruzada de rodadas Go."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

import numpy as np

from .models import DEFAULT_MODE_BY_MODEL, MODELS, SLOT_TIERS, SimulationRawResult
from .plots import generate_all_charts
from .stats import evaluate_simulation
from .studio import run_experiment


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
        payout_hist: dict[float, int] = {}

        for idx, r in enumerate(rows):
            if r.get("model_id") != model_id:
                raise ValueError(f"Linha {idx} com model_id divergente: {r.get('model_id')} != {model_id}")
            nonce = int(r["nonce"])
            if nonce <= 0 or nonce in seen_nonces:
                raise ValueError(f"Nonce inválido ou duplicado na linha {idx}: {nonce}")
            seen_nonces.add(nonce)

            mult = float(r["multiplier_num"]) / float(r["multiplier_den"])
            payout_hist[mult] = payout_hist.get(mult, 0) + 1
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

        sorted_mults = sorted(payout_hist.keys())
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
            payout_values=np.array(sorted_mults, dtype=np.float64),
            payout_counts=np.array([payout_hist[m] for m in sorted_mults], dtype=np.int64),
        )
        rep = evaluate_simulation(raw)
        rep["source_file"] = str(path)
        reports.append(rep)
    return reports


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Simulation Studio estatístico CORE_ZERO")
    parser.add_argument("--rounds", default="100000,1000000,10000000", help="Tamanhos separados por vírgula")
    parser.add_argument("--models", default="all", help="all ou lista separada por vírgula")
    parser.add_argument("--modes", default="default", help="default, all ou lista separada por vírgula")
    parser.add_argument("--seed", type=int, default=20260402, help="Seed base determinística")
    parser.add_argument("--chunk-size", type=int, default=1_000_000, help="Tamanho máximo de lote vetorizado")
    parser.add_argument("--workers", type=int, default=1, help="Workers paralelos (limitado ao teto seguro)")
    parser.add_argument("--max-mem-mb", type=int, default=512, help="Teto aproximado de RAM por worker (MiB)")
    parser.add_argument("--formats", default="json,csv,jsonl", help="Formatos de exportação: json,csv,jsonl")
    parser.add_argument("--experiment-id", default="default-experiment", help="Identificador do experimento")
    parser.add_argument("--skip-charts", action="store_true", help="Pula geração de gráficos PNG")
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
    modes = [m.strip() for m in args.modes.split(",") if m.strip()]
    formats = tuple(fmt.strip().lower() for fmt in args.formats.split(",") if fmt.strip())

    result = run_experiment(
        model_ids=model_ids,
        modes=modes,
        round_sizes=round_sizes,
        seed=args.seed,
        out_dir=out_dir,
        chunk_size=args.chunk_size,
        workers=args.workers,
        max_mem_mb=args.max_mem_mb,
        formats=formats,
        experiment_id=args.experiment_id,
    )

    summaries = result["report"]["results"]
    for rep in summaries:
        print(
            f"[{rep['model_id']:11s} | {rep['mode']:22s} | N={rep['rounds']:10,d}] "
            f"RTP_obs={rep['observed_rtp']*100:.4f}% (theo={rep['theoretical_rtp']*100:.4f}%, "
            f"z={rep['rtp_z_score']:+.2f}, chi2_p={rep['chisquare']['p_value']:.4f})"
        )

    if not args.skip_charts:
        max_rounds = max(round_sizes)
        sims_largest = {}
        raw_by_key = result["raw_by_key"]
        for mid, default_mode in DEFAULT_MODE_BY_MODEL.items():
            key = (mid, default_mode, max_rounds)
            if key in raw_by_key:
                sims_largest[mid] = raw_by_key[key]
        if len(sims_largest) == len(MODELS):
            generate_all_charts(sims_largest, [s for s in summaries if s["model_id"] in sims_largest], out_dir / "charts")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
