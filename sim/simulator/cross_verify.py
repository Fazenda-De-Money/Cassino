"""Verificador independente em Python da especificação Go, HMAC-SHA256 e modelos."""

from __future__ import annotations

import hashlib
import hmac
import json
from pathlib import Path
from typing import Any

from .models import ROULETTE_RED_NUMBERS, SLOT_STRIP

CURRENCY = "FCRED"
MINOR_UNITS_PER_CREDIT = 100
MAX_STAKE = 100_000_000
MAX_UINT64 = 1 << 64


def compute_canonical_spec_digest_py(meta: dict[str, Any]) -> str:
    """Reproduz exatamente computeSpecDigest/CanonicalSpecPayload do Go (compact JSON com escape HTML padrão do json.Marshal)."""
    doc: dict[str, Any] = {
        "id": meta["id"],
        "version": meta["version"],
        "outcome_space_size": int(meta["outcome_space_size"]),
        "paytable": meta["paytable"],
    }
    if meta.get("reel_strips"):
        doc["reel_strips"] = meta["reel_strips"]
    serialized = json.dumps(doc, separators=(",", ":"), ensure_ascii=False)
    serialized = serialized.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
    return hashlib.sha256(serialized.encode("utf-8")).hexdigest()


class HMACStreamPy:
    """Reproduz internal/rng.HMACStream (HMAC-SHA256 + rejection sampling exato em uint64)."""

    def __init__(self, server_seed_hex: str, client_seed: str, nonce: int) -> None:
        raw_seed = bytes.fromhex(server_seed_hex)
        if len(raw_seed) != 32:
            raise ValueError("server_seed_hex deve ter 32 bytes")
        if nonce <= 0:
            raise ValueError("nonce deve ser >= 1")
        self._seed = raw_seed
        self._client_seed = client_seed
        self._nonce = nonce
        self._cursor = 0
        self._chunk_idx = 0
        self._block: list[int] = []
        self._block_ready = False
        self.draws: list[dict[str, int]] = []

    def _refill_block(self) -> None:
        msg = f"{self._client_seed}:{self._nonce}:{self._cursor}".encode("utf-8")
        digest = hmac.new(self._seed, msg, hashlib.sha256).digest()
        self._block = [int.from_bytes(digest[i * 8:(i + 1) * 8], "big") for i in range(4)]
        self._chunk_idx = 0
        self._block_ready = True

    def _next_uint64(self) -> tuple[int, int, int]:
        if not self._block_ready or self._chunk_idx >= 4:
            if self._block_ready:
                self._cursor += 1
            self._refill_block()
        cur = self._cursor
        idx = self._chunk_idx
        val = self._block[idx]
        self._chunk_idx += 1
        return val, cur, idx

    def uint64n(self, bound: int) -> int:
        if bound <= 0:
            raise ValueError("bound deve ser >= 1")
        if bound == 1:
            self.draws.append({"index": len(self.draws), "bound": 1, "value": 0, "cursor": 0, "chunk_index": 0, "rejections": 0})
            return 0

        threshold = MAX_UINT64 % bound
        rejections = 0
        while True:
            candidate, cur, idx = self._next_uint64()
            if candidate < threshold:
                rejections += 1
                continue
            val = candidate % bound
            self.draws.append({
                "index": len(self.draws),
                "bound": bound,
                "value": val,
                "cursor": cur,
                "chunk_index": idx,
                "rejections": rejections,
            })
            return val


