"""Unit + integration checks for human-like mouse control and debounced auto-play."""
import math
import random
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))

from mouse_control import (  # noqa: E402
    AutoPlayer,
    bilinear_quad_point,
    plan_human_path,
    square_point,
    square_to_uv,
)

CORNERS = [[100.0, 100.0], [900.0, 100.0], [900.0, 900.0], [100.0, 900.0]]


class FakeMouseBackend:
    def __init__(self):
        self.pos = (0, 0)
        self.events = []
        self.down = False

    def position(self):
        return self.pos

    def move_to(self, x, y):
        self.pos = (int(x), int(y))
        self.events.append(("move", self.pos[0], self.pos[1]))

    def left_down(self):
        assert not self.down, "left button was already down"
        self.down = True
        self.events.append(("down", self.pos[0], self.pos[1]))

    def left_up(self):
        assert self.down, "left button was not down"
        self.down = False
        self.events.append(("up", self.pos[0], self.pos[1]))

    def clicks(self):
        downs = [e for e in self.events if e[0] == "down"]
        ups = [e for e in self.events if e[0] == "up"]
        return [(d, u) for d, u in zip(downs, ups)]


class MouseControlTests(unittest.TestCase):
    def test_coordinate_mapping_white_and_black(self):
        # White orientation: e2 is lower-right of centre, e4 above it.
        x, y = square_point(CORNERS, "e2", "white", rng=None)
        self.assertAlmostEqual(x, 550.0, places=3)
        self.assertAlmostEqual(y, 750.0, places=3)
        x, y = square_point(CORNERS, "e4", "white", rng=None)
        self.assertAlmostEqual(x, 550.0, places=3)
        self.assertAlmostEqual(y, 550.0, places=3)

        # Black orientation mirrors both axes.
        x, y = square_point(CORNERS, "e2", "black", rng=None)
        self.assertAlmostEqual(x, 450.0, places=3)
        self.assertAlmostEqual(y, 250.0, places=3)
        x, y = square_point(CORNERS, "e4", "black", rng=None)
        self.assertAlmostEqual(x, 450.0, places=3)
        self.assertAlmostEqual(y, 450.0, places=3)

        # Every square center must lie inside the board and be distinct.
        for sq in ("a1", "h1", "a8", "h8", "d5"):
            u, v = square_to_uv(sq, "white")
            self.assertTrue(0.0 < u < 1.0 and 0.0 < v < 1.0)
            px, py = bilinear_quad_point(CORNERS, u, v)
            self.assertTrue(100.0 < px < 900.0 and 100.0 < py < 900.0)

    def test_human_path_is_curved_eased_and_lands_exactly(self):
        rng = random.Random(11)
        start, end = (180.0, 260.0), (940.0, 690.0)
        pts = plan_human_path(start, end, rng)
        self.assertGreaterEqual(len(pts), 8)
        self.assertEqual(pts[-1], end)

        # First step must be small (acceleration), not a robotic teleport.
        first_step = math.hypot(pts[0][0] - start[0], pts[0][1] - start[1])
        self.assertLess(first_step, 15.0)

        # Maximum step size stays smooth.
        prev = start
        for p in pts:
            self.assertLess(math.hypot(p[0] - prev[0], p[1] - prev[1]), 55.0)
            prev = p

        # Path should bend away from the straight line at least once.
        dx, dy = end[0] - start[0], end[1] - start[1]
        length = math.hypot(dx, dy)
        max_dev = max(abs((p[0] - start[0]) * dy - (p[1] - start[1]) * dx) / length for p in pts)
        self.assertGreater(max_dev, 8.0)
        self.assertLess(max_dev, length * 0.16)

    def test_click_move_clicks_source_then_destination(self):
        backend = FakeMouseBackend()
        player = AutoPlayer(backend=backend, rng=random.Random(3), sleep=lambda _s: None)
        res = player.play_move(CORNERS, "white", "e2e4", method="Click")
        self.assertTrue(res.ok)
        self.assertEqual(res.method, "Click")
        self.assertEqual(res.clicks, 2)
        clicks = backend.clicks()
        self.assertEqual(len(clicks), 2)
        src = clicks[0][0][1:]
        dst = clicks[1][0][1:]
        sq = 100.0
        # Jittered clicks remain safely within their squares.
        self.assertLess(math.hypot(src[0] - 550, src[1] - 750), sq * 0.2)
        self.assertLess(math.hypot(dst[0] - 550, dst[1] - 550), sq * 0.2)
        # Cursor moves in many steps rather than teleporting.
        self.assertGreater(len([e for e in backend.events if e[0] == "move"]), 15)
        self.assertFalse(backend.down)

    def test_drag_move_presses_source_and_releases_destination(self):
        backend = FakeMouseBackend()
        player = AutoPlayer(backend=backend, rng=random.Random(5), sleep=lambda _s: None)
        res = player.play_move(CORNERS, "black", "e7e5", method="Drag")
        self.assertTrue(res.ok)
        self.assertEqual(res.method, "Drag")
        self.assertEqual(res.clicks, 1)
        downs = [e for e in backend.events if e[0] == "down"]
        ups = [e for e in backend.events if e[0] == "up"]
        self.assertEqual(len(downs), 1)
        self.assertEqual(len(ups), 1)
        # Black orientation: e7 mirrored from (550, 250) -> (450, 750).
        self.assertLess(math.hypot(downs[0][1] - 450, downs[0][2] - 750), 20)
        # Black orientation: e5 mirrored from (550, 450) -> (450, 550).
        self.assertLess(math.hypot(ups[0][1] - 450, ups[0][2] - 550), 20)
        self.assertFalse(backend.down)

    def test_queen_promotion_double_clicks_destination(self):
        for method in ("Click", "Drag"):
            backend = FakeMouseBackend()
            player = AutoPlayer(backend=backend, rng=random.Random(9), sleep=lambda _s: None)
            res = player.play_move(CORNERS, "white", "a7a8q", method=method)
            self.assertTrue(res.ok)
            self.assertEqual(res.reason, "promotion")
            self.assertEqual(res.clicks, 3 if method == "Click" else 2)
            clicks = backend.clicks()
            last_click = clicks[-1][0][1:]
            # a8 center is (150, 150).
            self.assertLess(math.hypot(last_click[0] - 150, last_click[1] - 150), 20)

    def test_underpromotion_is_not_clicked_blindly(self):
        backend = FakeMouseBackend()
        player = AutoPlayer(backend=backend, rng=random.Random(2), sleep=lambda _s: None)
        res = player.play_move(CORNERS, "white", "a7a8n", method="Click")
        self.assertFalse(res.ok)
        self.assertEqual(res.reason, "underpromotion")
        self.assertEqual(backend.events, [])

    def test_abort_before_start_sends_no_input(self):
        backend = FakeMouseBackend()
        player = AutoPlayer(backend=backend, rng=random.Random(2), sleep=lambda _s: None)
        res = player.play_move(CORNERS, "white", "g1f3", method="Click", abort=lambda: True)
        self.assertFalse(res.ok)
        self.assertEqual(res.reason, "aborted")
        self.assertEqual(backend.events, [])

        res2 = player.play_move(CORNERS, "white", "g1f3", method="Drag", abort=lambda: True)
        self.assertFalse(res2.ok)
        self.assertEqual(res2.reason, "aborted")
        self.assertEqual(backend.events, [])


