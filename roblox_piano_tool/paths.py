"""Path helpers for dev, frozen PyInstaller builds, and persistent user custom songs."""
import os
import sys
from pathlib import Path


def resource_root() -> Path:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return Path(sys._MEIPASS)
    return Path(__file__).resolve().parent


def asset_path(*parts: str) -> Path:
    return resource_root() / "assets" / Path(*parts)


def user_data_dir() -> Path:
    appdata = os.environ.get("APPDATA")
    base = Path(appdata) if appdata else Path.home()
    d = base / "RobloxPianoMultiTool"
    d.mkdir(parents=True, exist_ok=True)
    return d


def custom_songs_path() -> Path:
    return user_data_dir() / "custom_songs.json"


def favorites_path() -> Path:
    return user_data_dir() / "favorites.json"
