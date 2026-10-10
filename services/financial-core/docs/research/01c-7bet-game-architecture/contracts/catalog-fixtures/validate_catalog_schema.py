#!/usr/bin/env python3
"""Validador de schema Draft 2020-12 e invariantes racionais para game-catalog-v1."""

from __future__ import annotations

import json
import math
import re
import sys
from fractions import Fraction
from pathlib import Path

from jsonschema import Draft202012Validator


def parse_irreducible_rational(raw: str, field: str) -> Fraction:
    if "/" not in raw:
        raise ValueError(f"{field}: formato racional invalido {raw!r}")
    num_s, den_s = raw.split("/", 1)
    num, den = int(num_s), int(den_s)
    if den <= 0 or math.gcd(num, den) != 1:
        raise ValueError(f"{field}: fracao nao irredutivel ou denominador <= 0 ({raw!r})")
    return Fraction(num, den)


def round_half_even(frac: Fraction, scale: int) -> int:
    q, r = divmod(frac.numerator * scale, frac.denominator)
    twice_r = 2 * r
    if twice_r > frac.denominator or (twice_r == frac.denominator and q % 2 == 1):
        q += 1
    return q


def validate_semantics(doc: dict) -> None:
    seen_identities: set[tuple[str, str]] = set()
    for mod in doc["models"]:
        ident = (mod["model_id"], mod["math_version"])
        if ident in seen_identities:
            raise ValueError(f"V1: identidade duplicada {ident}")
        seen_identities.add(ident)

        limits = mod["availability"]["stake_limits_minor_units"]
        if limits["min"] > limits["max"] or limits["min"] % limits["step"] != 0:
            raise ValueError(f"V4: stake_limits inconsistentes em {mod['model_id']}")

        dist = mod["documented_distributions"]
        parse_irreducible_rational(dist["atom_probability_rational"], "atom_probability_rational")
        psum = Fraction(0, 1)
        for o in dist["possible_outcomes"]:
            psum += parse_irreducible_rational(o["probability_rational"], f"outcome:{o['rule_id']}")
        if dist["paytable_scope"] == "FULL_SPACE_PARTITION" and psum != Fraction(1, 1):
            raise ValueError(f"V3: soma de particao {psum} != 1 em {mod['model_id']}")

        mode_names: set[str] = set()
        for st in dist["modes_stats"]:
            mode_names.add(st["mode"])
            rtp_f = parse_irreducible_rational(st["rtp_rational"], f"{st['mode']}.rtp_rational")
            he_f = parse_irreducible_rational(st["house_edge_rational"], f"{st['mode']}.house_edge_rational")
            hf_f = parse_irreducible_rational(st["hit_frequency_rational"], f"{st['mode']}.hit_frequency_rational")
            var_f = parse_irreducible_rational(st["variance_rational"], f"{st['mode']}.variance_rational")
            if rtp_f + he_f != Fraction(1, 1):
                raise ValueError(f"V3: rtp_rational + house_edge_rational != 1 em {st['mode']}")
            if st["rtp_ppm"] + st["house_edge_ppm"] != 1_000_000:
                raise ValueError(f"V3: rtp_ppm + house_edge_ppm != 1_000_000 em {st['mode']}")
            checks = [
                ("rtp_ppm", round_half_even(rtp_f, 1_000_000)),
                ("rtp_bps", round_half_even(rtp_f, 10_000)),
                ("house_edge_ppm", round_half_even(he_f, 1_000_000)),
                ("hit_frequency_ppm", round_half_even(hf_f, 1_000_000)),
                ("variance_e6", round_half_even(var_f, 1_000_000)),
            ]
            for k, expected in checks:
                if st[k] != expected:
                    raise ValueError(f"V3: {st['mode']}.{k}={st[k]} != esperado {expected}")
            std_calc = round(math.sqrt(float(var_f)) * 1_000_000)
            if abs(st["std_dev_e6"] - std_calc) > 1:
                raise ValueError(f"V3: {st['mode']}.std_dev_e6={st['std_dev_e6']} != {std_calc}")

        if dist["default_mode"] not in mode_names:
            raise ValueError(f"V3: default_mode {dist['default_mode']} ausente em modes_stats")
        for fld in mod["param_schema"]["fields"]:
            if fld["name"] == "mode":
                for em in fld.get("enum", []):
                    if em not in mode_names:
                        raise ValueError(f"V6: modo {em} ausente em modes_stats")