class AutoMoveGateTests(unittest.TestCase):
    def test_gate_debounces_retries_and_caps_attempts(self):
        from worker import AutoMoveGate

        gate = AutoMoveGate(max_attempts=2, retry_delay=1.35)
        key = ("fen1", "e2e4", "Click")
        self.assertEqual(gate.claim(key, 100.0), "ok")
        self.assertEqual(gate.claim(key, 100.5), "wait")
        self.assertEqual(gate.claim(key, 101.0), "wait")
        self.assertEqual(gate.claim(key, 101.5), "ok")
        self.assertEqual(gate.claim(key, 103.0), "exhausted")
        self.assertTrue(gate.take_exhausted_notice())
        self.assertFalse(gate.take_exhausted_notice())
        # A new position/move gets fresh attempts.
        self.assertEqual(gate.claim(("fen2", "d2d4", "Click"), 103.1), "ok")

    def test_gate_give_up_blocks_key_until_position_changes(self):
        from worker import AutoMoveGate

        gate = AutoMoveGate(max_attempts=3)
        key = ("fen1", "a7a8n", "Click")
        self.assertEqual(gate.claim(key, 1.0), "ok")
        gate.give_up()
        self.assertEqual(gate.claim(key, 10.0), "blocked")
        self.assertEqual(gate.claim(("fen2", "b2b4", "Click"), 10.0), "ok")


