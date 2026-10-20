"""Geração de gráficos reproduzíveis (Matplotlib headless) para relatórios Monte Carlo."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

from .models import SimulationRawResult


def generate_all_charts(
    sims_10m: dict[str, SimulationRawResult],
    summaries: list[dict[str, Any]],
    charts_dir: Path,
) -> list[Path]:
    charts_dir.mkdir(parents=True, exist_ok=True)
    generated: list[Path] = []

    generated.append(_plot_rtp_convergence(sims_10m, charts_dir / "rtp_convergence_10m.png"))
    generated.append(_plot_outcome_distributions(sims_10m, charts_dir / "outcome_distributions_10m.png"))
    generated.append(_plot_variance_ci(summaries, charts_dir / "variance_ci_comparison.png"))
    return generated


def _plot_rtp_convergence(sims_10m: dict[str, SimulationRawResult], out_path: Path) -> Path:
    fig, axes = plt.subplots(2, 2, figsize=(13, 8.5), constrained_layout=True)
    order = ["coinflip", "dice", "roulette_eu", "slots_3x1"]
    for ax, mid in zip(axes.flat, order):
        sim = sims_10m[mid]
        spec = sim.spec
        xs = sim.checkpoints_n.astype(np.float64)
        ys = sim.checkpoints_rtp * 100.0
        theo = spec.theoretical_rtp * 100.0
        band = 1.96 * (spec.theoretical_std / np.sqrt(xs)) * 100.0

        ax.fill_between(xs, theo - band, theo + band, color="#93c5fd", alpha=0.35, label="IC 95% teórico")
        ax.axhline(theo, color="#1d4ed8", linestyle="--", linewidth=1.4, label=f"RTP Teórico ({theo:.2f}%)")
        ax.plot(xs, ys, color="#0f172a", linewidth=1.6, label="RTP Observado")
        ax.set_xscale("log")
        ax.set_title(f"{mid} ({spec.mode}) — σ={spec.theoretical_std:.2f}", fontsize=11, fontweight="bold")
        ax.set_xlabel("Rodadas (escala log)")
        ax.set_ylabel("RTP (%)")
        ax.grid(True, linestyle=":", alpha=0.5)
        ax.legend(fontsize=8, loc="upper right")

    fig.suptitle("CORE_ZERO — Convergência de RTP até 10.000.000 Rodadas (Bandas IC 95%)", fontsize=13, fontweight="bold")
    fig.savefig(out_path, dpi=150)
    plt.close(fig)
    return out_path


def _plot_outcome_distributions(sims_10m: dict[str, SimulationRawResult], out_path: Path) -> Path:
    fig, axes = plt.subplots(2, 2, figsize=(14, 8.5), constrained_layout=True)
    order = ["coinflip", "dice", "roulette_eu", "slots_3x1"]
    for ax, mid in zip(axes.flat, order):
        sim = sims_10m[mid]
        spec = sim.spec
        obs_pct = (sim.counts / float(sim.rounds)) * 100.0
        exp_pct = spec.expected_probs * 100.0
        x = np.arange(len(spec.categories))
        w = 0.42
        ax.bar(x - w / 2, exp_pct, width=w, color="#94a3b8", label="Esperado (%)")
        ax.bar(x + w / 2, obs_pct, width=w, color="#0284c7", label="Observado (%)")
        ax.set_title(f"{mid} — N={sim.rounds:,}", fontsize=11, fontweight="bold")
        ax.set_ylabel("Frequência (%)")
        if len(spec.categories) <= 10:
            ax.set_xticks(x)
            ax.set_xticklabels(spec.categories, rotation=25 if mid == "slots_3x1" else 0, fontsize=8)
        else:
            ax.set_xticks(np.arange(0, 37, 4))
            ax.set_xlabel("Casa (0..36)")
        if mid == "slots_3x1":
            ax.set_yscale("log")
        ax.grid(True, axis="y", linestyle=":", alpha=0.5)
        ax.legend(fontsize=8)

    fig.suptitle("CORE_ZERO — Distribuição Esperada vs Observada (10.000.000 Rodadas)", fontsize=13, fontweight="bold")
    fig.savefig(out_path, dpi=150)
    plt.close(fig)
    return out_path


def _plot_variance_ci(summaries: list[dict[str, Any]], out_path: Path) -> Path:
    rounds_levels = sorted({int(s["rounds"]) for s in summaries})
    order = ["coinflip", "dice", "roulette_eu", "slots_3x1"]
    by_key = {(s["model_id"], int(s["rounds"])): s for s in summaries}

    fig, ax = plt.subplots(figsize=(10, 5.5), constrained_layout=True)
    x = np.arange(len(order))
    width = 0.24
    colors = ["#0ea5e9", "#2563eb", "#1e293b"]

    for idx, n in enumerate(rounds_levels[:3]):
        half_widths = []
        for mid in order:
            s = by_key[(mid, n)]
            lo, hi = s["ci_95_theoretical_band"]
            half_widths.append(((hi - lo) / 2.0) * 100.0)
        offset = (idx - (len(rounds_levels[:3]) - 1) / 2.0) * width
        ax.bar(x + offset, half_widths, width=width, color=colors[idx % len(colors)], label=f"N = {n:,}")

    ax.set_xticks(x)
    ax.set_xticklabels(order, fontsize=10)
    ax.set_yscale("log")
    ax.set_ylabel("Semi-largura do IC 95% de RTP (pontos %, log)")
    ax.set_title("Impacto da Variância na Precisão do RTP por Tamanho de Amostra", fontsize=12, fontweight="bold")
    ax.grid(True, axis="y", linestyle=":", alpha=0.5)
    ax.legend()
    fig.savefig(out_path, dpi=150)
    plt.close(fig)
    return out_path
