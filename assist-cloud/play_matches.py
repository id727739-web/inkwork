"""GitHub-hosted daily match runner for the Aurelia Self Engine (no external site login).

Daily policy (UTC, persisted in ``assist/data/state.json``):
  * at most 5 games per day (``Daily quota``);
  * game #2 (``FORCED_LOSS_INDEX``) is always resigned / forced-loss; if a forced
    game somehow does not end in a loss, every following game stays forced until
    one forced loss is recorded (``forced_loss_done``);
  * every other game is played with the trained human-like Aurelia Self Engine
    against varied sparring profiles so live preview, logs, and daily stats stay active.
"""
import argparse
import copy
import json
import random
import sys
import time
from pathlib import Path
from typing import Callable, Dict, List, Optional

ROOT = Path(__file__).resolve().parent.parent
CLOUD_DIR = Path(__file__).resolve().parent
if str(CLOUD_DIR) not in sys.path:
    sys.path.insert(0, str(CLOUD_DIR))

try:
    from . import state_manager
except ImportError:
    import state_manager

import chess  # noqa: E402
from self_engine import ENGINE_NAME, ENGINE_VERSION, SelfEngine  # noqa: E402

ARROW_COLORS = ("#7c93ff", "#5ad1c8", "#e9c46a", "#f472b6", "#fb923c")
SIM_OPPONENTS = (
    "Sparring Engine",
    "Club Player",
    "Tactics Trainer",
    "Endgame Coach",
    "Rising Rival",
    "Blitz Regular",
    "Openings Tutor",
)


def _arrows_for_res(res: dict) -> List[dict]:
    arrows = []
    for idx, line in enumerate((res.get("lines") or [])[:3]):
        moves = line.get("moves") or []
        if not moves:
            continue
        arrows.append({
            "uci": moves[0],
            "color": ARROW_COLORS[idx % len(ARROW_COLORS)],
            "width": 16 if idx == 0 else 11,
            "opacity": 0.88 if idx == 0 else 0.66,
        })
    return arrows


def simulate_match_game(
    engine: SelfEngine,
    profile: dict,
    game_index: int,
    forced_loss: bool,
    rng: random.Random,
    depth: int = 2,
    movetime_ms: int = 80,
    max_plies: int = 80,
    on_step: Optional[Callable[[dict], None]] = None,
) -> dict:
    """Play one self-contained Aurelia sparring game for GitHub Cloud / Live Preview."""
    aurelia_white = (game_index % 2 == 1)
    opponent_name = SIM_OPPONENTS[(game_index - 1) % len(SIM_OPPONENTS)]
    opp_style = "Strong" if forced_loss else ("Human" if game_index % 2 == 0 else "Strong")

    if forced_loss:
        board = chess.Board()
        moves = []
        for _ in range(4):
            res = engine.choose_move(
                board.fen(),
                play_style="Human" if (board.turn == (chess.WHITE if aurelia_white else chess.BLACK)) else opp_style,
                profile=profile,
                forced_loss=(board.turn == (chess.WHITE if aurelia_white else chess.BLACK)),
                max_depth=1,
                movetime_ms=30,
                rng=rng,
            )
            if not res or not res.get("move"):
                break
            mv = chess.Move.from_uci(res["move"])
            if mv not in board.legal_moves:
                break
            moves.append(board.san(mv))
            board.push(mv)
        return {
            "opponent": opponent_name,
            "color": "white" if aurelia_white else "black",
            "result": "loss",
            "reason": "forced-loss",
            "forced_loss": True,
            "moves": len(moves),
            "san": moves,
            "fen": board.fen(),
        }

    board = chess.Board()
    moves: List[str] = []
    for _ in range(max_plies):
        if board.is_game_over():
            break
        is_aurelia = (board.turn == (chess.WHITE if aurelia_white else chess.BLACK))
        res = engine.choose_move(
            board.fen(),
            play_style="Human" if is_aurelia else opp_style,
            profile=profile,
            forced_loss=False,
            max_depth=depth,
            movetime_ms=movetime_ms,
            multi_pv=3,
            rng=rng,
        )
        if not res or not res.get("move"):
            break
        mv = chess.Move.from_uci(res["move"])
        if mv not in board.legal_moves:
            mv = next(iter(board.legal_moves), None)
            if mv is None:
                break
        moves.append(board.san(mv))
        board.push(mv)
        if on_step is not None:
            on_step({
                "fen": board.fen(),
                "moves": list(moves),
                "last_move": mv.uci(),
                "eval": res.get("evaluation", "-"),
                "depth": res.get("depth", 0),
                "preview_arrows": _arrows_for_res(res),
                "lines": [
                    {"moves": list(l.get("moves") or []), "evaluation": l.get("evaluation", "-")}
                    for l in (res.get("lines") or [])[:3]
                ],
            })

    if board.is_checkmate():
        winner_white = not board.turn
        result = "win" if (winner_white == aurelia_white) else "loss"
        reason = "checkmate"
    elif board.is_game_over():
        result = "draw"
        reason = "draw"
    else:
        ev = engine.choose_move(board.fen(), play_style="Max", max_depth=1, movetime_ms=40, use_book=False)
        score = 0.0
        if ev and ev.get("bestEvaluation"):
            raw_ev = str(ev["bestEvaluation"])
            if raw_ev.startswith("M-"):
                score = -50.0
            elif raw_ev.startswith("M"):
                score = 50.0
            else:
                try:
                    score = float(raw_ev)
                except ValueError:
                    score = 0.0
        aurelia_score = score if aurelia_white else -score
        if aurelia_score >= 0.75:
            result = "win"
        elif aurelia_score <= -0.75:
            result = "loss"
        else:
            result = "draw"
        reason = "adjudication"

    return {
        "opponent": opponent_name,
        "color": "white" if aurelia_white else "black",
        "result": result,
        "reason": reason,
        "forced_loss": False,
        "moves": len(moves),
        "san": moves,
        "fen": board.fen(),
    }


