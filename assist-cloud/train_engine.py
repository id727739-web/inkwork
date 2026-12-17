"""Self-training loop for the Aurelia Self Engine.

Everything is created and evolved in-repo: no Stockfish, no external engine,
no cloud evaluation. Each session:

1. Scores the incumbent profile on a fixed tactical suite (mate-in-one patterns,
   winning captures, promotion) with search only (no book, no style sampling).
2. Mutates evaluation weights and human-calibration style slightly (+/-8% for
   weights, small bounded steps for style).
3. Plays a short candidate-vs-incumbent self-play match with the Human policy.
4. Computes fitness = 0.55 * match_score + 0.45 * tactical_score and accepts the
   candidate when it is at least as good as the incumbent baseline.
5. Boosts/decays opening-book weights from the self-play results, updates the
   profile/training/state metadata, rebuilds ``site/data/data.js`` and (unless
   disabled) commits and pushes the updated data.

Usage:
    python cloud/train_engine.py --games 8
    python cloud/train_engine.py --games 4 --dry-run
    python cloud/train_engine.py --games 6 --seed 7 --no-commit
"""
import argparse
import copy
import json
import math
import random
import sys
import time
from pathlib import Path
from typing import Dict, List, Optional

ROOT = Path(__file__).resolve().parent.parent
CLOUD_DIR = Path(__file__).resolve().parent
if str(CLOUD_DIR) not in sys.path:
    sys.path.insert(0, str(CLOUD_DIR))

try:
    from . import state_manager
except ImportError:  # running as a script: python cloud/train_engine.py
    import state_manager

import chess  # noqa: E402
from self_engine import (  # noqa: E402
    DEFAULT_OPENING_LINES,
    ENGINE_NAME,
    ENGINE_VERSION,
    SelfEngine,
    evaluate_white,
)

# Tactical suite: (name, FEN, accepted best moves). Solved at depth 2 / 250 ms.
TACTICAL_SUITE = [
    (
        "scholar_mate_in_1",
        "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
        ["h5f7"],
    ),
    (
        "back_rank_mate_in_1",
        "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1",
        ["a1a8"],
    ),
    (
        "fools_mate_in_1",
        "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2",
        ["d8h4"],
    ),
    (
        "hanging_queen_capture",
        "6k1/5ppp/8/3q4/4P3/8/5PPP/R2Q2K1 w - - 0 1",
        ["e4d5", "d1d5"],
    ),
    (
        "free_rook_king_capture",
        "4k3/8/8/8/8/8/4r3/4K2R w K - 0 1",
        ["e1e2"],
    ),
    (
        "rook_mate_in_1",
        "6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1",
        ["e1e8"],
    ),
    (
        "smothered_mate_in_1",
        "6rk/6pp/8/6N1/8/8/8/7K w - - 0 1",
        ["g5f7"],
    ),
    (
        "queen_promotion",
        "8/4P3/8/8/8/8/k7/4K3 w - - 0 1",
        ["e7e8q"],
    ),
]

WEIGHT_BOUNDS = {
    "material": (0.82, 1.18),
    "pst": (0.70, 1.40),
    "mobility": (0.60, 1.50),
    "king_safety": (0.60, 1.50),
    "pawn_structure": (0.60, 1.50),
    "passed_pawns": (0.50, 1.60),
    "bishop_pair": (0.50, 1.80),
    "tempo": (0.50, 1.60),
}
WEIGHT_MUTATION = 0.08  # +/-8% per session


