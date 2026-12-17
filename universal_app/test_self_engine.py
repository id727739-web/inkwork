"""Unit and integration tests for the Aurelia Self Engine, worker bridge, and dashboard server."""
import json
import random
import sys
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))

import chess  # noqa: E402

from self_engine import (  # noqa: E402
    ENGINE_NAME,
    ENGINE_VERSION,
    SelfEngine,
    analyze_position,
    evaluate_white,
)

SCHOLAR_MATE_SETUP = ["e2e4", "e7e5", "f1c4", "b8c6", "d1h5", "g8f6"]
RUV_LOPEZ_LONG = (
    "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 "
    "a4b3 d7d6 c2c3 e8g8 h2h3"
).split()


class SelfEngineCoreTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = SelfEngine()

    def test_engine_identity_and_profile(self):
        self.assertEqual(ENGINE_NAME, "Aurelia Self Engine")
        self.assertTrue(ENGINE_VERSION)
        profile = self.engine.profile
        self.assertGreaterEqual(profile.get("generation", 0), 1)
        self.assertTrue(profile.get("openings"))
        for key in ("material", "pst", "mobility", "king_safety", "pawn_structure", "passed_pawns", "bishop_pair", "tempo"):
            self.assertIn(key, profile["weights"])

    def test_start_position_eval_and_analysis(self):
        board = chess.Board()
        ev = evaluate_white(board)
        self.assertGreater(ev, 0.0)
        self.assertLess(ev, 40.0)

        t0 = time.perf_counter()
        res = analyze_position(board, max_depth=2, movetime_ms=1500, multi_pv=3)
        elapsed = time.perf_counter() - t0
        self.assertLess(elapsed, 6.0)
        self.assertEqual(res["depth"], 2)
        self.assertIn(chess.Move.from_uci(res["bestMove"]), board.legal_moves)
        self.assertEqual(len(res["lines"]), 3)
        seen = set()
        for line in res["lines"]:
            self.assertTrue(line["moves"])
            first = chess.Move.from_uci(line["moves"][0])
            self.assertIn(first, board.legal_moves)
            self.assertNotIn(first, seen, "MultiPV lines must start with distinct moves")
            seen.add(first)

    def test_mate_in_one_scholar(self):
        board = chess.Board()
        for uci in SCHOLAR_MATE_SETUP:
            board.push_uci(uci)
        res = analyze_position(board, max_depth=2, movetime_ms=2000, multi_pv=3)
        self.assertEqual(res["bestMove"], "h5f7")
        self.assertEqual(res["evaluation"], "M1")
        self.assertEqual(res["lines"][0]["evaluation"], "M1")

    def test_mate_in_one_back_rank(self):
        board = chess.Board("6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1")
        res = analyze_position(board, max_depth=2, movetime_ms=1500, multi_pv=2)
        self.assertEqual(res["bestMove"], "a1a8")
        self.assertEqual(res["evaluation"], "M1")

    def test_kqk_mate_in_two(self):
        board = chess.Board("8/8/8/8/3Q4/k7/8/1K6 w - - 0 1")
        res = analyze_position(board, max_depth=4, movetime_ms=4000, multi_pv=2)
        self.assertEqual(res["bestMove"], "b1c2")
        self.assertEqual(res["evaluation"], "M2")

    def test_captures_hanging_queen(self):
        board = chess.Board("6k1/5ppp/8/3q4/4P3/8/5PPP/R2Q2K1 w - - 0 1")
        res = analyze_position(board, max_depth=3, movetime_ms=2500, multi_pv=3)
        self.assertEqual(res["bestMove"], "e4d5")
        cp = res["lines"][0]["cp"]
        self.assertIsNotNone(cp)
        self.assertGreater(cp, 800)

    def test_analyze_returns_eval_result_without_cloud(self):
        from engine import EvalResult, GameStateTracker

        res = self.engine.analyze(
            board=chess.Board(),
            my_color=chess.WHITE,
            tracker=GameStateTracker(),
            play_style="Human",
            multi_lines=2,
            max_depth=1,
        )
        self.assertIsInstance(res, EvalResult)
        self.assertFalse(hasattr(res, "cloud"))
        self.assertTrue(res.lines)
        self.assertIn(chess.Move.from_uci(res.best_move), chess.Board().legal_moves)

    def test_book_opening_from_startpos(self):
        mv = self.engine.choose_move(chess.STARTING_FEN, play_style="Human", rng=random.Random(1))
        self.assertIsNotNone(mv)
        self.assertIn(mv["reason"], ("book", "engine"))
        self.assertIn(mv["move"], {"e2e4", "d2d4", "g1f3", "c2c4"})
        self.assertIsNotNone(mv["lines"])
        self.assertEqual(mv["lines"][0]["moves"][0], mv["move"])

    def test_out_of_book_choose_move_and_styles(self):
        board = chess.Board()
        for uci in RUV_LOPEZ_LONG:
            board.push_uci(uci)
        self.assertEqual(self.engine.book_candidates(board), [])
        for style in ("Human", "Strong", "Max"):
            mv = self.engine.choose_move(
                board, play_style=style, rng=random.Random(2), max_depth=2, movetime_ms=250
            )
            self.assertIsNotNone(mv)
            self.assertIn(chess.Move.from_uci(mv["move"]), board.legal_moves)
            self.assertEqual(mv["lines"][0]["moves"][0], mv["move"], "chosen move must be the first exposed line")
            self.assertGreaterEqual(len(mv["lines"]), 1)
            self.assertLessEqual(len(mv["lines"]), 5)
            self.assertEqual(mv["style"], style)
            self.assertIn(mv["reason"], ("engine", "human-inaccuracy", "strong-inaccuracy"))

    def test_forced_loss_picks_weakest_line(self):
        board = chess.Board()
        for uci in RUV_LOPEZ_LONG:
            board.push_uci(uci)
        mv = self.engine.choose_move(
            board, play_style="Human", forced_loss=True, rng=random.Random(3),
            max_depth=2, movetime_ms=250,
        )
        self.assertTrue(mv["forcedLoss"])
        self.assertEqual(mv["reason"], "forced-loss")
        self.assertIn(chess.Move.from_uci(mv["move"]), board.legal_moves)
        self.assertEqual(mv["lines"][0]["moves"][0], mv["move"])

    def test_game_over_returns_none(self):
        board = chess.Board("7k/6Q1/6K1/8/8/8/8/8 b - - 0 1")
        self.assertTrue(board.is_checkmate())
        self.assertIsNone(self.engine.choose_move(board))

    def test_no_stockfish_or_cloud_eval_in_desktop_sources(self):
        here = Path(__file__).resolve().parent
        for name in ("engine.py", "self_engine.py", "worker.py", "app.py", "paths.py", "site_server.py"):
            text = (here / name).read_text(encoding="utf-8")
            lowered = text.lower()
            self.assertNotIn("lichess.org", lowered, name)
            self.assertNotIn("cloud-eval", lowered, name)
            self.assertNotIn("use_cloud", lowered, name)
            self.assertNotIn("stockfish_path", lowered, name)
            # Docstrings may mention the removal; executable references must not exist.
            for line in text.splitlines():
                stripped = line.strip()
                if stripped.startswith("#") or stripped.startswith('"""') or stripped.startswith("The Lichess") or "removed" in stripped.lower():
                    continue
                self.assertNotIn("stockfishsolver", stripped.lower(), f"{name}: {stripped}")


