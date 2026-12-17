"""Parser for Virtual Piano text sheets and Standard MIDI (.mid) files."""
import io
import json
import re
from dataclasses import dataclass
from typing import List, Optional, Tuple, Union

import mido

from keymap import (
    MIDI_TO_CHAR,
    VALID_KEY_SET,
    best_midi_shift,
    clamp_midi_to_61,
)


@dataclass
class NoteEvent:
    time_sec: float
    keys: str                 # One or more characters from KEYS_61
    is_arpeggio: bool = False # True for (...) rolled chords
    span_start: int = 0       # Character offset in sheet text
    span_end: int = 0


@dataclass
class ParsedSheet:
    events: List[NoteEvent]
    bpm: int
    transpose: int
    duration_sec: float
    clean_sheet: str


def extract_sheet_metadata(text: str) -> Tuple[int, int, str]:
    """Extract (bpm, transpose, difficulty) from sheet header comments."""
    bpm = 120
    transpose = 0
    difficulty = "Medium"

    m_meta = re.search(r"^#META\s+(\{.*\})", text, re.M)
    if m_meta:
        try:
            mj = json.loads(m_meta.group(1))
            bpm = max(30, min(320, int(mj.get("bpm", bpm))))
        except Exception:
            pass

    m_t = re.search(r"^\s*[;#/]*\s*Tempo\s*:\s*(\d+)", text, re.M | re.I)
    if m_t:
        bpm = max(30, min(320, int(m_t.group(1))))

    m_tr = re.search(r"^\s*[;#/]*\s*Transpose\s*:\s*(-?\d+)", text, re.M | re.I)
    if m_tr:
        transpose = max(-24, min(24, int(m_tr.group(1))))

    m_df = re.search(r"^\s*[;#/]*\s*Difficulty\s*:\s*(.+)", text, re.M | re.I)
    if m_df:
        difficulty = m_df.group(1).strip()[:28]

    return bpm, transpose, difficulty


def parse_vp_sheet(text: str, bpm_override: Optional[int] = None) -> ParsedSheet:
    """Parse a Roblox / Virtual Piano sheet into timed NoteEvents."""
    meta_bpm, meta_tr, _ = extract_sheet_metadata(text)
    bpm = bpm_override if (bpm_override and bpm_override > 0) else meta_bpm

    # Base step duration: 1 quarter beat / 2 = eighth-note flow (~0.25s at 120 BPM)
    step = 60.0 / (max(30, bpm) * 2.0)

    events: List[NoteEvent] = []
    t = 0.0
    i = 0
    n = len(text)

    while i < n:
        line_start = i
        # Skip metadata / comment lines
        if text[i] in (";", "#") or text[i : i + 2] == "//":
            nl = text.find("\n", i)
            i = n if nl == -1 else nl + 1
            continue

        ch = text[i]

        # Skip inline tempo directives like ~accel.~: or ~rit.~:
        if ch == "~":
            end_tilde = text.find("~", i + 1)
            if end_tilde != -1 and end_tilde - i < 24:
                i = end_tilde + 1
                if i < n and text[i] == ":":
                    i += 1
                continue

        # Simultaneous chord [...]
        if ch == "[":
            close = text.find("]", i + 1)
            if close != -1:
                chord_chars = "".join(c for c in text[i + 1 : close] if c in VALID_KEY_SET)
                if chord_chars:
                    events.append(NoteEvent(t, chord_chars, False, i, close + 1))
                    t += step
                i = close + 1
                continue

        # Rolled arpeggio / grace group (...) or {...}
        if ch in ("(", "{"):
            closer = ")" if ch == "(" else "}"
            close = text.find(closer, i + 1)
            if close != -1:
                grp = "".join(c for c in text[i + 1 : close] if c in VALID_KEY_SET)
                if grp:
                    events.append(NoteEvent(t, grp, True, i, close + 1))
                    t += step * max(1.0, len(grp) * 0.35)
                i = close + 1
                continue

        if ch in VALID_KEY_SET:
            events.append(NoteEvent(t, ch, False, i, i + 1))
            t += step
            i += 1
            continue

        # Timing & spacing markers
        if ch == "|":
            t += step * 1.15
        elif ch in ("-", "_"):
            t += step * 0.65
        elif ch == ".":
            t += step * 0.50
        elif ch == " ":
            t += step * 0.70
        elif ch == "\n":
            # Only add breath pause if previous event isn't right at t
            if events and t - events[-1].time_sec < step * 1.1:
                t += step * 0.60
        i += 1
        if i == line_start:
            i += 1

    # Normalize start time to 0
    if events:
        t0 = events[0].time_sec
        for ev in events:
            ev.time_sec -= t0
        dur = events[-1].time_sec + step
    else:
        dur = 0.0

    return ParsedSheet(
        events=events,
        bpm=bpm,
        transpose=meta_tr,
        duration_sec=dur,
        clean_sheet=text,
    )


