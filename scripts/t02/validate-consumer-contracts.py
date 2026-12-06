#!/usr/bin/env python3
"""Validação offline Draft 2020-12 (Camada A) para fixtures do consumer-lab e fronteira Camada A/B."""

import json
import sys
from pathlib import Path

from jsonschema import Draft202012Validator, ValidationError
from referencing import Registry, Resource

ROOT = Path(__file__).resolve().parents[2]
CONTRACTS = ROOT / "contracts"
CONSUMER_FIXTURES = ROOT / "consumer-lab" / "fixtures"


def reject_duplicate_keys(pairs: list[tuple[str, object]]) -> dict[str, object]:
    obj: dict[str, object] = {}
    for k, v in pairs:
        if k in obj:
            raise ValueError(f"duplicate JSON key: {k}")
        obj[k] = v
    return obj


def build_validator() -> Draft202012Validator:
    book_schema = json.loads((CONTRACTS / "event-book-v1.schema.json").read_text(encoding="utf-8"))
    op_schema = json.loads((CONTRACTS / "visual-op-v1.schema.json").read_text(encoding="utf-8"))
    registry = Registry().with_resources([
        (book_schema["$id"], Resource.from_contents(book_schema)),
        (op_schema["$id"], Resource.from_contents(op_schema)),
        ("visual-op-v1.schema.json", Resource.from_contents(op_schema)),
    ])
    Draft202012Validator.check_schema(book_schema)
    Draft202012Validator.check_schema(op_schema)
    return Draft202012Validator(book_schema, registry=registry)


def main() -> int:
    validator = build_validator()
    frozen = sorted((CONTRACTS / "presentation-fixtures").glob("*.fixture.json"))
    projector_pos = sorted((CONTRACTS / "projector-fixtures").glob("*.fixture.json"))
    consumer_pos = sorted((CONSUMER_FIXTURES / "positive").glob("*.fixture.json"))
    if len(frozen) != 8 or len(projector_pos) != 7 or len(consumer_pos) != 8:
        print(f"FAIL: expected 8+7+8 positive fixtures, got {len(frozen)}+{len(projector_pos)}+{len(consumer_pos)}")
        return 1

    for path in frozen + projector_pos + consumer_pos:
        data = json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=reject_duplicate_keys)
        validator.validate(data)
    print(f"CONSUMER_PY_POS_OK: {len(frozen) + len(projector_pos) + len(consumer_pos)}/23")

    layer_a_schema_rejects = {
        "03-incomplete-eventbook.rejected.json",
        "04-unknown-field.rejected.json",
        "05-incompatible-version.rejected.json",
        "08-numeric-limit-overflow.rejected.json",
        "09-secret-leak.rejected.json",
    }
    parser_dup_key = {"10-duplicate-json-key.rejected.json"}
    layer_b_semantic_only = {
        "01-duplicate-op.rejected.json",
        "02-bad-sequence.rejected.json",
        "06-digest-mismatch.rejected.json",
        "07-divergent-outcome.rejected.json",
    }

    neg_files = sorted((CONSUMER_FIXTURES / "negative").glob("*.rejected.json"))
    if len(neg_files) != 10:
        print(f"FAIL: expected 10 negative consumer fixtures, got {len(neg_files)}")
        return 1

    for path in neg_files:
        raw = path.read_text(encoding="utf-8")
        if path.name in parser_dup_key:
            try:
                json.loads(raw, object_pairs_hook=reject_duplicate_keys)
                print(f"FAIL: {path.name} expected duplicate key error")
                return 1
            except ValueError:
                continue

        data = json.loads(raw, object_pairs_hook=reject_duplicate_keys)
        try:
            validator.validate(data)
            passed_a = True
        except ValidationError:
            passed_a = False

        if path.name in layer_a_schema_rejects and passed_a:
            print(f"FAIL: {path.name} expected to fail Layer A JSON Schema")
            return 1
        if path.name in layer_b_semantic_only and not passed_a:
            print(f"FAIL: {path.name} expected to pass Layer A (reserved for Layer B)")
            return 1

    print("CONSUMER_PY_NEG_OK: 1/1 dup-key parser + 5/5 Layer A + 4/4 Layer B boundary")
    return 0


if __name__ == "__main__":
    sys.exit(main())
