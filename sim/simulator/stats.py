"""Cálculo de métricas estatísticas, intervalos de confiança e testes de aderência."""

from __future__ import annotations

import math
from typing import Any

import numpy as np
from scipy import stats

from .models import SimulationRawResult

CERTIFICATION_DISCLAIMER = (
    "AVISO: Aprovação em testes estatísticos (qui-quadrado, IC, desvio de distribuição) "
    "detecta desvios óbvios de implementação, mas NÃO equivale à certificação formal de "
    "segurança criptográfica do RNG. A segurança criptográfica deriva do CSPRNG (crypto/rand), "
    "HMAC-SHA256, rejection sampling exato e isolamento do ciclo de vida de sementes."
)


def _chisquare_with_cochran(observed: np.ndarray, expected: np.ndarray) -> dict[str, Any]:
    """Executa qui-quadrado de Pearson garantindo regra de Cochran (E_i >= 5)."""
    grouped = False
    obs = observed.astype(np.float64)
    exp = expected.astype(np.float64)

    # Agrupa células da cauda rara caso alguma célula tenha esperado < 5 (ex.: TRIPLE_SEVEN em 100k).
    while len(exp) > 2 and np.min(exp) < 5.0:
        grouped = True
        min_idx = int(np.argmin(exp))
        partner_idx = min_idx + 1 if min_idx < len(exp) - 1 else min_idx - 1
        lo, hi = sorted((min_idx, partner_idx))
        obs[hi] += obs[lo]
        exp[hi] += exp[lo]
        obs = np.delete(obs, lo)
        exp = np.delete(exp, lo)

    chi2_res = stats.chisquare(f_obs=obs, f_exp=exp)
    return {
        "statistic": float(chi2_res.statistic),
        "p_value": float(chi2_res.pvalue),
        "degrees_of_freedom": int(len(obs) - 1),
        "cochran_grouped": grouped,
        "min_expected_count": float(np.min(exp)),
        "passed_alpha_0_01": bool(chi2_res.pvalue >= 0.01),
    }


def evaluate_simulation(sim: SimulationRawResult) -> dict[str, Any]:
    """Calcula RTP observado, variância, IC 95%/99%, qui-quadrado e desvios de distribuição."""
    n = float(sim.rounds)
    spec = sim.spec

    obs_rtp = sim.sum_r / n
    obs_var = max(0.0, (sim.sum_r2 / n) - (obs_rtp ** 2))
    obs_std = math.sqrt(obs_var)
    obs_hit_freq = sim.hits / n

    se_theo = spec.theoretical_std / math.sqrt(n)
    se_emp = obs_std / math.sqrt(n)
    z95 = float(stats.norm.ppf(0.975))
    z99 = float(stats.norm.ppf(0.995))

    ci95_low = spec.theoretical_rtp - z95 * se_theo
    ci95_high = spec.theoretical_rtp + z95 * se_theo
    ci99_low = spec.theoretical_rtp - z99 * se_theo
    ci99_high = spec.theoretical_rtp + z99 * se_theo

    z_score = (obs_rtp - spec.theoretical_rtp) / se_theo if se_theo > 0 else 0.0

    expected_counts = spec.expected_probs * n
    obs_probs = sim.counts.astype(np.float64) / n
    abs_prob_diff = np.abs(obs_probs - spec.expected_probs)
    tvd = float(0.5 * np.sum(abs_prob_diff))
    max_abs_prob_error = float(np.max(abs_prob_diff))

    chi2_info = _chisquare_with_cochran(sim.counts, expected_counts)

    extra_tests: dict[str, Any] = {}
    if spec.model_id == "coinflip":
        binom = stats.binomtest(int(sim.counts[0]), n=sim.rounds, p=0.5)
        extra_tests["binomial_test_p_value"] = float(binom.pvalue)
    if sim.reel_counts is not None:
        reel_pvals = []
        exp_reel = np.full(32, n / 32.0, dtype=np.float64)
        for rc in sim.reel_counts:
            res = stats.chisquare(f_obs=rc.astype(np.float64), f_exp=exp_reel)
            reel_pvals.append({"chi2": float(res.statistic), "p_value": float(res.pvalue)})
        extra_tests["slots_reel_uniformity_chi2"] = reel_pvals

    categories_report = []
    for idx, cat in enumerate(spec.categories):
        exp_c = float(expected_counts[idx])
        obs_c = int(sim.counts[idx])
        rel_err = ((obs_c - exp_c) / exp_c) if exp_c > 0 else 0.0
        categories_report.append({
            "category": cat,
            "expected_prob": float(spec.expected_probs[idx]),
            "observed_prob": float(obs_probs[idx]),
            "expected_count": exp_c,
            "observed_count": obs_c,
            "abs_prob_deviation": float(abs_prob_diff[idx]),
            "relative_count_error": float(rel_err),
        })

    return {
        "model_id": spec.model_id,
        "version": spec.version,
        "mode": spec.mode,
        "rounds": sim.rounds,
        "seed": sim.seed,
        "theoretical_rtp": spec.theoretical_rtp,
        "observed_rtp": obs_rtp,
        "rtp_diff": obs_rtp - spec.theoretical_rtp,
        "rtp_z_score": z_score,
        "house_edge_theoretical": spec.house_edge,
        "house_edge_observed": 1.0 - obs_rtp,
        "theoretical_variance": spec.theoretical_variance,
        "observed_variance": obs_var,
        "theoretical_std": spec.theoretical_std,
        "observed_std": obs_std,
        "theoretical_hit_frequency": spec.hit_frequency,
        "observed_hit_frequency": obs_hit_freq,
        "ci_95_theoretical_band": [ci95_low, ci95_high],
        "ci_99_theoretical_band": [ci99_low, ci99_high],
        "ci_95_empirical": [obs_rtp - z95 * se_emp, obs_rtp + z95 * se_emp],
        "within_95_ci": bool(ci95_low <= obs_rtp <= ci95_high),
        "within_99_ci": bool(ci99_low <= obs_rtp <= ci99_high),
        "total_variation_distance": tvd,
        "max_abs_prob_error": max_abs_prob_error,
        "chisquare": chi2_info,
        "extra_tests": extra_tests,
        "categories": categories_report,
        "certification_disclaimer": CERTIFICATION_DISCLAIMER,
    }