def midi_to_sheet_and_events(
    source: Union[str, bytes, io.BytesIO], auto_transpose: bool = True
) -> ParsedSheet:
    """Convert a Standard MIDI file into timed NoteEvents and formatted VP sheet text."""
    if isinstance(source, (bytes, bytearray)):
        mid = mido.MidiFile(file=io.BytesIO(source))
    elif isinstance(source, io.BytesIO):
        mid = mido.MidiFile(file=source)
    else:
        mid = mido.MidiFile(filename=source)

    ticks_per_beat = mid.ticks_per_beat or 480
    # Collect absolute-tick events across non-drum tracks
    raw_msgs = []
    for track in mid.tracks:
        abs_tick = 0
        for msg in track:
            abs_tick += msg.time
            if msg.type == "set_tempo":
                raw_msgs.append((abs_tick, 0, msg))
            elif msg.type == "note_on" and msg.velocity > 0 and getattr(msg, "channel", 0) != 9:
                raw_msgs.append((abs_tick, 1, msg))

    raw_msgs.sort(key=lambda x: (x[0], x[1]))
    shift = best_midi_shift(m[2].note for m in raw_msgs if m[1] == 1) if auto_transpose else 0

    # Walk sorted ticks to compute exact timestamps
    tempo = 500000  # 120 BPM default
    first_bpm = 120
    saw_tempo = False
    last_tick = 0
    cur_sec = 0.0
    timed_notes: List[Tuple[float, str]] = []

    for abs_tick, kind, msg in raw_msgs:
        dt_ticks = abs_tick - last_tick
        if dt_ticks > 0:
            cur_sec += mido.tick2second(dt_ticks, ticks_per_beat, tempo)
            last_tick = abs_tick
        if kind == 0:
            tempo = msg.tempo
            if not saw_tempo:
                first_bpm = max(30, min(320, round(mido.tempo2bpm(tempo))))
                saw_tempo = True
        else:
            note = clamp_midi_to_61(msg.note + shift)
            ch = MIDI_TO_CHAR[note]
            timed_notes.append((cur_sec, ch))

    if not timed_notes:
        return ParsedSheet(events=[], bpm=first_bpm, transpose=0, duration_sec=0.0, clean_sheet="")

    # Group simultaneous notes within 22ms into chords and render a readable VP sheet
    t0 = timed_notes[0][0]
    grouped: List[Tuple[float, str]] = []
    for ts, ch in timed_notes:
        rel = ts - t0
        if grouped and abs(rel - grouped[-1][0]) <= 0.022:
            if ch not in grouped[-1][1]:
                grouped[-1] = (grouped[-1][0], grouped[-1][1] + ch)
        else:
            grouped.append((rel, ch))

    # Build readable Virtual Piano sheet text with exact span tracking
    parts: List[str] = [f"; Tempo: {first_bpm}\n; Converted from MIDI (Auto-Shift: {shift:+d})\n\n"]
    pos = len(parts[0])
    events: List[NoteEvent] = []
    bar_count = 0

    for idx, (rel_t, keys) in enumerate(grouped):
        if idx > 0:
            gap = rel_t - grouped[idx - 1][0]
            if gap > 0.65:
                sep = " | \n" if bar_count >= 10 else " | "
                if sep.endswith("\n"):
                    bar_count = 0
            elif gap > 0.28:
                sep = " "
            else:
                sep = ""
            parts.append(sep)
            pos += len(sep)

        token = f"[{keys}]" if len(keys) > 1 else keys
        parts.append(token)
        events.append(NoteEvent(rel_t, keys, False, pos, pos + len(token)))
        pos += len(token)
        bar_count += 1
        if bar_count >= 18:
            parts.append("\n")
            pos += 1
            bar_count = 0

    sheet_text = "".join(parts)
    dur = grouped[-1][0] + 0.5
    return ParsedSheet(
        events=events,
        bpm=first_bpm,
        transpose=0,
        duration_sec=dur,
        clean_sheet=sheet_text,
    )
