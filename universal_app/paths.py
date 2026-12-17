"""Resource path resolution for development and PyInstaller frozen builds."""
import os
import sys
from pathlib import Path


def resource_root() -> Path:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return Path(sys._MEIPASS)
    return Path(__file__).resolve().parent


def asset_path(*parts: str) -> Path:
    return resource_root() / "assets" / Path(*parts)


def model_path(filename: str) -> Path:
    return asset_path("models", filename)


def site_path(*parts: str) -> Path:
    """Return the Board Assistant website directory (prefers inkwork/assist, falls back to site/)."""
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        meipass = Path(sys._MEIPASS)
        for folder in ("assist", "site"):
            cand = meipass / folder
            if cand.is_dir():
                return cand.joinpath(*parts)
        return meipass.joinpath("assist", *parts)

    sibling_assist = Path(__file__).resolve().parent.parent / "assist"
    if sibling_assist.is_dir():
        return sibling_assist.joinpath(*parts)
    inkwork_assist = Path.home() / "Desktop" / "inkwork" / "assist"
    if inkwork_assist.is_dir():
        return inkwork_assist.joinpath(*parts)
    repo_site = Path(__file__).resolve().parent.parent / "site"
    if repo_site.is_dir():
        return repo_site.joinpath(*parts)
    return sibling_assist.joinpath(*parts)


def profile_path() -> Path:
    """Trained Aurelia Self Engine profile; overridable with BOARD_ASSIST_PROFILE."""
    env = os.environ.get("BOARD_ASSIST_PROFILE")
    if env:
        return Path(env)
    return site_path("data", "engine_profile.json")
