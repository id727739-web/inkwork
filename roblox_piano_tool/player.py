"""Windows SendInput scancode keyboard driver, local MIDI synth preview, and playback thread."""
import ctypes
import random
import threading
import time
from ctypes import wintypes
from typing import List, Optional, Set, Tuple

from PyQt6.QtCore import QObject, pyqtSignal

from keymap import CHAR_TO_MIDI, char_to_vk_shift, transpose_char
from sheet_parser import NoteEvent

user32 = ctypes.WinDLL("user32", use_last_error=True)
winmm = ctypes.WinDLL("winmm", use_last_error=False)

INPUT_KEYBOARD = 1
KEYEVENTF_KEYUP = 0x0002
KEYEVENTF_SCANCODE = 0x0008
MAPVK_VK_TO_VSC = 0
VK_LSHIFT = 0xA0
VK_SPACE = 0x20
VK_F7 = 0x76
ULONG_PTR = ctypes.c_size_t


class MOUSEINPUT(ctypes.Structure):
    _fields_ = (
        ("dx", wintypes.LONG),
        ("dy", wintypes.LONG),
        ("mouseData", wintypes.DWORD),
        ("dwFlags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ULONG_PTR),
    )


class KEYBDINPUT(ctypes.Structure):
    _fields_ = (
        ("wVk", wintypes.WORD),
        ("wScan", wintypes.WORD),
        ("dwFlags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ULONG_PTR),
    )


class HARDWAREINPUT(ctypes.Structure):
    _fields_ = (
        ("uMsg", wintypes.DWORD),
        ("wParamL", wintypes.WORD),
        ("wParamH", wintypes.WORD),
    )


class INPUT(ctypes.Structure):
    class _INPUT(ctypes.Union):
        _fields_ = (
            ("ki", KEYBDINPUT),
            ("mi", MOUSEINPUT),
            ("hi", HARDWAREINPUT),
        )

    _anonymous_ = ("_input",)
    _fields_ = (("type", wintypes.DWORD), ("_input", _INPUT))


class Win32KeyboardDriver:
    """Sends low-level hardware scan codes via SendInput with exact Shift isolation."""

    def __init__(self):
        self._shift_scan = user32.MapVirtualKeyW(VK_LSHIFT, MAPVK_VK_TO_VSC) or 0x2A
        self._scan_cache = {}
        self._held_vks: Set[int] = set()
        self._shift_held = False
        self._lock = threading.Lock()

    def _get_scan(self, vk: int) -> int:
        if vk not in self._scan_cache:
            self._scan_cache[vk] = user32.MapVirtualKeyW(vk, MAPVK_VK_TO_VSC)
        return self._scan_cache[vk]

    @staticmethod
    def _send(events: List[Tuple[int, int, int]]) -> None:
        if not events:
            return
        arr = (INPUT * len(events))()
        for idx, (vk, scan, flags) in enumerate(events):
            arr[idx] = INPUT(
                type=INPUT_KEYBOARD,
                ki=KEYBDINPUT(wVk=vk, wScan=scan, dwFlags=flags, time=0, dwExtraInfo=0),
            )
        user32.SendInput(len(events), ctypes.byref(arr), ctypes.sizeof(INPUT))

    def _set_shift(self, down: bool, stop_event: Optional[threading.Event] = None) -> bool:
        if down == self._shift_held:
            return True
        flags = KEYEVENTF_SCANCODE | (0 if down else KEYEVENTF_KEYUP)
        self._send([(VK_LSHIFT, self._shift_scan, flags)])
        self._shift_held = down
        if stop_event is not None:
            return not stop_event.wait(0.0025)
        time.sleep(0.0025)
        return True

    def tap_keys(
        self,
        keys: str,
        stop_event: threading.Event,
        is_arpeggio: bool = False,
        arpeggio_ms: int = 20,
        hold_ms: int = 24,
    ) -> None:
        """Play one or more Virtual Piano keys cleanly, aborting immediately on stop_event."""
        if stop_event.is_set():
            return
        parsed: List[Tuple[int, bool]] = []
        for ch in keys:
            info = char_to_vk_shift(ch)
            if info is not None:
                parsed.append(info)
        if not parsed:
            return

        with self._lock:
            if stop_event.is_set():
                return
            try:
                if is_arpeggio and len(parsed) > 1:
                    step_s = max(0.006, arpeggio_ms / 1000.0)
                    for vk, need_shift in parsed:
                        if stop_event.is_set():
                            return
                        scan = self._get_scan(vk)
                        if not self._set_shift(need_shift, stop_event):
                            return
                        self._send([(vk, scan, KEYEVENTF_SCANCODE)])
                        self._held_vks.add(vk)
                        if stop_event.wait(step_s):
                            return
                    self._set_shift(False, stop_event)
                    stop_event.wait(max(0.012, hold_ms / 1000.0))
                    return

                unshifted = [vk for vk, sh in parsed if not sh]
                shifted = [vk for vk, sh in parsed if sh]

                if unshifted:
                    if not self._set_shift(False, stop_event):
                        return
                    evs = [(vk, self._get_scan(vk), KEYEVENTF_SCANCODE) for vk in unshifted]
                    self._send(evs)
                    self._held_vks.update(unshifted)

                if shifted and not stop_event.is_set():
                    if not self._set_shift(True, stop_event):
                        return
                    evs = [(vk, self._get_scan(vk), KEYEVENTF_SCANCODE) for vk in shifted]
                    self._send(evs)
                    self._held_vks.update(shifted)
                    self._set_shift(False, stop_event)

                stop_event.wait(max(0.012, hold_ms / 1000.0))
            finally:
                up_events = [
                    (vk, self._get_scan(vk), KEYEVENTF_SCANCODE | KEYEVENTF_KEYUP)
                    for vk in list(self._held_vks)
                ]
                if self._shift_held:
                    up_events.append((VK_LSHIFT, self._shift_scan, KEYEVENTF_SCANCODE | KEYEVENTF_KEYUP))
                    self._shift_held = False
                self._send(up_events)
                self._held_vks.clear()

    def tap_space(self) -> None:
        scan = self._get_scan(VK_SPACE)
        with self._lock:
            self._set_shift(False)
            self._send([
                (VK_SPACE, scan, KEYEVENTF_SCANCODE),
                (VK_SPACE, scan, KEYEVENTF_SCANCODE | KEYEVENTF_KEYUP),
            ])

    def release_all(self, nonblocking: bool = False) -> None:
        acquired = self._lock.acquire(blocking=not nonblocking)
        try:
            evs = [(vk, self._get_scan(vk), KEYEVENTF_SCANCODE | KEYEVENTF_KEYUP) for vk in list(self._held_vks)]
            evs.append((VK_LSHIFT, self._shift_scan, KEYEVENTF_SCANCODE | KEYEVENTF_KEYUP))
            self._send(evs)
            self._held_vks.clear()
            self._shift_held = False
        finally:
            if acquired:
                self._lock.release()


class LocalMidiSynth:
    """Built-in Windows GS Wavetable Synth audio preview (no external dependencies)."""

    def __init__(self):
        self._handle = ctypes.c_void_p()
        self._opened = False
        self._active_notes: Set[int] = set()
        self._lock = threading.Lock()

    def _ensure_open(self) -> bool:
        if self._opened:
            return True
        res = winmm.midiOutOpen(ctypes.byref(self._handle), 0, 0, 0, 0)
        if res == 0:
            self._opened = True
            winmm.midiOutShortMsg(self._handle, 0x000000C0)
            return True
        return False

    def play_keys(self, keys: str, hold_sec: float = 0.28) -> None:
        notes = [CHAR_TO_MIDI[ch] for ch in keys if ch in CHAR_TO_MIDI]
        if not notes:
            return
        with self._lock:
            if not self._ensure_open():
                return
            for n in notes:
                winmm.midiOutShortMsg(self._handle, 0x00000080 | (n << 8))
                winmm.midiOutShortMsg(self._handle, 0x00640090 | (n << 8))
                self._active_notes.add(n)

        def _off():
            time.sleep(hold_sec)
            with self._lock:
                if not self._opened:
                    return
                for n in notes:
                    winmm.midiOutShortMsg(self._handle, 0x00000080 | (n << 8))
                    self._active_notes.discard(n)

        threading.Thread(target=_off, daemon=True).start()

    def silence(self) -> None:
        with self._lock:
            if not self._opened:
                return
            for n in list(self._active_notes):
                winmm.midiOutShortMsg(self._handle, 0x00000080 | (n << 8))
            self._active_notes.clear()

    def close(self) -> None:
        self.silence()
        with self._lock:
            if self._opened:
                winmm.midiOutClose(self._handle)
                self._opened = False


class PlaybackController(QObject):
    """Thread-safe controller for playing parsed note sequences to Roblox and/or audio synth."""

    state_changed = pyqtSignal(str)
    countdown_tick = pyqtSignal(int)
    progress_updated = pyqtSignal(float, float, str, int, int)
    finished = pyqtSignal()

    def __init__(self):
        super().__init__()
        self._kbd = Win32KeyboardDriver()
        self._synth = LocalMidiSynth()
        self._lock = threading.Lock()
        self._thread: Optional[threading.Thread] = None
        self._watchdog_thread: Optional[threading.Thread] = None

        self._events: List[NoteEvent] = []
        self._duration: float = 0.0
        self._index: int = 0
        self._song_pos: float = 0.0
        self._play_gen: int = 0

        self._playing = False
        self._paused = False
        self._stop_event = threading.Event()

        self.speed: float = 1.0
        self.transpose: int = 0
        self.humanize_ms: int = 6
        self.arpeggio_ms: int = 20
        self.sustain_enabled: bool = False
        self.output_mode: str = "Roblox Keyboard"
        self.countdown_sec: int = 3

    def load_events(self, events: List[NoteEvent], duration: float) -> None:
        self.stop()
        with self._lock:
            self._events = events
            self._duration = duration
            self._index = 0
            self._song_pos = 0.0

    def is_playing(self) -> bool:
        return self._playing

    def is_paused(self) -> bool:
        return self._paused

    def play(self) -> None:
        if not self._events:
            return
        if self._playing and self._paused:
            self._paused = False
            self.state_changed.emit("Playing")
            return
        if self._playing:
            return

        prev = self._thread
        if prev is not None and prev.is_alive():
            prev.join(timeout=0.15)

        self._play_gen += 1
        gen = self._play_gen
        self._stop_event.clear()
        self._paused = False
        self._playing = True
        self._thread = threading.Thread(target=self._run_loop, args=(gen,), daemon=True)
        self._thread.start()

        self._watchdog_thread = threading.Thread(target=self._f7_watchdog, args=(gen,), daemon=True)
        self._watchdog_thread.start()

    def pause(self) -> None:
        if self._playing and not self._stop_event.is_set():
            self._paused = not self._paused
            if self._paused:
                self._kbd.release_all(nonblocking=True)
                self._synth.silence()
                self.state_changed.emit("Paused")
            else:
                self.state_changed.emit("Playing")

    def stop(self) -> None:
        """Unblockable, non-blocking immediate stop callable from GUI or any hotkey."""
        self._play_gen += 1
        self._stop_event.set()
        self._playing = False
        self._paused = False
        with self._lock:
            self._index = 0
            self._song_pos = 0.0
            dur = self._duration
        self._kbd.release_all(nonblocking=True)
        self._synth.silence()
        self.state_changed.emit("Stopped")
        self.progress_updated.emit(0.0, dur, "", 0, 0)

    def seek_ratio(self, ratio: float) -> None:
        ratio = max(0.0, min(1.0, ratio))
        with self._lock:
            if not self._events:
                return
            target = ratio * self._duration
            self._song_pos = target
            idx = 0
            while idx < len(self._events) and self._events[idx].time_sec < target:
                idx += 1
            self._index = idx
        self.progress_updated.emit(target, self._duration, "", 0, 0)

    def shutdown(self) -> None:
        self.stop()
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=0.5)
        self._synth.close()

    def _f7_watchdog(self, gen: int) -> None:
        """Low-level hardware GetAsyncKeyState(F7) poll so Stop never gets lost in Roblox focus."""
        was_down = bool(user32.GetAsyncKeyState(VK_F7) & 0x8000)
        while not self._stop_event.is_set() and gen == self._play_gen:
            is_down = bool(user32.GetAsyncKeyState(VK_F7) & 0x8000)
            if is_down and not was_down:
                self.stop()
                return
            was_down = is_down
            time.sleep(0.015)

    def _run_loop(self, gen: int) -> None:
        if self.output_mode in ("Roblox Keyboard", "Both") and self.countdown_sec > 0 and self._index == 0:
            for rem in range(self.countdown_sec, 0, -1):
                if self._stop_event.is_set() or gen != self._play_gen:
                    return
                self.countdown_tick.emit(rem)
                self.state_changed.emit(f"Focus Roblox ({rem}s)...")
                if self._stop_event.wait(1.0):
                    return

        if self._stop_event.is_set() or gen != self._play_gen:
            return
        self.state_changed.emit("Playing")

        if self.sustain_enabled and self.output_mode in ("Roblox Keyboard", "Both"):
            self._kbd.tap_space()

        last_wall = time.perf_counter()
        last_sustain_reset = last_wall
        last_ui_emit = 0.0

        while not self._stop_event.is_set() and gen == self._play_gen:
            if self._paused:
                self._stop_event.wait(0.03)
                last_wall = time.perf_counter()
                continue

            with self._lock:
                if self._index >= len(self._events):
                    break
                ev = self._events[self._index]
                cur_pos = self._song_pos

            now = time.perf_counter()
            dt = (now - last_wall) * max(0.25, min(2.5, self.speed))
            last_wall = now
            cur_pos += dt

            if cur_pos < ev.time_sec:
                with self._lock:
                    self._song_pos = cur_pos
                wait_s = (ev.time_sec - cur_pos) / max(0.25, self.speed)
                self._stop_event.wait(min(0.02, max(0.001, wait_s * 0.6)))
                continue

            transposed_keys = "".join(transpose_char(c, self.transpose) for c in ev.keys)
            if self.humanize_ms > 0:
                jitter = random.uniform(0.0, self.humanize_ms / 1000.0)
                if jitter > 0.001 and self._stop_event.wait(jitter):
                    return

            if self._stop_event.is_set() or gen != self._play_gen:
                return

            mode = self.output_mode
            if mode in ("Audio Preview", "Both"):
                self._synth.play_keys(transposed_keys, hold_sec=0.28)
            if mode in ("Roblox Keyboard", "Both"):
                if self.sustain_enabled and (now - last_sustain_reset > 4.0):
                    self._kbd.tap_space()
                    last_sustain_reset = now
                self._kbd.tap_keys(
                    transposed_keys,
                    stop_event=self._stop_event,
                    is_arpeggio=ev.is_arpeggio,
                    arpeggio_ms=self.arpeggio_ms,
                )

            if self._stop_event.is_set() or gen != self._play_gen:
                return

            with self._lock:
                self._song_pos = ev.time_sec
                self._index += 1

            wall_now = time.perf_counter()
            if wall_now - last_ui_emit >= 0.04 or self._index >= len(self._events):
                last_ui_emit = wall_now
                self.progress_updated.emit(
                    ev.time_sec, self._duration, transposed_keys, ev.span_start, ev.span_end
                )

        self._kbd.release_all(nonblocking=True)
        if not self._stop_event.is_set() and gen == self._play_gen:
            self._playing = False
            self._paused = False
            with self._lock:
                self._index = 0
                self._song_pos = 0.0
            self.state_changed.emit("Finished")
            self.finished.emit()
