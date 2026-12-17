"""Standard 61-key Roblox / Virtual Piano QWERTY layout (MIDI 36 C2 .. MIDI 96 C7)."""
from typing import Dict, Iterable, Optional, Tuple

KEYS_61 = "1!2@34$5%6^78*9(0qQwWeErtTyYuiIoOpPasSdDfgGhHjJklLzZxcCvVbBnm"
MIDI_MIN = 36  # C2 -> '1'
MIDI_MAX = 96  # C7 -> 'm'

# Shifted digit/punctuation symbols back to their unshifted base key
SHIFTED_SYMBOL_TO_BASE: Dict[str, str] = {
    "!": "1",
    "@": "2",
    "$": "4",
    "%": "5",
    "^": "6",
    "*": "8",
    "(": "9",
}

CHAR_TO_MIDI: Dict[str, int] = {ch: MIDI_MIN + idx for idx, ch in enumerate(KEYS_61)}
MIDI_TO_CHAR: Dict[int, str] = {MIDI_MIN + idx: ch for idx, ch in enumerate(KEYS_61)}
VALID_KEY_SET = set(KEYS_61)

NOTE_NAMES = ("C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B")


def is_valid_key(ch: str) -> bool:
    return ch in VALID_KEY_SET


def char_to_vk_shift(ch: str) -> Optional[Tuple[int, bool]]:
    """Return (Win32 VK code, needs_shift) for a Virtual Piano key character."""
    if ch not in VALID_KEY_SET:
        return None
    if ch in SHIFTED_SYMBOL_TO_BASE:
        return ord(SHIFTED_SYMBOL_TO_BASE[ch]), True
    if "A" <= ch <= "Z":
        return ord(ch), True
    if "a" <= ch <= "z":
        return ord(ch.upper()), False
    if "0" <= ch <= "9":
        return ord(ch), False
    return None


def midi_to_note_name(midi_note: int) -> str:
    octave = (midi_note // 12) - 1
    return f"{NOTE_NAMES[midi_note % 12]}{octave}"


def clamp_midi_to_61(midi_note: int) -> int:
    """Fold out-of-range MIDI notes by octaves into C2..C7 (36..96)."""
    while midi_note < MIDI_MIN:
        midi_note += 12
    while midi_note > MIDI_MAX:
        midi_note -= 12
    return midi_note


def transpose_char(ch: str, semitones: int) -> str:
    """Transpose a Virtual Piano character by `semitones`, folding octaves into 61-key range."""
    if ch not in CHAR_TO_MIDI or semitones == 0:
        return ch
    note = clamp_midi_to_61(CHAR_TO_MIDI[ch] + semitones)
    return MIDI_TO_CHAR[note]


def best_midi_shift(notes: Iterable[int]) -> int:
    """Pick the octave/semitone shift that maximizes in-range notes in 36..96."""
    note_list = list(notes)
    if not note_list:
        return 0
    best_shift = 0
    best_score = -10**9
    for shift in range(-24, 25):
        in_range = sum(1 for n in note_list if MIDI_MIN <= (n + shift) <= MIDI_MAX)
        # Prefer octave shifts (multiple of 12) and smaller shifts on ties
        octave_bonus = 0.25 if shift % 12 == 0 else 0.0
        score = in_range + octave_bonus - abs(shift) * 0.01
        if score > best_score:
            best_score = score
            best_shift = shift
    return best_shift
