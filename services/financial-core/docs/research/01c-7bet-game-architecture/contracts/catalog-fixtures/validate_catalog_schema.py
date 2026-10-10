#!/usr/bin/env python3
"""Validador Draft 2020-12, invariantes racionais e paridade T1 <-> T2 (Freeze 03A.1)."""

from __future__ import annotations

import json
import math
import sys
from fractions import Fraction
from pathlib import Path

from jsonschema import Draft202012Validator
from referencing import Registry, Resource

JS_MAX_SAFE_INTEGER = 9_007_199_254_740_991


def check_js_safe_integers(node: object, path: str = "<root>") -> None:
    if isinstance(node, bool):
        return
    if isinstance(node, int):
        if abs(node) > JS_MAX_SAFE_INTEGER:
            raise ValueError(f"V3: inteiro {node} em {path} excede Number.MAX_SAFE_INTEGER ({JS_MAX_SAFE_INTEGER})")
    elif isinstance(node, list):
        for i, item in enumerate(node):
            check_js_safe_integers(item, f"{path}[{i}]")
    elif isinstance(node, dict):
        for k, v in node.items():
            check_js_safe_integers(v, f"{path}.{k}")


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
    check_js_safe_integers(doc)
    seen_identities: set[tuple[str, str]] = set()
    for mod in doc["models"]:
        ident = (mod["model_id"], mod["math_version"])
        if ident in seen_identities:
            raise ValueError(f"V1: identidade duplicada {ident}")
        seen_identities.add(ident)

        if mod["model_version_tag"] != f"v{mod['math_version']}":
            raise ValueError(f"V2: model_version_tag {mod['model_version_tag']!r} != v{mod['math_version']}")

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
        return False, "SEMANTIC", str(exc)
    return True, "PASS", "ok"


def validate_t2_presentation_fixtures(catalog_doc: dict, t2_contracts: Path) -> None:
    eb_schema = json.loads((t2_contracts / "event-book-v1.schema.json").read_text(encoding="utf-8"))
    vo_schema = json.loads((t2_contracts / "visual-op-v1.schema.json").read_text(encoding="utf-8"))
    Draft202012Validator.check_schema(eb_schema)
    Draft202012Validator.check_schema(vo_schema)
    print("T2_META_SCHEMAS: OK")

    reg = Registry().with_resources([
        (eb_schema["$id"], Resource.from_contents(eb_schema)),
        (vo_schema["$id"], Resource.from_contents(vo_schema)),
        ("visual-op-v1.schema.json", Resource.from_contents(vo_schema)),
    ])
    t2_validator = Draft202012Validator(eb_schema, registry=reg)
    by_id = {m["model_id"]: m for m in catalog_doc["models"]}

    vec_path = t2_contracts / "fixtures" / "go_python_test_vectors.json"
    if vec_path.exists():
        vecs = json.loads(vec_path.read_text(encoding="utf-8"))
        for vm in vecs["models_metadata"]:
            assert by_id[vm["id"]]["spec_digest"] == vm["spec_digest"], f"digest mismatch vs T2 vector: {vm['id']}"

    t2_fixtures = sorted((t2_contracts / "presentation-fixtures").glob("*.fixture.json"))
    assert len(t2_fixtures) == 8, f"Esperadas 8 fixtures do T2, achadas {len(t2_fixtures)}"
    for fp in t2_fixtures:
        eb = json.loads(fp.read_text(encoding="utf-8"))
        errs = list(t2_validator.iter_errors(eb))
        assert not errs, f"T2 fixture {fp.name} invalida: {errs[0].message}"
        check_js_safe_integers(eb, fp.name)

        entry = by_id[eb["model"]["model_id"]]
        for k in ("currency", "currency_decimals", "rounding_policy", "real_money_enabled", "experimental_only"):
            assert eb[k] == catalog_doc[k], f"{fp.name}: mismatch {k}"
        assert eb["model"]["category"] == entry["category"]
        assert eb["model"]["math_version"] == entry["math_version"]
        assert eb["model"]["model_version_tag"] == entry["model_version_tag"]
        assert eb["model"]["presentation_version"] == entry["presentation_version"]
        assert eb["model"]["spec_digest"] == entry["spec_digest"]
        assert eb["presentation"]["scene_profile"] == entry["render_hints"]["scene_profile"]
        assert eb["presentation"]["renderer_kind"] == entry["graphics_metadata"]["renderer_kind"]
        assert eb["presentation"]["fallback_renderer"] == entry["graphics_metadata"]["fallback_renderer"]
        assert eb["presentation"]["asset_bundle_id"] == entry["graphics_metadata"]["asset_bundle_id"]
        assert eb["presentation"]["max_fps_options"] == entry["graphics_metadata"]["max_fps_options"]
        assert eb["playback"]["reduced_motion_policy"] == entry["render_hints"]["reduced_motion_policy"]
        assert eb["playback"]["max_duration_ms"] == entry["render_hints"]["max_duration_ms"]
        motion = next(op for op in eb["ops"] if op["kind"] == "motion_start")
        assert motion["animation_key"] == entry["render_hints"]["default_animation_key"]
        limits = entry["availability"]["stake_limits_minor_units"]
        stake = eb["authoritative_summary"]["stake_minor"]
        assert limits["min"] <= stake <= limits["max"] and stake % limits["step"] == 0
        allowed_labels = {"LOSS", "NO_WIN"}
        for po in entry["documented_distributions"]["possible_outcomes"]:
            allowed_labels.update(po.get("outcome_labels", [po["rule_id"]]))
        hl = next(op for op in eb["ops"] if op["kind"] == "highlight_outcome")
        assert hl["rule_id"] in allowed_labels, f"{fp.name}: rule_id {hl['rule_id']} desconhecido"
        assert any(s["mode"] == eb["model"]["mode"] for s in entry["documented_distributions"]["modes_stats"])
        print(f"T2_FIXTURE_CROSS_PASS {fp.name:<40} ({entry['model_id']} / {entry['spec_digest'][:12]})")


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
    assert len(invalid_files) == 17, f"Esperadas 17 invalidas, achadas {len(invalid_files)}"

    for vf in valid_files:
        ok, layer, msg = validate_document(validator, json.loads(vf.read_text(encoding="utf-8")))
        print(f"VALID   {vf.name:<36} -> {layer}: {msg}")
        if not ok:
            return 1

    for inv in invalid_files:
        ok, layer, msg = validate_document(validator, json.loads(inv.read_text(encoding="utf-8")))
        print(f"INVALID {inv.name:<44} -> REJECTED[{layer}]: {msg[:86]}")
        if ok:
            print(f"ERRO: fixture invalida {inv.name} foi aceita!", file=sys.stderr)
            return 1

    t2_dir = next((p / "core-zero-t02-game-engine" / "contracts" for p in fixtures_dir.parents if (p / "core-zero-t02-game-engine" / "contracts").is_dir()), None)
    if t2_dir is not None:
        cat_all = json.loads((fixtures_dir / "valid" / "catalog-all-4-models.valid.json").read_text(encoding="utf-8"))
        validate_t2_presentation_fixtures(cat_all, t2_dir)
    else:
        print("T2_FIXTURE_CROSS_SKIPPED: diretorio irmao core-zero-t02-game-engine/contracts ausente")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