def validate_params_py(model_id: str, params: dict[str, Any] | None) -> dict[str, Any]:
    """Reproduz estritamente a allowlist e regras de validação dos modelos Go."""
    p = dict(params or {})
    if model_id == "coinflip":
        if set(p.keys()) - {"choice", "mode"}:
            raise ValueError("parâmetro proibido em coinflip")
        if "mode" in p:
            m = p["mode"]
            if not isinstance(m, str) or m.strip().upper() != "STANDARD":
                raise ValueError("coinflip mode inválido")
        if "choice" not in p or not isinstance(p["choice"], str):
            raise ValueError("coinflip choice obrigatório")
        choice = p["choice"].strip().upper()
        if choice not in {"CARA", "COROA"}:
            raise ValueError(f"coinflip choice inválido: {choice!r}")
        return {"mode": "STANDARD", "choice": choice}

    if model_id == "dice":
        if set(p.keys()) - {"mode", "target"}:
            raise ValueError("parâmetro proibido em dice")
        if "mode" not in p or not isinstance(p["mode"], str):
            raise ValueError("dice mode obrigatório")
        mode = p["mode"].strip().upper()
        if mode == "EXACT":
            if "target" not in p or isinstance(p["target"], bool) or not isinstance(p["target"], int):
                raise ValueError("dice target inteiro obrigatório em EXACT")
            target = p["target"]
            if target < 1 or target > 6:
                raise ValueError("dice target fora de [1,6]")
            return {"mode": mode, "target": target}
        if mode in {"HIGH", "LOW", "OVER_4"}:
            if "target" in p:
                raise ValueError("target não permitido fora de EXACT")
            return {"mode": mode}
        raise ValueError(f"dice mode inválido: {mode!r}")

    if model_id == "roulette_eu":
        if set(p.keys()) - {"mode", "number"}:
            raise ValueError("parâmetro proibido em roulette_eu")
        if "mode" not in p or not isinstance(p["mode"], str):
            raise ValueError("roulette_eu mode obrigatório")
        mode = p["mode"].strip().upper()
        if mode == "STRAIGHT":
            if "number" not in p or isinstance(p["number"], bool) or not isinstance(p["number"], int):
                raise ValueError("roulette_eu number inteiro obrigatório em STRAIGHT")
            num = p["number"]
            if num < 0 or num > 36:
                raise ValueError("roulette_eu number fora de [0,36]")
            return {"mode": mode, "number": num}
        if mode in {"RED", "BLACK", "EVEN", "ODD", "DOZEN_1", "DOZEN_2", "DOZEN_3"}:
            if "number" in p:
                raise ValueError("number não permitido fora de STRAIGHT")
            return {"mode": mode}
        raise ValueError(f"roulette_eu mode inválido: {mode!r}")

    if model_id == "slots_3x1":
        if set(p.keys()) - {"mode"}:
            raise ValueError("parâmetro proibido em slots_3x1")
        if "mode" in p:
            m = p["mode"]
            if not isinstance(m, str) or m.strip().upper() != "STANDARD":
                raise ValueError("slots_3x1 mode inválido")
        return {"mode": "STANDARD"}

    raise ValueError(f"modelo desconhecido: {model_id!r}")


