"""State, profile and training persistence for the Universal Board Assist GitHub runner.

All website data lives in ``assist/data/`` as plain JSON:

* ``state.json``          - daily quota, live match telemetry, recent games
* ``engine_profile.json`` - trained Aurelia Self Engine weights, style calibration, opening book
* ``training.json``       - aggregate training metrics and history
* ``data.js``             - offline bundle (``window.BOARD_ASSIST_DATA``) rebuilt from the JSON files
"""
import json
import os
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Iterable, List, Optional

ROOT = Path(__file__).resolve().parent.parent
SITE_DIR = ROOT / "assist"
DEFAULT_DATA_DIR = SITE_DIR / "data"

DAILY_LIMIT = 5
FORCED_LOSS_INDEX = 2
START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
ENGINE_NAME = "Aurelia Self Engine"
ENGINE_VERSION = "1.0.0"
DEFAULT_WEIGHTS = {
    "material": 1.0,
    "pst": 1.0,
    "mobility": 1.0,
    "king_safety": 1.0,
    "pawn_structure": 1.0,
    "passed_pawns": 1.0,
    "bishop_pair": 1.0,
    "tempo": 1.0,
}
DEFAULT_STYLE = {
    "human_accuracy": 79,
    "human_slip_rate": 0.22,
    "max_inaccuracy_pawns": 0.85,
    "think_min_ms": 700,
    "think_max_ms": 2600,
    "book_temperature": 1.0,
}


def now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def today_utc() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def data_root(data_dir: Optional[Path] = None) -> Path:
    return Path(data_dir) if data_dir is not None else DEFAULT_DATA_DIR


def _repo_root_for(data_dir: Optional[Path]) -> Path:
    return data_root(data_dir).resolve().parent.parent


def _atomic_write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(text, encoding="utf-8", newline="\n")
    os.replace(tmp, path)


def _load_json(path: Path, default_factory):
    if not path.exists():
        return default_factory()
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default_factory()
    return raw if isinstance(raw, dict) else default_factory()


def _dump(data: dict) -> str:
    return json.dumps(data, indent=2, ensure_ascii=False) + "\n"


# ---------------------------------------------------------------------------
# Defaults
# ---------------------------------------------------------------------------
def default_state(today: Optional[str] = None) -> dict:
    today = today or today_utc()
    return {
        "updated_at": now_iso(),
        "account": {"username": "", "connected": False, "source": "not-connected"},
        "engine": {
            "name": ENGINE_NAME,
            "version": ENGINE_VERSION,
            "generation": 1,
            "trained_games": 0,
            "profile_version": 1,
            "last_trained_at": None,
        },
        "quota": {
            "date": today,
            "daily_limit": DAILY_LIMIT,
            "played": 0,
            "wins": 0,
            "losses": 0,
            "draws": 0,
            "remaining": DAILY_LIMIT,
            "forced_loss_index": FORCED_LOSS_INDEX,
            "forced_loss_done": False,
        },
        "live": {
            "active": False,
            "status": "idle",
            "game_index": 0,
            "opponent": "",
            "color": "",
            "moves": [],
            "fen": START_FEN,
            "last_move": "",
            "preview_arrows": [],
            "lines": [],
            "eval": "-",
            "depth": 0,
            "message": "Waiting for the next cloud match.",
            "forced_loss": False,
            "updated_at": None,
        },
        "recent_games": [],
        "history": [],
    }


def default_profile() -> dict:
    stamp = now_iso()
    return {
        "version": 1,
        "engine": ENGINE_NAME,
        "engine_version": ENGINE_VERSION,
        "generation": 1,
        "created_at": stamp,
        "updated_at": stamp,
        "weights": dict(DEFAULT_WEIGHTS),
        "style": dict(DEFAULT_STYLE),
        "openings": [],
        "metrics": {
            "selfplay_games": 0,
            "tactical_score": 0.0,
            "fitness": 0.0,
            "generation": 1,
            "history": [],
        },
    }


def default_training() -> dict:
    return {
        "engine": ENGINE_NAME,
        "version": 1,
        "sessions": 0,
        "total_selfplay_games": 0,
        "total_tactical_tests": 0,
        "best_fitness": 0.0,
        "best_generation": 1,
        "last_trained_at": None,
        "history": [],
        "opening_stats": {},
    }


def _ensure_state(state: dict, today: Optional[str] = None) -> dict:
    base = default_state(today)
    if not isinstance(state, dict):
        return base
    out = dict(base)
    out.update(state)
    for key in ("account", "engine", "quota", "live"):
        merged = dict(base[key])
        if isinstance(state.get(key), dict):
            merged.update(state[key])
        out[key] = merged
    if not isinstance(out.get("recent_games"), list):
        out["recent_games"] = []
    if not isinstance(out.get("history"), list):
        out["history"] = []
    return out


