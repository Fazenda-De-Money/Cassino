"""Simulador estatístico Monte Carlo para os modelos experimentais CORE_ZERO."""

from .models import MODELS, ModelSpec, get_model_spec, resolve_chunk_size, simulate_model
from .stats import ANALYSIS_LIMITATIONS, CERTIFICATION_DISCLAIMER, evaluate_simulation
from .studio import run_experiment

__all__ = [
    "ANALYSIS_LIMITATIONS",
    "CERTIFICATION_DISCLAIMER",
    "MODELS",
    "ModelSpec",
    "evaluate_simulation",
    "get_model_spec",
    "resolve_chunk_size",
    "run_experiment",
    "simulate_model",
]
