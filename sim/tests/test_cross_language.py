"""Testes de paridade matemática e de validação entre Go e Python."""

from __future__ import annotations

from pathlib import Path

from simulator.cross_verify import verify_vectors_file


def test_cross_language_go_python_parity() -> None:
    vec_path = Path(__file__).resolve().parents[2] / "contracts" / "fixtures" / "go_python_test_vectors.json"
    summary = verify_vectors_file(vec_path)
    assert summary["models_checked"] == 4
    assert summary["vectors_checked"] == 16
    assert summary["invalid_cases_checked"] == 7