def _ensure_profile(profile: dict) -> dict:
    base = default_profile()
    if not isinstance(profile, dict):
        return base
    out = dict(base)
    out.update(profile)
    out["weights"] = {**DEFAULT_WEIGHTS, **(profile.get("weights") or {})}
    out["style"] = {**DEFAULT_STYLE, **(profile.get("style") or {})}
    metrics = dict(base["metrics"])
    if isinstance(profile.get("metrics"), dict):
        metrics.update(profile["metrics"])
    if not isinstance(metrics.get("history"), list):
        metrics["history"] = []
    out["metrics"] = metrics
    if not isinstance(out.get("openings"), list):
        out["openings"] = []
    return out


def _ensure_training(training: dict) -> dict:
    base = default_training()
    if not isinstance(training, dict):
        return base
    out = dict(base)
    out.update(training)
    if not isinstance(out.get("history"), list):
        out["history"] = []
    if not isinstance(out.get("opening_stats"), dict):
        out["opening_stats"] = {}
    return out


# ---------------------------------------------------------------------------
# Load / save
# ---------------------------------------------------------------------------
def load_state(data_dir: Optional[Path] = None) -> dict:
    root = data_root(data_dir)
    return _ensure_state(_load_json(root / "state.json", default_state))


def save_state(state: dict, data_dir: Optional[Path] = None) -> Path:
    path = data_root(data_dir) / "state.json"
    _atomic_write(path, _dump(_ensure_state(state)))
    return path


def load_profile(data_dir: Optional[Path] = None) -> dict:
    root = data_root(data_dir)
    return _ensure_profile(_load_json(root / "engine_profile.json", default_profile))


def save_profile(profile: dict, data_dir: Optional[Path] = None) -> Path:
    path = data_root(data_dir) / "engine_profile.json"
    _atomic_write(path, _dump(_ensure_profile(profile)))
    return path


def load_training(data_dir: Optional[Path] = None) -> dict:
    root = data_root(data_dir)
    return _ensure_training(_load_json(root / "training.json", default_training))


def save_training(training: dict, data_dir: Optional[Path] = None) -> Path:
    path = data_root(data_dir) / "training.json"
    _atomic_write(path, _dump(_ensure_training(training)))
    return path


def write_data_js(data_dir: Optional[Path] = None) -> Path:
    """Rebuild the offline ``data.js`` bundle from the three JSON data files."""
    root = data_root(data_dir)
    bundle = {
        "state": load_state(root),
        "profile": load_profile(root),
        "training": load_training(root),
    }
    body = (
        "/* Auto-generated offline bundle. Do not edit by hand; cloud/state_manager.py rewrites this file. */\n"
        "window.BOARD_ASSIST_DATA = " + json.dumps(bundle, indent=2, ensure_ascii=False) + ";\n"
    )
    path = root / "data.js"
    _atomic_write(path, body)
    return path


# ---------------------------------------------------------------------------
# Quota & policy
# ---------------------------------------------------------------------------
def reset_daily_quota(
    state: dict,
    date: Optional[str] = None,
    daily_limit: int = DAILY_LIMIT,
    forced_loss_index: Optional[int] = None,
) -> bool:
    """Reset quota counters when the UTC date changes (or on first run of a day).

    Returns True when a new day was started. Same-day runs keep all counters,
    including ``forced_loss_done``, so quota and the forced-loss policy survive
    multiple workflow runs within one day.
    """
    date = date or today_utc()
    quota = state.setdefault("quota", {})
    quota.setdefault("daily_limit", daily_limit)
    quota.setdefault("forced_loss_index", forced_loss_index or FORCED_LOSS_INDEX)
    quota.setdefault("forced_loss_done", False)
    is_new_day = quota.get("date") != date
    if is_new_day:
        quota["date"] = date
        quota["daily_limit"] = int(daily_limit)
        quota["played"] = 0
        quota["wins"] = 0
        quota["losses"] = 0
        quota["draws"] = 0
        quota["forced_loss_done"] = False
        if forced_loss_index is not None:
            quota["forced_loss_index"] = int(forced_loss_index)
        quota["remaining"] = int(quota["daily_limit"])
        state["recent_games"] = []
        # A fresh day has no live game yet.
        live = state.setdefault("live", {})
        if live.get("active"):
            live["active"] = False
            live["status"] = "idle"
            live["message"] = "Waiting for the next cloud match."
    if forced_loss_index is not None:
        quota["forced_loss_index"] = int(forced_loss_index)
    quota["remaining"] = max(0, int(quota.get("daily_limit", daily_limit)) - int(quota.get("played", 0)))
    if is_new_day:
        state["updated_at"] = now_iso()
    return is_new_day