class WorkerStatusPayloadTests(unittest.TestCase):
    def test_status_payload_includes_site_scanner_fields(self):
        import worker as worker_mod
        from engine import EngineLine, EvalResult
        from mouse_control import AutoPlayer
        from vision import DetectedBoard

        corners = [[100.0, 100.0], [900.0, 100.0], [900.0, 900.0], [100.0, 900.0]]

        class FakeSolver:
            def analyze(self, board, my_color, tracker, **kwargs):
                return EvalResult(
                    fen=board.fen(),
                    turn=board.turn,
                    depth=3,
                    evaluation="+0.35",
                    lines=[
                        EngineLine(moves=["e2e4", "e7e5"], evaluation="+0.35", cp=35),
                        EngineLine(moves=["g1f3", "h8h7"], evaluation="+0.22", cp=22),
                    ],
                    best_move="e2e4",
                )

            def close(self):
                pass

        class FakePlayer:
            def play_move(self, *args, **kwargs):
                raise AssertionError("auto-play must stay off in this test")

        def det(placement, last_mover=None):
            return DetectedBoard(
                corners=corners, fen_placement=placement, orientation="white",
                confidence=0.99, mean_confidence=0.99, ori_confidence=0.99, grid_score=0.9,
                sq_probs=None, color_grid="", last_mover=last_mover,
            )

        with mock.patch.object(worker_mod, "SelfEngine", FakeSolver):
            w = worker_mod.ScreenWorker(detector=object(), auto_player=FakePlayer())
        statuses = []
        w.status_updated.connect(lambda info: statuses.append(info))
        w.update_config(running=True, auto_play=False, play_style="Strong", multi_lines=2, max_depth=2)
        cfg = w.get_config()

        start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR"
        after_e4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR"
        after_e5 = "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR"

        w._evaluate_and_emit(det(start), corners, cfg)
        w._evaluate_and_emit(det(after_e4, last_mover="w"), corners, cfg)
        w._evaluate_and_emit(det(after_e5, last_mover="b"), corners, cfg)

        self.assertTrue(statuses)
        last = [s for s in statuses if s.get("fen", "").startswith("rnbqkbnr/pppp1ppp")][-1]
        self.assertTrue(last["running"])
        self.assertFalse(last["auto"])
        self.assertEqual(last["style"], "Strong")
        self.assertEqual(last["best_move"], "g1f3")
        self.assertEqual(last["moves"], ["e2e4", "e7e5"])
        self.assertEqual(last["last_move"], "e7e5")
        self.assertEqual(last["lines"], [{"moves": ["g1f3"], "evaluation": "+0.22"}])
        self.assertEqual([arrow["uci"] for arrow in last["preview_arrows"]], ["g1f3"])
        self.assertIn("updated_at", last)
        self.assertNotIn("cloud", last)

        waiting = [s for s in statuses if s.get("state", "").startswith("Waiting")][-1]
        self.assertEqual(waiting["moves"], ["e2e4"])
        self.assertEqual(waiting["lines"], [])
        self.assertEqual(waiting["preview_arrows"], [])
        w._solver.close()


