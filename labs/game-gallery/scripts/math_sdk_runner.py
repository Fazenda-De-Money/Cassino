import argparse
import importlib
import json
import os
import sys
from pathlib import Path

MATH_SDK_ROOT = Path(__file__).resolve().parent.parent / "vendor" / "stake-math-sdk"
if str(MATH_SDK_ROOT) not in sys.path:
    sys.path.insert(0, str(MATH_SDK_ROOT))


def serialize_board(board):
    if not board:
        return []
    out = []
    for reel in board:
        col = []
        for sym in reel:
            if hasattr(sym, "name"):
                col.append({"name": sym.name})
            else:
                col.append(str(sym))
        out.append(col)
    return out


def run_single(game_name: str, mode: str, seed: int):
    game_dir = MATH_SDK_ROOT / "games" / game_name
    if not game_dir.is_dir():
        raise FileNotFoundError(f"Jogo Math SDK não encontrado: {game_dir}")

    sys.path.insert(0, str(game_dir))
    os.chdir(str(MATH_SDK_ROOT))

    # Evitar colisão de módulos com cache entre chamadas
    for mod in ["game_config", "gamestate", "game_override", "game_calculations", "game_executables", "game_events"]:
        sys.modules.pop(mod, None)

    gc_mod = importlib.import_module("game_config")
    gs_mod = importlib.import_module("gamestate")

    config = gc_mod.GameConfig()
    # Alguns jogos têm instance caching em __new__, garantimos construct_paths válido
    gamestate = gs_mod.GameState(config)

    bet_modes = {bm.get_name(): bm for bm in getattr(config, "bet_modes", [])}
    chosen_mode = mode if mode in bet_modes else next(iter(bet_modes.keys()), "base")
    gamestate.betmode = chosen_mode

    if chosen_mode in bet_modes:
        bm = bet_modes[chosen_mode]
        gamestate.config.wincap = bm.get_wincap()
        dists = bm.get_distributions()
        if dists:
            if chosen_mode == "base":
                weights = [max(float(getattr(d, "_quota", 0.0) or 0.0), 0.0001) for d in dists]
                import random as _rnd
                _r = _rnd.Random(int(seed))
                dist = _r.choices(dists, weights=weights, k=1)[0]
            else:
                target = "superspin" if chosen_mode == "superspin" else "freegame"
                preferred = [d for d in dists if target in str(d.get_criteria()).lower()]
                dist = preferred[0] if preferred else dists[0]
            gamestate.criteria = str(dist.get_criteria())
        else:
            gamestate.criteria = "basegame"
    else:
        gamestate.criteria = "basegame"

    gamestate.sim = max(0, int(seed))
    gamestate.run_spin(gamestate.sim, int(seed))

    book_json = gamestate.book.to_json()
    events = book_json.get("events", [])
    total_win = 0
    for ev in reversed(events):
        if "totalWin" in ev:
            total_win = ev["totalWin"]
            break
    if not total_win:
        total_win = book_json.get("payoutMultiplier", 0)

    board_data = []
    for ev in events:
        if ev.get("type") == "reveal" and isinstance(ev.get("board"), list):
            board_data = ev["board"]
            break
    if not board_data and getattr(gamestate, "board", None):
        board_data = serialize_board(gamestate.board)

    return {
        "game": game_name,
        "mode": chosen_mode,
        "seed": int(seed),
        "criteria": gamestate.criteria,
        "payoutMultiplier": book_json.get("payoutMultiplier", 0),
        "totalWin": total_win,
        "board": board_data,
        "events": events,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--game", required=True)
    parser.add_argument("--mode", default="base")
    parser.add_argument("--seed", type=int, default=1)
    args = parser.parse_args()
    result = run_single(args.game, args.mode, args.seed)
    print(json.dumps(result))


if __name__ == "__main__":
    main()