def quota_remaining(state: dict) -> int:
    quota = state.get("quota") or {}
    limit = int(quota.get("daily_limit", DAILY_LIMIT) or DAILY_LIMIT)
    played = int(quota.get("played", 0) or 0)
    return max(0, limit - played)


def next_game_index(state: dict) -> int:
    return int((state.get("quota") or {}).get("played", 0) or 0) + 1


def should_force_loss(state: dict, game_index: Optional[int] = None) -> bool:
    """Forced-loss policy: the configured index and every later game is forced until
    one forced loss is actually recorded. Natural losses never satisfy the policy."""
    quota = state.get("quota") or {}
    if quota.get("forced_loss_done"):
        return False
    index = int(game_index if game_index is not None else next_game_index(state))
    forced_index = int(quota.get("forced_loss_index", FORCED_LOSS_INDEX) or FORCED_LOSS_INDEX)
    return index >= forced_index


def _normalise_result(result: str) -> str:
    r = str(result or "").strip().lower()
    if r in ("win", "w", "won"):
        return "win"
    if r in ("loss", "l", "lost", "resigned"):
        return "loss"
    return "draw"


def record_game(state: dict, record: dict) -> dict:
    """Record a completed game, update quota counters and the forced-loss flag."""
    today = record.get("date") or today_utc()
    quota = state.setdefault("quota", default_state(today)["quota"])
    if quota.get("date") != today:
        # Safety net: a result from a previous day must not corrupt today's quota.
        reset_daily_quota(state, today)
    result = _normalise_result(record.get("result"))
    entry = dict(record)
    entry["result"] = result
    entry["date"] = today
    entry.setdefault("finished_at", now_iso())
    entry["game_index"] = int(entry.get("game_index", entry.get("index", quota.get("played", 0) + 1)))
    entry["index"] = entry["game_index"]
    entry["forced_loss"] = bool(entry.get("forced_loss", False))
    entry["engine"] = entry.get("engine") or ENGINE_NAME
    if entry.get("reason") is None:
        entry["reason"] = "forced-loss" if entry["forced_loss"] else "engine"

    quota["played"] = int(quota.get("played", 0)) + 1
    if result == "win":
        quota["wins"] = int(quota.get("wins", 0)) + 1
    elif result == "loss":
        quota["losses"] = int(quota.get("losses", 0)) + 1
    else:
        quota["draws"] = int(quota.get("draws", 0)) + 1
    limit = int(quota.get("daily_limit", DAILY_LIMIT) or DAILY_LIMIT)
    quota["remaining"] = max(0, limit - quota["played"])
    if entry["forced_loss"] and result == "loss":
        quota["forced_loss_done"] = True

    state.setdefault("recent_games", []).insert(0, entry)
    state["recent_games"] = state["recent_games"][:20]
    state.setdefault("history", []).append(entry)
    state["history"] = state["history"][-200:]
    state["updated_at"] = now_iso()
    return entry


def set_live(state: dict, **fields) -> dict:
    live = state.setdefault("live", default_state()["live"])
    live.update(fields)
    live["updated_at"] = fields.get("updated_at") or now_iso()
    state["updated_at"] = live["updated_at"]
    return live


def clear_live(state: dict, message: str = "Waiting for the next cloud match.") -> dict:
    return set_live(
        state,
        active=False,
        status="idle",
        opponent="",
        color="",
        moves=[],
        preview_arrows=[],
        lines=[],
        last_move="",
        eval="-",
        depth=0,
        forced_loss=False,
        message=message,
    )


def sync_engine_metadata(state: dict, profile: dict, training: Optional[dict] = None) -> None:
    engine = state.setdefault("engine", default_state()["engine"])
    engine["name"] = profile.get("engine") or ENGINE_NAME
    engine["version"] = profile.get("engine_version") or ENGINE_VERSION
    engine["generation"] = int(profile.get("generation") or 1)
    engine["profile_version"] = int(profile.get("version") or 1)
    metrics = profile.get("metrics") or {}
    trained = int(metrics.get("selfplay_games") or 0)
    if training is not None:
        trained = max(trained, int(training.get("total_selfplay_games") or 0))
    engine["trained_games"] = trained
    engine["last_trained_at"] = profile.get("updated_at") or (training or {}).get("last_trained_at")