class DashboardServerTests(unittest.TestCase):
    _opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def test_serves_site_assets_with_no_cache(self):
        from paths import site_path
        from site_server import DashboardServer

        with DashboardServer() as server:
            self.assertNotEqual(server.port, 0)
            self.assertTrue(server.url.startswith("http://127.0.0.1:"))
            with self._opener.open(server.url, timeout=5) as r:
                self.assertEqual(r.status, 200)
                self.assertIn("no-store", r.headers.get("Cache-Control", ""))
                html = r.read().decode("utf-8")
                self.assertIn("Universal Board Assist", html)
            for rel in ("js/app.js", "js/engine.js", "js/engine-worker.js", "data/state.json", "data/engine_profile.json", "data/data.js"):
                with self._opener.open(server.origin + "/" + rel, timeout=5) as r:
                    self.assertEqual(r.status, 200, rel)
                    body = r.read()
                    self.assertGreater(len(body), 0, rel)
                    if rel.endswith(".json"):
                        json.loads(body.decode("utf-8"))
            with self._opener.open(server.origin + "/data/state.json", timeout=5) as r:
                self.assertIn("application/json", r.headers.get("Content-Type", ""))

        self.assertFalse(server.running)

    def test_missing_file_returns_404_and_traversal_is_blocked(self):
        from site_server import DashboardServer

        with DashboardServer() as server:
            with self.assertRaises(urllib.error.HTTPError) as ctx:
                self._opener.open(server.origin + "/does-not-exist-xyz.js", timeout=5)
            self.assertEqual(ctx.exception.code, 404)

            # Encoded traversal above the site root must not expose repo files.
            req = urllib.request.Request(server.origin + "/..%2f..%2fREADME.md")
            try:
                with self._opener.open(req, timeout=5) as r:
                    body = r.read().decode("utf-8", "replace")
                    self.assertNotIn("# Universal Board Assist", body[:200])
            except urllib.error.HTTPError as exc:
                self.assertIn(exc.code, (403, 404))

    def test_freefall_bridge_and_local_agent(self):
        from freefall_agent import FreefallAgent
        from site_server import DashboardServer

        overlay_calls = []
        agent = FreefallAgent(on_target_overlay=lambda x, y, l, d: overlay_calls.append((x, y, l, d)))
        res = agent.execute_command("click 420 310", provider="local", dry_run=True)
        self.assertTrue(res.ok)
        self.assertTrue(res.dry_run)
        self.assertEqual(res.target, (420, 310))
        self.assertEqual(overlay_calls[0][:2], (420, 310))
        blocked = agent.execute_command("open chess.com", provider="local", dry_run=True)
        self.assertFalse(blocked.ok)

        with DashboardServer(freefall_handler=lambda p: {"ok": True, "echo": p.get("command")}) as server:
            req = urllib.request.Request(
                server.origin + "/api/freefall",
                data=json.dumps({"command": "toggle auto"}).encode("utf-8"),
                headers={"Content-Type": "application/json", "Origin": server.origin},
                method="POST",
            )
            with self._opener.open(req, timeout=5) as r:
                self.assertEqual(r.status, 200)
                body = json.loads(r.read().decode("utf-8"))
                self.assertTrue(body["ok"])
                self.assertEqual(body["echo"], "toggle auto")

    def test_root_resolution(self):
        from paths import profile_path, site_path

        self.assertTrue(site_path("index.html").exists())
        self.assertTrue(site_path("js", "engine.js").exists())
        self.assertTrue(profile_path().exists())


if __name__ == "__main__":
    unittest.main(verbosity=2)