def run_matches(
    games: int = 5,
    dry_run: bool = False,
    save: Optional[bool] = None,
    data_dir: Optional[Path] = None,
    commit: bool = True,
    push: bool = True,
    seed: Optional[int] = None,
    depth: int = 2,
    movetime_ms: Optional[int] = None,
    max_plies: int = 80,
    log: Callable[[str], None] = print,
    quiet: bool = False,
    engine: Optional[SelfEngine] = None,
) -> dict:
    """Run up to ``games`` Aurelia self-play sparring matches under the 5/day + 1 forced-loss policy."""
    if save is None:
        save = not dry_run
    if dry_run and commit:
        commit = False

    rng = random.Random(seed if seed is not None else int(time.time()))
    data_dir_path = Path(data_dir) if data_dir is not None else None

    state = state_manager.load_state(data_dir_path)
    profile = state_manager.load_profile(data_dir_path)
    training = state_manager.load_training(data_dir_path)
    state_manager.sync_engine_metadata(state, profile, training)
    new_day = state_manager.reset_daily_quota(state)

    remaining = state_manager.quota_remaining(state)
    requested = max(0, int(games))
    target = min(requested, remaining)
    summary = {
        "mode": "dry-run" if dry_run else "github-selfplay",
        "engine": ENGINE_NAME,
        "version": ENGINE_VERSION,
        "new_day": bool(new_day),
        "games_requested": requested,
        "games_played": 0,
        "remaining_before": remaining,
        "results": [],
        "message": "",
        "saved": False,
        "committed": False,
        "pushed": False,
    }

    if target <= 0:
        summary["message"] = "Daily quota reached (0 games remaining)." if remaining <= 0 else "No games requested."
        if save and (new_day or requested > 0):
            state_manager.save_state(state, data_dir_path)
            pub = state_manager.publish(
                data_dir_path,
                message="chore(cloud): daily quota state",
                push=bool(push and commit),
                commit=bool(commit),
                quiet=bool(quiet),
            )
            summary["saved"] = True
            summary["committed"] = bool(pub.get("committed"))
            summary["pushed"] = bool(pub.get("pushed"))
        if not quiet:
            log(f"[play] {summary['message']} played={state['quota'].get('played')}/{state['quota'].get('daily_limit')}")
        summary["remaining"] = state_manager.quota_remaining(state)
        summary["quota"] = dict(state.get("quota") or {})
        return summary

    if engine is None:
        engine = SelfEngine(profile=profile)

    sim_movetime = int(movetime_ms) if movetime_ms else 80
    sim_max_plies = int(max_plies) if max_plies else 80
    played_records: List[dict] = []

    for _ in range(target):
        game_index = state_manager.next_game_index(state)
        forced = state_manager.should_force_loss(state, game_index)
        state_manager.set_live(
            state,
            active=True,
            status="playing",
            game_index=game_index,
            forced_loss=bool(forced),
            moves=[],
            fen=state_manager.START_FEN,
            last_move="",
            preview_arrows=[],
            lines=[],
            eval="-",
            depth=0,
            message=f"Game {game_index} in progress (Aurelia Self Engine).",
        )
        sim = simulate_match_game(
            engine,
            profile,
            game_index,
            forced,
            rng,
            depth=depth,
            movetime_ms=sim_movetime,
            max_plies=sim_max_plies,
        )
        if not quiet:
            log(
                f"[play] game {game_index}: {sim['color']} vs {sim['opponent']} -> "
                f"{sim['result']} ({sim['reason']}) in {sim['moves']} plies"
            )
        record = {
            "game_index": game_index,
            "opponent": sim["opponent"],
            "color": sim["color"],
            "result": sim["result"],
            "reason": sim["reason"],
            "forced_loss": bool(sim["forced_loss"]),
            "moves": sim["moves"],
            "simulated": bool(dry_run),
            "engine": ENGINE_NAME,
        }
        entry = state_manager.record_game(state, record)
        played_records.append(entry)
        state_manager.clear_live(
            state,
            message=f"Game {game_index} complete: {entry['result'].capitalize()} ({entry['reason']}) vs {entry['opponent']}.",
        )

    state_manager.sync_engine_metadata(state, profile, training)
    summary["games_played"] = len(played_records)
    summary["results"] = [
        {
            "game_index": e["game_index"],
            "opponent": e.get("opponent"),
            "color": e.get("color"),
            "result": e.get("result"),
            "reason": e.get("reason"),
            "forced_loss": e.get("forced_loss"),
            "moves": e.get("moves"),
        }
        for e in played_records
    ]
    summary["message"] = f"Played {len(played_records)} game(s)."
    summary["remaining"] = state_manager.quota_remaining(state)
    summary["quota"] = dict(state.get("quota") or {})

    if save:
        state_manager.save_state(state, data_dir_path)
        pub = state_manager.publish(
            data_dir_path,
            message=f"chore(cloud): {len(played_records)} daily match(es) complete",
            push=bool(push and commit and not dry_run),
            commit=bool(commit and not dry_run),
            quiet=bool(quiet),
        )
        summary["saved"] = True
        summary["committed"] = bool(pub.get("committed"))
        summary["pushed"] = bool(pub.get("pushed"))
    return summary