def compute_payout_py(stake: int, mult_num: int, mult_den: int) -> int:
    if stake <= 0 or stake > MAX_STAKE or stake % MINOR_UNITS_PER_CREDIT != 0:
        raise ValueError("stake inválido")
    if mult_num < 0 or mult_den <= 0:
        raise ValueError("multiplicador inválido")
    if mult_num == 0:
        return 0
    if stake % mult_den != 0:
        raise ValueError("stake não divisível pelo denominador")
    return (stake // mult_den) * mult_num


def evaluate_model_py(model_id: str, stream: HMACStreamPy, params: dict[str, Any] | None) -> dict[str, Any]:
    clean = validate_params_py(model_id, params)
    mode = clean["mode"]

    if model_id == "coinflip":
        v = stream.uint64n(2)
        landed = "CARA" if v == 0 else "COROA"
        won = landed == clean["choice"]
        return {
            "mode": mode,
            "label": "WIN_MATCH" if won else "LOSS",
            "value": landed,
            "won": won,
            "multiplier_num": 196 if won else 0,
            "multiplier_den": 100,
            "draws": list(stream.draws),
        }

    if model_id == "dice":
        face = stream.uint64n(6) + 1
        won = False
        mult_num = 0
        if mode == "EXACT":
            won = face == clean["target"]
            mult_num = 576 if won else 0
        elif mode == "HIGH":
            won = face >= 4
            mult_num = 192 if won else 0
        elif mode == "LOW":
            won = face <= 3
            mult_num = 192 if won else 0
        elif mode == "OVER_4":
            won = face >= 5
            mult_num = 288 if won else 0
        return {
            "mode": mode,
            "label": f"WIN_{mode}" if won else "LOSS",
            "value": str(face),
            "won": won,
            "multiplier_num": mult_num,
            "multiplier_den": 100,
            "draws": list(stream.draws),
        }

    if model_id == "roulette_eu":
        pocket = stream.uint64n(37)
        color = "GREEN" if pocket == 0 else ("RED" if pocket in ROULETTE_RED_NUMBERS else "BLACK")
        won = False
        mult_num = 0
        if mode == "STRAIGHT":
            won = pocket == clean["number"]
            mult_num = 3600 if won else 0
        elif mode == "RED":
            won = color == "RED"
            mult_num = 200 if won else 0
        elif mode == "BLACK":
            won = color == "BLACK"
            mult_num = 200 if won else 0
        elif mode == "EVEN":
            won = pocket != 0 and pocket % 2 == 0
            mult_num = 200 if won else 0
        elif mode == "ODD":
            won = pocket % 2 == 1
            mult_num = 200 if won else 0
        elif mode == "DOZEN_1":
            won = 1 <= pocket <= 12
            mult_num = 300 if won else 0
        elif mode == "DOZEN_2":
            won = 13 <= pocket <= 24
            mult_num = 300 if won else 0
        elif mode == "DOZEN_3":
            won = 25 <= pocket <= 36
            mult_num = 300 if won else 0
        return {
            "mode": mode,
            "label": f"WIN_{mode}" if won else "LOSS",
            "value": f"{pocket}:{color}",
            "won": won,
            "multiplier_num": mult_num,
            "multiplier_den": 100,
            "draws": list(stream.draws),
        }

    if model_id == "slots_3x1":
        symbols = [SLOT_STRIP[stream.uint64n(len(SLOT_STRIP))] for _ in range(3)]
        a, b, c = symbols
        tier_map = {
            "SEVEN": ("TRIPLE_SEVEN", 80000),
            "DIAMOND": ("TRIPLE_DIAMOND", 10000),
            "BELL": ("TRIPLE_BELL", 5000),
            "BAR": ("TRIPLE_BAR", 2000),
            "LEMON": ("TRIPLE_LEMON", 1000),
            "CHERRY": ("TRIPLE_CHERRY", 400),
        }
        if a == b == c:
            label, mult_num = tier_map[a]
        elif (a == "CHERRY") + (b == "CHERRY") + (c == "CHERRY") == 2:
            label, mult_num = "DOUBLE_CHERRY", 125
        else:
            label, mult_num = "NO_WIN", 0
        return {
            "mode": "STANDARD",
            "label": label,
            "value": "|".join(symbols),
            "symbols": symbols,
            "won": mult_num > 0,
            "multiplier_num": mult_num,
            "multiplier_den": 100,
            "draws": list(stream.draws),
        }

    raise ValueError(f"modelo desconhecido: {model_id!r}")


def verify_vectors_file(path: Path) -> dict[str, int]:
    """Valida metadados/SpecDigest, vetores determinísticos Go vs Python e casos inválidos."""
    doc = json.loads(path.read_text(encoding="utf-8"))
    digests_by_model: dict[tuple[str, str], str] = {}

    for meta in doc.get("models_metadata", []):
        got_digest = compute_canonical_spec_digest_py(meta)
        if got_digest != meta["spec_digest"]:
            raise ValueError(f"SpecDigest divergente em {meta['id']}@{meta['version']}: {got_digest} != {meta['spec_digest']}")
        digests_by_model[(meta["id"], meta["version"])] = got_digest

    vectors = doc.get("vectors", [])
    for idx, vec in enumerate(vectors):
        key = (vec["model_id"], vec["model_version"])
        if key in digests_by_model and digests_by_model[key] != vec["spec_digest"]:
            raise ValueError(f"Vetor {idx}: spec_digest inconsistente com metadata")
        stream = HMACStreamPy(vec["server_seed_hex"], vec["client_seed"], int(vec["nonce"]))
        got_out = evaluate_model_py(vec["model_id"], stream, vec.get("bet_params"))
        want_out = vec["outcome"]
        for field in ("mode", "label", "value", "won", "multiplier_num", "multiplier_den", "draws"):
            if got_out.get(field) != want_out.get(field):
                raise ValueError(f"Vetor {idx} ({vec['model_id']}): {field} divergente: {got_out.get(field)!r} != {want_out.get(field)!r}")
        if got_out.get("symbols") != want_out.get("symbols"):
            raise ValueError(f"Vetor {idx} symbols divergente")
        got_payout = compute_payout_py(int(vec["stake"]), int(got_out["multiplier_num"]), int(got_out["multiplier_den"]))
        if got_payout != int(vec["payout"]):
            raise ValueError(f"Vetor {idx} payout divergente: {got_payout} != {vec['payout']}")

    invalid_cases = doc.get("invalid_param_cases", [])
    for idx, ic in enumerate(invalid_cases):
        rejected = False
        try:
            validate_params_py(ic["model_id"], ic.get("bet_params"))
        except ValueError:
            rejected = True
        if not rejected:
            raise ValueError(f"Caso inválido {idx} ({ic['model_id']}) não foi rejeitado em Python")

    return {
        "models_checked": len(digests_by_model),
        "vectors_checked": len(vectors),
        "invalid_cases_checked": len(invalid_cases),
    }