class WorkerAutoPlayIntegrationTests(unittest.TestCase):
    """Exercises auto-play, debouncing, retries, and turn handoff without a real screen."""

    def _make_det(self, placement, last_mover=None):
        from vision import DetectedBoard

        return DetectedBoard(
            corners=CORNERS,
            fen_placement=placement,
            orientation="white",
            confidence=0.99,
            mean_confidence=0.99,
            ori_confidence=0.99,
            grid_score=0.9,
            sq_probs=None,
            color_grid="",
            last_mover=last_mover,
        )

    def test_auto_play_clicks_once_retries_safely_and_waits_for_opponent(self):
        from engine import EngineLine, EvalResult
        from worker import ScreenWorker, SolverConfig

        calls = []

        class FakeSolver:
            def analyze(self, board, my_color, tracker, **kwargs):
                calls.append(board.fen())
                for uci in ("e2e4", "g1f3", "f1c4"):
                    mv = __import__("chess").Move.from_uci(uci)
                    if mv in board.legal_moves:
                        best = uci
                        break
                else:
                    best = next(iter(board.legal_moves)).uci()
                return EvalResult(
                    fen=board.fen(),
                    turn=board.turn,
                    depth=12,
                    evaluation="+0.35",
                    lines=[EngineLine(moves=[best], evaluation="+0.35", cp=35)],
                    best_move=best,
                )

            def close(self):
                pass

        backend = FakeMouseBackend()
        player = AutoPlayer(backend=backend, rng=random.Random(4), sleep=lambda _s: None)
        with mock.patch("worker.SelfEngine", FakeSolver):
            worker = ScreenWorker(detector=object(), auto_player=player)

        statuses = []
        overlays = []
        worker.status_updated.connect(lambda info: statuses.append(info["state"]))
        worker.overlay_updated.connect(lambda c, o, lines: overlays.append(lines))
        cfg = SolverConfig(
            running=True,
            auto_play=True,
            play_style="Max",
            multi_lines=1,
            max_depth=12,
        )
        worker._cfg = cfg
        worker.update_config(running=True, auto_play=True, max_depth=12)
        worker._config_dirty = False
        cfg = worker.get_config()

        start_placement = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR"
        after_e4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR"
        after_e5 = "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR"

        # 1) Starting position -> Auto plays e2e4 immediately.
        worker._evaluate_and_emit(self._make_det(start_placement), CORNERS, cfg)
        self.assertTrue(any("Auto: playing e2e4" in s for s in statuses), statuses)
        self.assertTrue(any("Auto: played e2e4" in s for s in statuses), statuses)
        self.assertEqual(len(backend.clicks()), 2)
        self.assertEqual(len(calls), 1)

        # 2) Same stale board detected again immediately: no second click, no re-analysis.
        worker._evaluate_and_emit(self._make_det(start_placement), CORNERS, cfg)
        self.assertEqual(len(backend.clicks()), 2)
        self.assertEqual(len(calls), 1)

        # 3) After retry window, one safe retry is allowed (2 clicks more).
        worker._auto_gate._last_attempt -= 2.0
        worker._evaluate_and_emit(self._make_det(start_placement), CORNERS, cfg)
        self.assertEqual(len(backend.clicks()), 4)
        self.assertEqual(len(calls), 1)

        # 4) Attempts exhausted -> never clicks the same stale move again.
        worker._auto_gate._last_attempt -= 2.0
        worker._evaluate_and_emit(self._make_det(start_placement), CORNERS, cfg)
        self.assertEqual(len(backend.clicks()), 4)
        self.assertTrue(any("not confirmed" in s for s in statuses), statuses)
        worker._evaluate_and_emit(self._make_det(start_placement), CORNERS, cfg)
        self.assertEqual(len(backend.clicks()), 4)

        # 5) Board now shows e4 -> opponent's turn -> waiting, never auto-plays Black.
        statuses.clear()
        worker._evaluate_and_emit(self._make_det(after_e4, last_mover="w"), CORNERS, cfg)
        self.assertEqual(len(backend.clicks()), 4)
        self.assertTrue(any(s.startswith("Waiting (Black's turn") for s in statuses), statuses)
        self.assertFalse(any("Auto:" in s for s in statuses), statuses)

        # 6) Opponent replies e5 -> our turn again -> auto plays Nf3 (new gate cycle).
        statuses.clear()
        worker._evaluate_and_emit(self._make_det(after_e5, last_mover="b"), CORNERS, cfg)
        self.assertTrue(any("Auto: playing g1f3" in s for s in statuses), statuses)
        self.assertEqual(len(backend.clicks()), 6)

        # 7) Toggling Auto Mode off prevents further clicks.
        worker.update_config(auto_play=False)
        cfg_off = worker.get_config()
        worker._auto_gate._last_attempt -= 2.0
        worker._evaluate_and_emit(self._make_det(after_e5, last_mover="b"), CORNERS, cfg_off)
        self.assertEqual(len(backend.clicks()), 6)

        worker._solver.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