def validate_document(validator: Draft202012Validator, doc: dict) -> tuple[bool, str, str]:
    errors = sorted(validator.iter_errors(doc), key=lambda e: list(e.path))
    if errors:
        e = errors[0]
        loc = ".".join(str(x) for x in e.path) or "<root>"
        return False, "JSON_SCHEMA", f"{loc}: {e.message}"
    try:
        validate_semantics(doc)
    except ValueError as exc:
        return False, "SEMANTIC_V3", str(exc)
    return True, "PASS", "ok"


def check_t2_cross_compatibility(catalog_doc: dict, t2_contract_path: Path) -> list[str]:
    text = t2_contract_path.read_text(encoding="utf-8")
    blocks = re.findall(r"```json\n(.*?)\n```", text, flags=re.S)
    by_id = {m["model_id"]: m for m in catalog_doc["models"]}
    results: list[str] = []
    for raw in blocks:
        eb = json.loads(raw)
        mid = eb["model"]["model_id"]
        entry = by_id[mid]
        assert eb["currency"] == catalog_doc["currency"]
        assert eb["model"]["model_version"] == entry["math_version"]
        assert eb["model"]["renderer_kind"] == entry["render_hints"]["renderer_kind"]
        motion = next(op for op in eb["ops"] if op["kind"] == "motion_start")
        assert motion["animation_key"] == entry["render_hints"]["default_animation_key"]
        assert eb["playback"]["reduced_motion_policy"] == entry["render_hints"]["reduced_motion_policy"]
        assert eb["playback"]["max_duration_ms"] == entry["render_hints"]["max_duration_ms"]
        mode = eb["model"]["mode"]
        assert any(s["mode"] == mode for s in entry["documented_distributions"]["modes_stats"])
        results.append(f"CROSS_T1_T2_PASS {mid} ({eb['model']['model_version']} / {entry['render_hints']['renderer_kind']})")
    assert len(results) == 4
    return results


def main() -> int:
    fixtures_dir = Path(__file__).resolve().parent
    schema_path = fixtures_dir.parent / "game-catalog-v1.schema.json"
    schema = json.loads(schema_path.read_text(encoding="utf-8"))
    Draft202012Validator.check_schema(schema)
    validator = Draft202012Validator(schema)
    print("META_SCHEMA_CHECK: OK")

    valid_files = sorted((fixtures_dir / "valid").glob("*.json"))
    invalid_files = sorted((fixtures_dir / "invalid").glob("*.json"))
    assert len(valid_files) == 5, f"Esperadas 5 validas, achadas {len(valid_files)}"
    assert len(invalid_files) == 15, f"Esperadas 15 invalidas, achadas {len(invalid_files)}"

    for vf in valid_files:
        ok, layer, msg = validate_document(validator, json.loads(vf.read_text(encoding="utf-8")))
        print(f"VALID   {vf.name:<36} -> {layer}: {msg}")
        if not ok:
            return 1

    for inv in invalid_files:
        ok, layer, msg = validate_document(validator, json.loads(inv.read_text(encoding="utf-8")))
        print(f"INVALID {inv.name:<44} -> REJECTED[{layer}]: {msg[:90]}")
        if ok:
            print(f"ERRO: fixture invalida {inv.name} foi aceita!", file=sys.stderr)
            return 1

    t2_path = fixtures_dir.parents[2] / "game-mechanics" / "10-visual-event-contract.md"
    if t2_path.exists():
        cat_all = json.loads((fixtures_dir / "valid" / "catalog-all-4-models.valid.json").read_text(encoding="utf-8"))
        for line in check_t2_cross_compatibility(cat_all, t2_path):
            print(line)
    else:
        print("CROSS_T1_T2_SKIPPED: arquivo irmao game-mechanics/10-visual-event-contract.md ausente neste espelho")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
