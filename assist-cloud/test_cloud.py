"""Tests for the Inkwork GitHub Actions assist-cloud layer: state policy, training, and self-play runner."""
import contextlib
import io
import json
import random
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CLOUD_DIR = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
if str(CLOUD_DIR) not in sys.path:
    sys.path.insert(0, str(CLOUD_DIR))

import play_matches  # noqa: E402
import state_manager  # noqa: E402
import train_engine  # noqa: E402
from self_engine import SelfEngine  # noqa: E402


def _make_tmpdir(prefix: str) -> Path:
    return Path(tempfile.mkdtemp(prefix=prefix))


class StateManagerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = _make_tmpdir("state_test_")
        self.addCleanup(shutil.rmtree, self.tmp, True)

    def test_defaults_and_quota_reset(self):
        today = state_manager.today_utc()
        state = state_manager.default_state("2000-01-01")
        self.assertTrue(state_manager.reset_daily_quota(state, date=today))
        self.assertEqual(state_manager.quota_remaining(state), 5)
        self.assertEqual(state_manager.next_game_index(state), 1)

        state_manager.record_game(state, {"result": "win", "opponent": "A", "color": "white", "moves": 20})
        state_manager.record_game(state, {"result": "loss", "opponent": "B", "color": "black", "moves": 30})
        self.assertEqual(state["quota"]["played"], 2)
        self.assertEqual(state["quota"]["wins"], 1)
        self.assertEqual(state["quota"]["losses"], 1)
        self.assertEqual(state_manager.quota_remaining(state), 3)

        self.assertFalse(state_manager.reset_daily_quota(state, date=today))
        self.assertTrue(state_manager.reset_daily_quota(state, date="2099-01-02"))
        q = state["quota"]
        self.assertEqual((q["played"], q["wins"], q["losses"], q["draws"], q["remaining"]), (0, 0, 0, 0, 5))
        self.assertFalse(q["forced_loss_done"])

    def test_forced_loss_policy(self):
        state = state_manager.default_state("2026-01-01")
        state_manager.reset_daily_quota(state, date="2026-01-01")
        self.assertFalse(state_manager.should_force_loss(state, 1))
        self.assertTrue(state_manager.should_force_loss(state, 2))
        state_manager.record_game(state, {"result": "win", "opponent": "A", "color": "white", "moves": 12})
        self.assertTrue(state_manager.should_force_loss(state, 2))
        state_manager.record_game(state, {"result": "loss", "opponent": "B", "color": "black", "moves": 8, "forced_loss": True})
        self.assertTrue(state["quota"]["forced_loss_done"])
        self.assertFalse(state_manager.should_force_loss(state, 3))

    def test_roundtrip_atomic_writes_and_data_js(self):
        state = state_manager.default_state()
        profile = state_manager.default_profile()
        training = state_manager.default_training()
        state_manager.save_state(state, self.tmp)
        state_manager.save_profile(profile, self.tmp)
        state_manager.save_training(training, self.tmp)
        pub = state_manager.publish(self.tmp, commit=False, push=False, quiet=True)
        self.assertFalse(pub["committed"])
        data_js = (self.tmp / "data.js").read_text(encoding="utf-8")
        self.assertIn("window.BOARD_ASSIST_DATA =", data_js)


class TrainEngineTests(unittest.TestCase):
    def setUp(self):
        self.tmp = _make_tmpdir("train_test_")
        self.addCleanup(shutil.rmtree, self.tmp, True)

    def test_train_dry_run_writes_nothing(self):
        summary = train_engine.train(
            games=1, seed=3, depth=1, movetime_ms=20, max_plies=8,
            data_dir=self.tmp, save=False, commit=False, quiet=True,
        )
        self.assertFalse(summary["saved"])
        self.assertEqual(list(self.tmp.iterdir()), [])
        self.assertEqual(summary["games"], 1)

    def test_train_writes_profile_training_state_and_data_js(self):
        base_profile = state_manager.load_profile()
        base_selfplay = int((base_profile.get("metrics") or {}).get("selfplay_games") or 0)
        state_manager.save_profile(base_profile, self.tmp)
        state_manager.save_training(state_manager.default_training(), self.tmp)
        state_manager.save_state(state_manager.default_state(), self.tmp)

        s1 = train_engine.train(
            games=2, seed=11, depth=1, movetime_ms=20, max_plies=10,
            data_dir=self.tmp, save=True, commit=False, quiet=True,
        )
        self.assertTrue(s1["saved"])
        self.assertEqual(sorted(p.name for p in self.tmp.iterdir()), ["data.js", "engine_profile.json", "state.json", "training.json"])
        prof = state_manager.load_profile(self.tmp)
        train = state_manager.load_training(self.tmp)
        state = state_manager.load_state(self.tmp)
        self.assertEqual(prof["generation"], s1["generation"])
        self.assertEqual(prof["metrics"]["selfplay_games"], base_selfplay + 2)
        self.assertEqual(train["sessions"], 1)
        self.assertEqual(train["total_selfplay_games"], 2)
        self.assertEqual(state["engine"]["generation"], s1["generation"])


class PlayMatchesTests(unittest.TestCase):
    def setUp(self):
        self.tmp = _make_tmpdir("play_test_")
        self.addCleanup(shutil.rmtree, self.tmp, True)

    def test_full_day_quota_and_forced_loss(self):
        summary = play_matches.run_matches(
            games=5, dry_run=False, save=True, data_dir=self.tmp,
            commit=False, push=False, seed=42, depth=1, movetime_ms=20, max_plies=10, quiet=True,
        )
        self.assertEqual(summary["games_played"], 5)
        self.assertEqual(summary["remaining"], 0)
        self.assertTrue(summary["saved"])
        self.assertEqual(summary["results"][1]["result"], "loss")
        self.assertTrue(summary["results"][1]["forced_loss"])

        # Same day: 0 games remaining
        second = play_matches.run_matches(
            games=5, dry_run=False, save=True, data_dir=self.tmp,
            commit=False, push=False, seed=42, depth=1, movetime_ms=20, max_plies=10, quiet=True,
        )
        self.assertEqual(second["games_played"], 0)
        self.assertEqual(second["remaining"], 0)

    def test_cli_dry_run(self):
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc = play_matches.main(["--games", "2", "--dry-run", "--data-dir", str(self.tmp), "--depth", "1", "--movetime-ms", "20", "--max-plies", "8", "--quiet"])
        self.assertEqual(rc, 0)
        out = json.loads(buf.getvalue().strip())
        self.assertEqual(out["games_played"], 2)
        self.assertFalse(out["saved"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
