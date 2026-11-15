"""Testes de integridade de schemas JSON e fixtures sintéticas para o Terminal 3."""

from __future__ import annotations

import json
from pathlib import Path

CONTRACTS_DIR = Path(__file__).resolve().parents[2] / "contracts"
FORBIDDEN_WORDS = ("BEGIN PRIVATE KEY", "server_seed_hex_secret", ".wal.jsonl", "token_hash", "last_error")


def test_schemas_and_fixtures_consistency() -> None:
    pairs = [
        ("model-catalog.schema.json", "models-catalog.fixture.json"),
        ("player-round-view.schema.json", "player-round-view.fixture.json"),
        ("simulation-report.schema.json", "simulation-report.fixture.json"),
        ("verification.schema.json", "verification.fixture.json"),
    ]
    for schema_name, fixture_name in pairs:
        schema = json.loads((CONTRACTS_DIR / "schemas" / schema_name).read_text(encoding="utf-8"))
        raw_fixture = (CONTRACTS_DIR / "fixtures" / fixture_name).read_text(encoding="utf-8")
        fixture = json.loads(raw_fixture)

        for key in schema.get("required", []):
            assert key in fixture, f"{fixture_name}: falta chave obrigatória {key}"

        for forbidden in FORBIDDEN_WORDS:
            assert forbidden not in raw_fixture, f"{fixture_name}: vazou marcador proibido {forbidden}"

    sim_fx = json.loads((CONTRACTS_DIR / "fixtures" / "simulation-report.fixture.json").read_text(encoding="utf-8"))
    assert "NÃO equivale à certificação formal" in sim_fx["run_metadata"]["disclaimer"]
    assert sim_fx["results"][0]["sample_size"] == 10_000_000

    pv_fx = json.loads((CONTRACTS_DIR / "fixtures" / "player-round-view.fixture.json").read_text(encoding="utf-8"))
    assert "reservation_id" not in pv_fx
    assert "params_digest" not in pv_fx
    assert "seed_id" not in pv_fx
