#!/usr/bin/env python3
"""Validação offline Camada A (JSON Schema Draft 2020-12) e separação Camada A/B."""

import json
import sys
from pathlib import Path

from jsonschema import Draft202012Validator, ValidationError
from referencing import Registry, Resource

ROOT = Path(__file__).resolve().parents[2]
CONTRACTS = ROOT / "contracts"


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
    positives = frozen + projector_pos
    if len(frozen) != 8 or len(projector_pos) != 7:
        print(f"FAIL: expected 8 frozen + 7 projector fixtures, got {len(frozen)} + {len(projector_pos)}")
        return 1

    for path in positives:
        data = json.loads(path.read_text(encoding="utf-8"))
        validator.validate(data)
    print(f"LAYER_A_POS_OK: {len(positives)}/{len(positives)} (frozen={len(frozen)}, projector={len(projector_pos)})")

    layer_a_rejects = {
        "01-unknown-field.rejected.json",
        "02-unknown-op.rejected.json",
        "03-secret-leak.rejected.json",
        "04-unsafe-js-int.rejected.json",
        "05-fiat-currency.rejected.json",
    }
    layer_b_only_rejects = {
        "06-unreduced-rational.rejected.json",
        "07-payout-mismatch.rejected.json",
        "08-non-contiguous-seq.rejected.json",
    }

    for path in sorted((CONTRACTS / "projector-fixtures" / "rejected").glob("*.rejected.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        try:
            validator.validate(data)
            passed_a = True
        except ValidationError:
            passed_a = False

        if path.name in layer_a_rejects and passed_a:
            print(f"FAIL: {path.name} expected to fail Layer A JSON Schema")
            return 1
        if path.name in layer_b_only_rejects and not passed_a:
            print(f"FAIL: {path.name} expected to pass Layer A (semantic-only Layer B case)")
            return 1

    print("LAYER_A_NEG_AND_BOUNDARY_OK: 5/5 rejected by Layer A, 3/3 reserved for Layer B")
    return 0


if __name__ == "__main__":
    sys.exit(main())
