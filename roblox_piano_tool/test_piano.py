"""Tests for keymap, sheet parser, MIDI converter, multi-source catalog, and GUI."""
import io
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import mido
from PyQt6.QtWidgets import QApplication

from app import PianoStudioWindow
from keymap import CHAR_TO_MIDI, KEYS_61, MIDI_TO_CHAR, char_to_vk_shift, transpose_char
from sheet_parser import midi_to_sheet_and_events, parse_vp_sheet
from sources import MultiSourceLibrary


def test_keymap():
    assert len(KEYS_61) == 61
    assert len(CHAR_TO_MIDI) == 61
    for ch in KEYS_61:
        vk_info = char_to_vk_shift(ch)
        assert vk_info is not None, f"Missing vk mapping for {ch}"
        assert transpose_char(ch, 0) == ch
    assert transpose_char("t", 12) == "s"  # C4 -> C5
    assert transpose_char("s", -12) == "t"  # C5 -> C4


def test_sheet_parser():
    sample = "; Tempo: 100\n; Transpose: -2\n[tYo] (sdf) | u - i"
    parsed = parse_vp_sheet(sample)
    assert parsed.bpm == 100
    assert parsed.transpose == -2
    assert len(parsed.events) == 4
    assert parsed.events[0].keys == "tYo" and not parsed.events[0].is_arpeggio
    assert parsed.events[1].keys == "sdf" and parsed.events[1].is_arpeggio
    assert parsed.events[2].keys == "u"
    assert parsed.events[3].keys == "i"


def test_midi_conversion():
    mid = mido.MidiFile(ticks_per_beat=480)
    tr = mido.MidiTrack()
    mid.tracks.append(tr)
    tr.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(120), time=0))
    # C4 + E4 + G4 chord
    tr.append(mido.Message("note_on", note=60, velocity=90, time=0))
    tr.append(mido.Message("note_on", note=64, velocity=90, time=0))
    tr.append(mido.Message("note_on", note=67, velocity=90, time=0))
    tr.append(mido.Message("note_on", note=72, velocity=90, time=480))
    buf = io.BytesIO()
    mid.save(file=buf)

    parsed = midi_to_sheet_and_events(buf.getvalue())
    assert parsed.bpm == 120
    assert len(parsed.events) == 2
    assert set(parsed.events[0].keys) == {"t", "u", "o"}
    assert parsed.events[1].keys == "s"
    assert "[tuo]" in parsed.clean_sheet


def test_library_and_ui():
    lib = MultiSourceLibrary()
    assert len(lib.builtin_songs) >= 500, f"Expected 500+ songs, got {len(lib.builtin_songs)}"

    # Test custom CRUD roundtrip
    c = lib.save_custom_song("__test_song__", "t y u i", bpm=110, transpose=1)
    assert any(s.id == c.id for s in lib.custom_songs)
    assert lib.delete_custom_song(c.id)

    # Test BitMidi live search
    bm = lib.search_bitmidi("fur elise", limit=5)
    assert len(bm) >= 1, "BitMidi search returned no results"

    # Test GUI instantiation + instant non-blocking Stop during rapid playback
    _app = QApplication([])
    win = PianoStudioWindow()
    assert win._song_list.count() >= 500
    win.player.output_mode = "Audio Preview"
    win.player.countdown_sec = 0
    import time
    t0 = time.perf_counter()
    win._on_play()
    time.sleep(0.05)
    win.player.stop()
    stop_ms = (time.perf_counter() - t0) * 1000
    assert not win.player.is_playing(), "Player still playing after stop()"
    assert stop_ms < 500, f"Stop took too long: {stop_ms:.1f}ms"
    win.close()


if __name__ == "__main__":
    test_keymap()
    test_sheet_parser()
    test_midi_conversion()
    test_library_and_ui()
    print("ALL PIANO TESTS PASSED")