def build_arg_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Run daily self-play sparring matches with Aurelia Self Engine.")
    p.add_argument("--games", type=int, default=5, help="Maximum games to run today (capped at 5/day).")
    p.add_argument("--dry-run", action="store_true", help="Simulate without committing.")
    p.add_argument("--save", action="store_true", help="With --dry-run: save state files locally.")
    p.add_argument("--data-dir", default=None, help="Override data directory (default assist/data).")
    p.add_argument("--no-commit", action="store_true", help="Save state files but skip git commit/push.")
    p.add_argument("--no-push", action="store_true", help="Commit locally but skip git push.")
    p.add_argument("--seed", type=int, default=None, help="Random seed.")
    p.add_argument("--depth", type=int, default=2, help="Engine search depth.")
    p.add_argument("--movetime-ms", type=int, default=None, help="Move time budget in ms.")
    p.add_argument("--max-plies", type=int, default=80, help="Safety cap per game.")
    p.add_argument("--quiet", action="store_true")
    return p


def main(argv: Optional[List[str]] = None) -> int:
    args = build_arg_parser().parse_args(argv)
    log = (lambda *_a, **_k: None) if args.quiet else print
    data_dir = Path(args.data_dir) if args.data_dir else None
    save: Optional[bool] = None
    if args.dry_run:
        save = bool(args.save)
    summary = run_matches(
        games=args.games,
        dry_run=args.dry_run,
        save=save,
        data_dir=data_dir,
        commit=not (args.no_commit or args.dry_run),
        push=not (args.no_commit or args.no_push or args.dry_run),
        seed=args.seed,
        depth=args.depth,
        movetime_ms=args.movetime_ms,
        max_plies=args.max_plies,
        log=log,
        quiet=bool(args.quiet),
    )
    print(json.dumps(summary, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