def _clamp(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


def tactical_score(engine: SelfEngine, weights: dict, depth: int = 2, movetime_ms: int = 250) -> Dict[str, object]:
    """Run the fixed tactical suite with search only; return score details."""
    profile = {"weights": weights}
    passed = 0
    details = []
    for name, fen, expected in TACTICAL_SUITE:
        try:
            res = engine.choose_move(
                fen,
                play_style="Max",
                profile=profile,
                max_depth=depth,
                movetime_ms=movetime_ms,
                multi_pv=1,
                use_book=False,
                rng=random.Random(1),
            )
            move = res.get("move") if res else None
        except Exception:
            move = None
        ok = move in expected
        passed += int(ok)
        details.append({"name": name, "ok": ok, "move": move, "expected": expected})
    total = len(TACTICAL_SUITE)
    return {"score": (passed / total) if total else 0.0, "passed": passed, "total": total, "details": details}


def mutate_profile(profile: dict, rng: random.Random, generation: int) -> dict:
    """Create a small bounded mutation of the incumbent profile."""
    cand = copy.deepcopy(profile)
    weights = cand.setdefault("weights", {})
    for key, value in list(weights.items()):
        lo, hi = WEIGHT_BOUNDS.get(key, (0.5, 1.8))
        delta = rng.uniform(-WEIGHT_MUTATION, WEIGHT_MUTATION)
        weights[key] = round(_clamp(float(value) * (1.0 + delta), lo, hi), 4)

    style = cand.setdefault("style", {})
    accuracy = float(style.get("human_accuracy", 79)) + rng.uniform(-4.0, 4.0)
    accuracy = round(_clamp(accuracy, 62.0, 92.0), 1)
    style["human_accuracy"] = accuracy
    style["human_slip_rate"] = round(_clamp((100.0 - accuracy) / 85.0, 0.05, 0.45), 3)
    style["max_inaccuracy_pawns"] = round(
        _clamp(float(style.get("max_inaccuracy_pawns", 0.85)) + rng.uniform(-0.12, 0.12), 0.35, 1.20), 3
    )
    style["book_temperature"] = round(
        _clamp(float(style.get("book_temperature", 1.0)) + rng.uniform(-0.15, 0.15), 0.6, 1.6), 3
    )
    cand["generation"] = int(generation)
    cand["engine"] = ENGINE_NAME
    cand["engine_version"] = ENGINE_VERSION
    return cand


def _game_result(board: chess.Board, cand_white: bool, weights: dict, max_plies: int) -> str:
    """Return 'win' / 'loss' / 'draw' from the candidate's perspective."""
    outcome = board.outcome(claim_draw=True)
    if outcome is not None and outcome.winner is not None:
        cand_won = (outcome.winner == chess.WHITE) == cand_white
        return "win" if cand_won else "loss"
    if outcome is not None:
        return "draw"
    if len(board.move_stack) >= max_plies:
        # Adjudicate long games by the candidate's evaluation weights.
        ev_white = evaluate_white(board, weights)
        if abs(ev_white) >= 120.0:
            white_wins = ev_white > 0
            cand_won = white_wins == cand_white
            return "win" if cand_won else "loss"
    return "draw"


def play_selfplay_game(
    engine: SelfEngine,
    cand_profile: dict,
    inc_profile: dict,
    cand_white: bool,
    rng: random.Random,
    depth: int,
    movetime_ms: int,
    max_plies: int,
    use_book: bool = True,
) -> dict:
    """Play one candidate-vs-incumbent game with the Human policy."""
    board = chess.Board()
    uci_moves: List[str] = []
    san_moves: List[str] = []
    while not board.is_game_over(claim_draw=True) and len(board.move_stack) < max_plies:
        white_turn = board.turn == chess.WHITE
        profile = cand_profile if (white_turn == cand_white) else inc_profile
        picked = engine.choose_move(
            board,
            play_style="Human",
            profile=profile,
            max_depth=depth,
            movetime_ms=movetime_ms,
            multi_pv=3,
            use_book=use_book,
            rng=rng,
        )
        if not picked or not picked.get("move"):
            break
        try:
            move = chess.Move.from_uci(picked["move"])
        except ValueError:
            break
        if move not in board.legal_moves:
            break
        san_moves.append(board.san(move))
        uci_moves.append(move.uci())
        board.push(move)
    result = _game_result(board, cand_white, cand_profile.get("weights") or {}, max_plies)
    return {
        "cand_white": bool(cand_white),
        "result": result,
        "uci": uci_moves,
        "san": san_moves,
        "plies": len(uci_moves),
        "final_fen": board.fen(),
    }


def update_openings(openings: List[dict], games: List[dict]) -> List[dict]:
    """Nudge opening-line weights from self-play usage/results (candidate perspective)."""
    deltas = {"win": 2.0, "draw": 0.0, "loss": -1.0}
    out = []
    for entry in openings or []:
        if not isinstance(entry, dict) or not entry.get("line"):
            continue
        tokens = str(entry["line"]).split()
        delta = 0.0
        for g in games:
            seq = g.get("uci") or []
            res = g.get("result", "draw")
            if len(seq) >= len(tokens) and seq[: len(tokens)] == tokens:
                delta += deltas.get(res, 0.0)
            elif len(tokens) >= 4 and len(seq) >= 4 and seq[:4] == tokens[:4]:
                delta += deltas.get(res, 0.0) * 0.5
        weight = _clamp(float(entry.get("weight", 20) or 20) + delta, 5.0, 80.0)
        out.append({"line": str(entry["line"]), "weight": round(weight, 1)})
    return out


def _aggregate_opening_stats(games: List[dict], previous: Optional[dict] = None) -> dict:
    stats = copy.deepcopy(previous or {})
    for g in games:
        seq = g.get("uci") or []
        key = " ".join(seq[:6]) if seq else "(empty)"
        row = stats.get(key) or {"games": 0, "wins": 0, "draws": 0, "losses": 0}
        row["games"] = int(row.get("games", 0)) + 1
        res = g.get("result", "draw")
        if res == "win":
            row["wins"] = int(row.get("wins", 0)) + 1
        elif res == "loss":
            row["losses"] = int(row.get("losses", 0)) + 1
        else:
            row["draws"] = int(row.get("draws", 0)) + 1
        stats[key] = row
    # Keep the table bounded for the JSON bundle.
    if len(stats) > 80:
        ordered = sorted(stats.items(), key=lambda kv: int((kv[1] or {}).get("games", 0)), reverse=True)[:80]
        stats = dict(ordered)
    return stats


def train(
    games: int = 8,
    seed: Optional[int] = None,
    depth: int = 2,
    movetime_ms: int = 80,
    max_plies: int = 60,
    tactical_depth: int = 2,
    tactical_movetime_ms: int = 250,
    data_dir: Optional[Path] = None,
    save: bool = True,
    commit: bool = True,
    push: bool = True,
    quiet: bool = False,
) -> dict:
    """Run one training session and return a JSON-serialisable summary."""
    def log(msg: str) -> None:
        if not quiet:
            print(msg, flush=True)

    t0 = time.perf_counter()
    rng = random.Random(seed if seed is not None else int(time.time()))
    games = max(0, int(games))

    profile = state_manager.load_profile(data_dir)
    training = state_manager.load_training(data_dir)
    state = state_manager.load_state(data_dir)
    incumbent = copy.deepcopy(profile)
    incumbent_gen = int(profile.get("generation") or 1)
    candidate_gen = incumbent_gen + 1

    engine = SelfEngine(profile=incumbent)
    started_at = state_manager.now_iso()

    log(f"[train] {ENGINE_NAME} {ENGINE_VERSION} · gen {incumbent_gen} -> candidate gen {candidate_gen} · {games} self-play games")

    inc_tac = tactical_score(engine, incumbent["weights"], tactical_depth, tactical_movetime_ms)
    candidate = mutate_profile(incumbent, rng, candidate_gen)
    cand_tac = tactical_score(engine, candidate["weights"], tactical_depth, tactical_movetime_ms)
    log(f"[train] tactical: incumbent {inc_tac['passed']}/{inc_tac['total']} · candidate {cand_tac['passed']}/{cand_tac['total']}")

    # Self-play match: candidate vs incumbent, alternating colors.
    game_results: List[dict] = []
    wins = draws = losses = 0
    for gi in range(games):
        cand_white = (gi % 2 == 0)
        game = play_selfplay_game(
            engine, candidate, incumbent, cand_white, rng,
            depth=depth, movetime_ms=movetime_ms, max_plies=max_plies,
        )
        game_results.append(game)
        if game["result"] == "win":
            wins += 1
        elif game["result"] == "loss":
            losses += 1
        else:
            draws += 1
        log(
            f"[train] game {gi + 1}/{games}: candidate as {'white' if cand_white else 'black'} "
            f"-> {game['result']} in {game['plies']} plies"
        )

    match_score = (wins + 0.5 * draws) / games if games else 0.5
    cand_fitness = 0.55 * match_score + 0.45 * float(cand_tac["score"])
    baseline_fitness = 0.55 * 0.5 + 0.45 * float(inc_tac["score"])
    accepted = cand_fitness >= baseline_fitness
    log(
        f"[train] match score {match_score:.3f} ({wins}W {draws}D {losses}L) · "
        f"fitness {cand_fitness:.4f} vs baseline {baseline_fitness:.4f} -> "
        f"{'ACCEPTED' if accepted else 'REJECTED'}"
    )

    finished_at = state_manager.now_iso()
    duration = round(time.perf_counter() - t0, 2)
    new_generation = candidate_gen if accepted else incumbent_gen

    # Opening book learning happens on the candidate and is kept only if accepted.
    base_openings = incumbent.get("openings") or [
        {"line": line, "weight": 20 + (i % 5) * 3} for i, line in enumerate(DEFAULT_OPENING_LINES)
    ]
    if accepted:
        chosen_profile = copy.deepcopy(candidate)
        chosen_profile["openings"] = update_openings(base_openings, game_results)
    else:
        chosen_profile = copy.deepcopy(incumbent)
        if not chosen_profile.get("openings"):
            chosen_profile["openings"] = copy.deepcopy(base_openings)

    current_tac = float(cand_tac["score"]) if accepted else float(inc_tac["score"])
    chosen_profile["generation"] = new_generation
    chosen_profile["version"] = int(chosen_profile.get("version") or 1) + (1 if accepted else 0)
    chosen_profile["engine"] = ENGINE_NAME
    chosen_profile["engine_version"] = ENGINE_VERSION
    chosen_profile["updated_at"] = finished_at
    chosen_profile.setdefault("created_at", incumbent.get("created_at") or started_at)

    hist_entry = {
        "at": finished_at,
        "generation": new_generation,
        "candidate_generation": candidate_gen,
        "games": games,
        "wins": wins,
        "draws": draws,
        "losses": losses,
        "match_score": round(match_score, 4),
        "tactical_passed": int(cand_tac["passed"]),
        "tactical_total": int(cand_tac["total"]),
        "tactical_score": round(current_tac, 4),
        "incumbent_tactical_score": round(float(inc_tac["score"]), 4),
        "fitness": round(cand_fitness, 4),
        "baseline_fitness": round(baseline_fitness, 4),
        "accepted": bool(accepted),
        "duration_s": duration,
        "seed": seed,
        "weights": dict(chosen_profile["weights"]),
        "candidate_weights": dict(candidate["weights"]),
        "style": dict(chosen_profile["style"]),
    }

    metrics = dict(chosen_profile.get("metrics") or {})
    metrics["selfplay_games"] = int(metrics.get("selfplay_games") or 0) + games
    metrics["tactical_score"] = round(current_tac, 4)
    metrics["fitness"] = round(cand_fitness, 4)
    metrics["generation"] = new_generation
    prev_best = float(metrics.get("best_fitness") or 0.0)
    metrics["best_fitness"] = max(prev_best, round(cand_fitness, 4))
    metrics["best_generation"] = (
        new_generation if cand_fitness >= prev_best else metrics.get("best_generation", new_generation)
    )
    history = list(metrics.get("history") or [])
    compact_profile_hist = {k: v for k, v in hist_entry.items() if k not in ("weights", "candidate_weights", "style")}
    history.append(compact_profile_hist)
    metrics["history"] = history[-60:]
    chosen_profile["metrics"] = metrics

    training["engine"] = ENGINE_NAME
    training["sessions"] = int(training.get("sessions") or 0) + 1
    training["total_selfplay_games"] = int(training.get("total_selfplay_games") or 0) + games
    training["total_tactical_tests"] = int(training.get("total_tactical_tests") or 0) + 2 * len(TACTICAL_SUITE)
    prev_train_best = float(training.get("best_fitness") or 0.0)
    training["best_fitness"] = max(prev_train_best, round(cand_fitness, 4))
    if cand_fitness >= prev_train_best:
        training["best_generation"] = new_generation
    training["last_trained_at"] = finished_at
    training_history = list(training.get("history") or [])
    training_history.append(hist_entry)
    training["history"] = training_history[-60:]
    training["opening_stats"] = _aggregate_opening_stats(game_results, training.get("opening_stats"))

    state_manager.sync_engine_metadata(state, chosen_profile, training)
    state["updated_at"] = finished_at

    summary = {
        "engine": ENGINE_NAME,
        "version": ENGINE_VERSION,
        "started_at": started_at,
        "finished_at": finished_at,
        "duration_s": duration,
        "games": games,
        "wins": wins,
        "draws": draws,
        "losses": losses,
        "match_score": round(match_score, 4),
        "tactical_score": round(current_tac, 4),
        "candidate_tactical_score": round(float(cand_tac["score"]), 4),
        "incumbent_tactical_score": round(float(inc_tac["score"]), 4),
        "fitness": round(cand_fitness, 4),
        "baseline_fitness": round(baseline_fitness, 4),
        "accepted": bool(accepted),
        "generation": new_generation,
        "candidate_generation": candidate_gen,
        "weights": dict(chosen_profile["weights"]),
        "style": dict(chosen_profile["style"]),
        "seed": seed,
        "saved": False,
        "committed": False,
        "pushed": False,
    }

    if save:
        state_manager.save_profile(chosen_profile, data_dir)
        state_manager.save_training(training, data_dir)
        state_manager.save_state(state, data_dir)
        pub = state_manager.publish(
            data_dir,
            message=f"chore(engine): training session gen {new_generation} ({'accepted' if accepted else 'rejected'}, fitness {cand_fitness:.3f})",
            push=bool(push and commit),
            commit=bool(commit),
            quiet=quiet,
        )
        summary["saved"] = True
        summary["committed"] = bool(pub.get("committed"))
        summary["pushed"] = bool(pub.get("pushed"))
    log(f"[train] done in {duration}s · generation {new_generation} · saved={summary['saved']} committed={summary['committed']}")
    return summary


def build_arg_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Train the Aurelia Self Engine via self-play and tactical checks.")
    p.add_argument("--games", type=int, default=8, help="Number of candidate-vs-incumbent self-play games (default 8).")
    p.add_argument("--seed", type=int, default=None, help="Random seed for repeatable runs.")
    p.add_argument("--depth", type=int, default=2, help="Search depth for self-play games (default 2).")
    p.add_argument("--movetime-ms", type=int, default=80, help="Move time budget for self-play (default 80 ms).")
    p.add_argument("--max-plies", type=int, default=60, help="Maximum plies per self-play game (default 60).")
    p.add_argument("--tactical-depth", type=int, default=2, help="Search depth for the tactical suite (default 2).")
    p.add_argument("--tactical-movetime-ms", type=int, default=250, help="Move time budget for tactical checks.")
    p.add_argument("--data-dir", default=None, help="Override the data directory (default assist/data).")
    p.add_argument("--dry-run", action="store_true", help="Run training but do not write or commit any files.")
    p.add_argument("--no-commit", action="store_true", help="Write site data files but skip git commit/push.")
    p.add_argument("--no-push", action="store_true", help="Commit if possible but skip git push.")
    p.add_argument("--quiet", action="store_true")
    return p


def main(argv: Optional[List[str]] = None) -> int:
    args = build_arg_parser().parse_args(argv)
    data_dir = Path(args.data_dir) if args.data_dir else None
    summary = train(
        games=args.games,
        seed=args.seed,
        depth=args.depth,
        movetime_ms=args.movetime_ms,
        max_plies=args.max_plies,
        tactical_depth=args.tactical_depth,
        tactical_movetime_ms=args.tactical_movetime_ms,
        data_dir=data_dir,
        save=not args.dry_run,
        commit=not (args.dry_run or args.no_commit),
        push=not (args.dry_run or args.no_commit or args.no_push),
        quiet=args.quiet,
    )
    print(json.dumps(summary, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
