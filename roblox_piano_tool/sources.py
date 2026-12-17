"""Multi-source song loader: bundled catalog, BitMidi live search, GitHub repos, and custom store."""
import gzip
import html
import json
import re
import urllib.parse
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import List, Optional

import requests

from paths import asset_path, custom_songs_path, favorites_path
from sheet_parser import extract_sheet_metadata, midi_to_sheet_and_events


@dataclass
class SongEntry:
    title: str
    source: str
    bpm: int = 120
    transpose: int = 0
    difficulty: str = "Medium"
    sheet: str = ""
    midi_url: str = ""       # Used for BitMidi entries before download
    is_custom: bool = False
    id: str = ""


class MultiSourceLibrary:
    """Aggregates offline catalog, custom songs, BitMidi online, and GitHub repositories."""

    def __init__(self):
        self._session = requests.Session()
        self._session.headers.update({"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"})
        self.builtin_songs: List[SongEntry] = self._load_builtin_catalog()
        self.custom_songs: List[SongEntry] = self._load_custom_songs()
        self.favorites: set = self._load_favorites()

    def _load_favorites(self) -> set:
        p = favorites_path()
        if not p.exists():
            return set()
        try:
            return set(json.loads(p.read_text(encoding="utf-8")))
        except Exception:
            return set()

    def toggle_favorite(self, song_id: str) -> bool:
        if not song_id:
            return False
        if song_id in self.favorites:
            self.favorites.remove(song_id)
            fav = False
        else:
            self.favorites.add(song_id)
            fav = True
        favorites_path().write_text(json.dumps(sorted(self.favorites)), encoding="utf-8")
        return fav

    def is_favorite(self, song_id: str) -> bool:
        return song_id in self.favorites

    def _load_builtin_catalog(self) -> List[SongEntry]:
        p = asset_path("catalog.json.gz")
        if not p.exists():
            return []
        with gzip.open(p, "rt", encoding="utf-8") as f:
            raw = json.load(f)
        out: List[SongEntry] = []
        for idx, item in enumerate(raw):
            out.append(
                SongEntry(
                    title=item.get("title", f"Song {idx}"),
                    source=item.get("source", "Built-in"),
                    bpm=int(item.get("bpm", 120)),
                    transpose=int(item.get("transpose", 0)),
                    difficulty=item.get("difficulty", "Medium"),
                    sheet=item.get("sheet", ""),
                    is_custom=False,
                    id=f"builtin:{idx}",
                )
            )
        return out

    def _load_custom_songs(self) -> List[SongEntry]:
        p = custom_songs_path()
        if not p.exists():
            return []
        try:
            raw = json.loads(p.read_text(encoding="utf-8"))
            return [
                SongEntry(
                    title=it.get("title", "Untitled"),
                    source="Custom",
                    bpm=int(it.get("bpm", 120)),
                    transpose=int(it.get("transpose", 0)),
                    difficulty=it.get("difficulty", "Custom"),
                    sheet=it.get("sheet", ""),
                    is_custom=True,
                    id=it.get("id", f"custom:{i}"),
                )
                for i, it in enumerate(raw)
            ]
        except Exception:
            return []

    def _save_custom_songs(self) -> None:
        p = custom_songs_path()
        data = [asdict(s) for s in self.custom_songs]
        p.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")

    def save_custom_song(
        self, title: str, sheet: str, bpm: int = 120, transpose: int = 0, existing_id: str = ""
    ) -> SongEntry:
        title = title.strip() or "Untitled Custom Song"
        if existing_id:
            for s in self.custom_songs:
                if s.id == existing_id:
                    s.title = title
                    s.sheet = sheet
                    s.bpm = bpm
                    s.transpose = transpose
                    self._save_custom_songs()
                    return s

        new_id = f"custom:{len(self.custom_songs)}_{abs(hash(title)) % 100000}"
        entry = SongEntry(
            title=title,
            source="Custom",
            bpm=bpm,
            transpose=transpose,
            difficulty="Custom",
            sheet=sheet,
            is_custom=True,
            id=new_id,
        )
        self.custom_songs.insert(0, entry)
        self._save_custom_songs()
        return entry

    def delete_custom_song(self, song_id: str) -> bool:
        before = len(self.custom_songs)
        self.custom_songs = [s for s in self.custom_songs if s.id != song_id]
        if len(self.custom_songs) != before:
            self._save_custom_songs()
            return True
        return False

    def search_bitmidi(self, query: str, limit: int = 25) -> List[SongEntry]:
        """Search BitMidi's online MIDI catalog by song name."""
        q = query.strip()
        if not q:
            return []
        url = f"https://bitmidi.com/search?q={urllib.parse.quote(q)}"
        resp = self._session.get(url, timeout=10)
        resp.raise_for_status()
        # Extract song page links and optional title attributes
        matches = re.findall(
            r'<a[^>]+href=["\'](/[^"\']*-mid)["\'](?:[^>]*\btitle=["\']([^"\']+)["\'])?',
            resp.text,
            re.I,
        )
        seen = set()
        results: List[SongEntry] = []
        for href, raw_title in matches:
            if href in seen:
                continue
            seen.add(href)
            title = html.unescape(raw_title or "").strip()
            if title.lower().endswith(".mid"):
                title = title[:-4]
            if not title or title.lower() in ("download", "play"):
                title = href.strip("/").replace("-mid", "").replace("-", " ").title()
            results.append(
                SongEntry(
                    title=title,
                    source="BitMidi",
                    bpm=120,
                    transpose=0,
                    difficulty="MIDI",
                    midi_url="https://bitmidi.com" + href,
                    id=f"bitmidi:{href}",
                )
            )
            if len(results) >= limit:
                break
        return results

    def materialize_bitmidi_song(self, entry: SongEntry) -> Optional[bytes]:
        """Fetch a BitMidi song page, download its .mid, and populate entry.sheet."""
        if not entry.midi_url:
            return None
        page = self._session.get(entry.midi_url, timeout=10)
        page.raise_for_status()
        m = re.search(r'(/uploads/[^"\']+\.mid)', page.text, re.I)
        if not m:
            raise ValueError("Could not find .mid download link on BitMidi page")
        mid_url = "https://bitmidi.com" + m.group(1)
        mid_resp = self._session.get(mid_url, timeout=15)
        mid_resp.raise_for_status()
        parsed = midi_to_sheet_and_events(mid_resp.content, auto_transpose=True)
        entry.bpm = parsed.bpm
        entry.sheet = parsed.clean_sheet
        return mid_resp.content

    def fetch_github_sheets(self, repo_spec: str, limit: int = 80) -> List[SongEntry]:
        """Fetch .txt Virtual Piano sheets live from any public GitHub repo (owner/repo)."""
        repo = repo_spec.strip().strip("/")
        if repo.startswith("https://github.com/"):
            repo = repo[len("https://github.com/") :].strip("/")
        if "/" not in repo:
            raise ValueError("Use 'owner/repo' format (e.g. Flux-x/VirtualPiano-Auto-Player)")

        info = self._session.get(f"https://api.github.com/repos/{repo}", timeout=10).json()
        branch = info.get("default_branch", "main")
        tree = (
            self._session.get(
                f"https://api.github.com/repos/{repo}/git/trees/{branch}?recursive=1", timeout=12
            )
            .json()
            .get("tree", [])
        )
        txt_items = [
            t for t in tree if t.get("path", "").endswith(".txt") and "requirements" not in t["path"].lower()
        ][:limit]

        results: List[SongEntry] = []
        for t in txt_items:
            p = t["path"]
            raw_url = f"https://raw.githubusercontent.com/{repo}/{branch}/{urllib.parse.quote(p)}"
            r = self._session.get(raw_url, timeout=10)
            if r.status_code != 200:
                continue
            text = r.text.lstrip("\ufeff").strip()
            if not text:
                continue
            bpm, tr, diff = extract_sheet_metadata(text)
            title = html.unescape(Path(p).stem).strip()
            results.append(
                SongEntry(
                    title=title,
                    source=f"GH:{repo.split('/')[-1]}",
                    bpm=bpm,
                    transpose=tr,
                    difficulty=diff,
                    sheet=text,
                    id=f"gh:{repo}:{p}",
                )
            )
        return results

    def import_local_file(self, file_path: str) -> SongEntry:
        """Import a local .mid/.midi or .txt sheet file."""
        p = Path(file_path)
        if p.suffix.lower() in (".mid", ".midi"):
            parsed = midi_to_sheet_and_events(str(p), auto_transpose=True)
            return SongEntry(
                title=p.stem,
                source="Local MIDI",
                bpm=parsed.bpm,
                transpose=0,
                difficulty="MIDI",
                sheet=parsed.clean_sheet,
                id=f"local:{p}",
            )
        text = p.read_text(encoding="utf-8", errors="ignore").lstrip("\ufeff").strip()
        bpm, tr, diff = extract_sheet_metadata(text)
        return SongEntry(
            title=p.stem,
            source="Local TXT",
            bpm=bpm,
            transpose=tr,
            difficulty=diff,
            sheet=text,
            id=f"local:{p}",
        )