# ---------------------------------------------------------------------------
# Git publishing
# ---------------------------------------------------------------------------
def _run_git(args: Iterable[str], cwd: Path, check: bool = False) -> subprocess.CompletedProcess:
    try:
        return subprocess.run(
            ["git", *args], cwd=str(cwd), capture_output=True, text=True, timeout=90, check=check
        )
    except Exception as exc:  # git missing, timeout, ...
        return subprocess.CompletedProcess(["git", *args], 1, "", str(exc))


def is_git_repo(cwd: Path) -> bool:
    res = _run_git(["rev-parse", "--is-inside-work-tree"], cwd)
    return res.returncode == 0 and res.stdout.strip() == "true"


def git_commit_and_push(
    paths: Iterable[str],
    message: str,
    push: bool = True,
    cwd: Optional[Path] = None,
    quiet: bool = False,
) -> bool:
    """Commit the given repo-relative paths and push when a remote is configured.

    Never raises: cloud jobs should keep running even when git publishing is
    unavailable (e.g. local dry runs or detached checkouts).
    """
    if os.environ.get("CLOUD_NO_GIT", "").strip() in ("1", "true", "yes"):
        return False
    cwd = Path(cwd) if cwd is not None else ROOT
    if not is_git_repo(cwd):
        if not quiet:
            print(f"[git] {cwd} is not a git repository; skipping commit.")
        return False
    path_list = [str(p).replace("\\", "/") for p in paths]
    existing = [p for p in path_list if (cwd / p).exists()]
    if not existing:
        return False
    add = _run_git(["add", "--", *existing], cwd)
    if add.returncode != 0:
        if not quiet:
            print("[git] add failed:", (add.stderr or add.stdout).strip()[:200])
        return False
    diff = _run_git(["diff", "--cached", "--quiet", "--", *existing], cwd)
    if diff.returncode == 0:
        if not quiet:
            print("[git] no data changes to commit.")
        return False
    name = _run_git(["config", "user.name"], cwd).stdout.strip()
    if not name:
        _run_git(["config", "user.name", "Aurelia Cloud Bot"], cwd)
    email = _run_git(["config", "user.email"], cwd).stdout.strip()
    if not email:
        _run_git(["config", "user.email", "aurelia-cloud@users.noreply.github.com"], cwd)
    commit = _run_git(["commit", "-m", message], cwd)
    if commit.returncode != 0:
        if not quiet:
            print("[git] commit failed:", (commit.stderr or commit.stdout).strip()[:240])
        return False
    if not quiet:
        print("[git] committed:", message)
    if not push:
        return True
    pushed = _run_git(["push"], cwd)
    if pushed.returncode != 0:
        # Another workflow may have committed meanwhile: rebase once and retry.
        _run_git(["pull", "--rebase", "--autostash"], cwd)
        pushed = _run_git(["push"], cwd)
    if pushed.returncode != 0 and not quiet:
        print("[git] push skipped/failed:", (pushed.stderr or pushed.stdout).strip()[:240])
    return pushed.returncode == 0


def publish(
    data_dir: Optional[Path] = None,
    message: Optional[str] = None,
    push: bool = True,
    commit: bool = True,
    quiet: bool = False,
) -> dict:
    """Rewrite ``data.js`` and commit/push the data files when in a git repo."""
    root = data_root(data_dir)
    write_data_js(root)
    result = {"data_js": str(root / "data.js"), "committed": False, "pushed": False}
    if commit:
        repo_root = _repo_root_for(root)
        rel = [str((root / name).resolve().relative_to(repo_root.resolve())).replace("\\", "/")
               for name in ("state.json", "engine_profile.json", "training.json", "data.js")
               if (root / name).exists()]
        # Only attempt git when the data directory is inside the repo root.
        try:
            result["committed"] = git_commit_and_push(
                rel, message or "chore(cloud): update site data", push=push, cwd=repo_root, quiet=quiet
            )
            result["pushed"] = bool(result["committed"] and push)
        except ValueError:
            result["committed"] = False
    return result


__all__ = [
    "ROOT", "SITE_DIR", "DEFAULT_DATA_DIR", "DAILY_LIMIT", "FORCED_LOSS_INDEX", "START_FEN",
    "ENGINE_NAME", "ENGINE_VERSION", "DEFAULT_WEIGHTS", "DEFAULT_STYLE",
    "now_iso", "today_utc", "data_root", "default_state", "default_profile", "default_training",
    "load_state", "save_state", "load_profile", "save_profile", "load_training", "save_training",
    "write_data_js", "reset_daily_quota", "quota_remaining", "next_game_index", "should_force_loss",
    "record_game", "set_live", "clear_live", "sync_engine_metadata",
    "is_git_repo", "git_commit_and_push", "publish",
]
