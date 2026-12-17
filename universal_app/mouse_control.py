"""Human-like mouse automation and automatic move execution for Universal Board Assist.

This module deliberately has no Qt dependencies so it can be imported early (before
Qt/ONNX Runtime) and reused by the self-check/build verification path.
"""
from __future__ import annotations

import ctypes
import math
import random
import sys
import time
from ctypes import wintypes
from dataclasses import dataclass
from typing import Callable, List, Optional, Sequence, Tuple

Point = Tuple[float, float]
Corners = Sequence[Sequence[float]]

# ---------------------------------------------------------------------------
# Pure coordinate helpers (shared convention with overlay.py)
# ---------------------------------------------------------------------------

def square_to_uv(square: str, orientation: str) -> Tuple[float, float]:
    """Map algebraic square (e.g. 'e4') to normalized visual board coordinates."""
    file_idx = ord(square[0]) - ord("a")  # 0..7
    rank_idx = int(square[1])             # 1..8
    u = (file_idx + 0.5) / 8.0
    v = (8.0 - rank_idx + 0.5) / 8.0
    if str(orientation).lower() == "black":
        u = 1.0 - u
        v = 1.0 - v
    return u, v


def bilinear_quad_point(corners: Corners, u: float, v: float) -> Point:
    """Map normalized (u, v) in [0..1]^2 into screen pixels for TL, TR, BR, BL corners."""
    tl, tr, br, bl = corners
    top_x = tl[0] * (1.0 - u) + tr[0] * u
    top_y = tl[1] * (1.0 - u) + tr[1] * u
    bot_x = bl[0] * (1.0 - u) + br[0] * u
    bot_y = bl[1] * (1.0 - u) + br[1] * u
    x = top_x * (1.0 - v) + bot_x * v
    y = top_y * (1.0 - v) + bot_y * v
    return float(x), float(y)


def square_point(
    corners: Corners,
    square: str,
    orientation: str,
    rng: Optional[random.Random] = None,
    jitter: float = 0.085,
) -> Point:
    """Return a click point near the center of a square.

    ``jitter`` is expressed as a fraction of one square (0.085 = +/-8.5%). Keeping
    it well below 0.5 leaves generous margin even when detection corners are a few
    pixels off, while avoiding robotic dead-center clicks.
    """
    u, v = square_to_uv(square, orientation)
    if rng is not None and jitter > 0.0:
        u += rng.uniform(-jitter, jitter) / 8.0
        v += rng.uniform(-jitter, jitter) / 8.0
    return bilinear_quad_point(corners, u, v)


# ---------------------------------------------------------------------------
# Human-like cursor path planning
# ---------------------------------------------------------------------------

def plan_human_path(
    start: Point,
    end: Point,
    rng: Optional[random.Random] = None,
    curve_scale: float = 1.0,
) -> List[Point]:
    """Plan a curved, eased, slightly jittery cursor path from start to end."""
    rng = rng or random.Random()
    x0, y0 = float(start[0]), float(start[1])
    x1, y1 = float(end[0]), float(end[1])
    dx, dy = x1 - x0, y1 - y0
    dist = math.hypot(dx, dy)
    if dist < 1.0:
        return [(x1, y1)]

    px, py = -dy / dist, dx / dist

    if dist > 36.0:
        sign = -1.0 if rng.random() < 0.5 else 1.0
        bend1 = sign * rng.uniform(0.040, 0.105) * dist * curve_scale
        bend2 = sign * rng.uniform(-0.025, 0.030) * dist * curve_scale
        f1 = rng.uniform(0.22, 0.36)
        f2 = rng.uniform(0.64, 0.78)
        c1 = (x0 + dx * f1 + px * bend1, y0 + dy * f1 + py * bend1)
        c2 = (x0 + dx * f2 + px * bend2, y0 + dy * f2 + py * bend2)
    else:
        c1 = (x0 + dx * 0.33, y0 + dy * 0.33)
        c2 = (x0 + dx * 0.67, y0 + dy * 0.67)

    steps = int(round(dist / 14.0)) + rng.randint(-2, 3)
    steps = max(8, min(46, steps))

    # Sub-pixel hand wobble that fades out at both endpoints.
    jit_amp = min(1.15, 0.32 + dist * 0.0009)
    phase = rng.uniform(0.0, math.tau)
    freq = rng.uniform(1.2, 2.2)

    points: List[Point] = []
    for i in range(1, steps + 1):
        t = i / steps
        # Minimum-jerk easing: smooth acceleration + deceleration.
        e = t * t * t * (t * (6.0 * t - 15.0) + 10.0)
        mt = 1.0 - e
        bx = (
            mt * mt * mt * x0
            + 3.0 * mt * mt * e * c1[0]
            + 3.0 * mt * e * e * c2[0]
            + e * e * e * x1
        )
        by = (
            mt * mt * mt * y0
            + 3.0 * mt * mt * e * c1[1]
            + 3.0 * mt * e * e * c2[1]
            + e * e * e * y1
        )
        if i < steps:
            envelope = math.sin(math.pi * t)
            wobble = (
                rng.gauss(0.0, jit_amp * 0.45)
                + jit_amp * 0.60 * math.sin(phase + math.tau * freq * t)
            ) * envelope
            bx += px * wobble
            by += py * wobble
        points.append((bx, by))

    points[-1] = (x1, y1)
    return points


def _movement_duration(dist: float, drag: bool, rng: random.Random) -> float:
    if drag:
        base = 0.18 + dist / 1700.0
        cap = 0.90
    else:
        base = 0.10 + dist / 2300.0
        cap = 0.65
    return max(0.12, min(cap, base * rng.uniform(0.88, 1.12)))


# ---------------------------------------------------------------------------
# Windows DPI + SendInput backend
# ---------------------------------------------------------------------------

INPUT_MOUSE = 0
MOUSEEVENTF_MOVE = 0x0001
MOUSEEVENTF_LEFTDOWN = 0x0002
MOUSEEVENTF_LEFTUP = 0x0004
MOUSEEVENTF_VIRTUALDESK = 0x4000
MOUSEEVENTF_ABSOLUTE = 0x8000

SM_XVIRTUALSCREEN = 76
SM_YVIRTUALSCREEN = 77
SM_CXVIRTUALSCREEN = 78
SM_CYVIRTUALSCREEN = 79
SM_CXSCREEN = 0
SM_CYSCREEN = 1

ULONG_PTR = ctypes.c_size_t


def enable_dpi_awareness() -> None:
    """Best-effort Per-Monitor-V2 DPI awareness so mss pixels == SendInput pixels."""
    if sys.platform != "win32":
        return
    try:
        u32 = ctypes.WinDLL("user32", use_last_error=True)
        # DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 == -4
        fn = u32.SetProcessDpiAwarenessContext
        fn.argtypes = [ctypes.c_void_p]
        fn.restype = wintypes.BOOL
        if fn(ctypes.c_void_p(-4)):
            return
    except Exception:
        pass
    try:
        ctypes.WinDLL("shcore", use_last_error=True).SetProcessDpiAwareness(2)
    except Exception:
        pass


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
            ("mi", MOUSEINPUT),
            ("ki", KEYBDINPUT),
            ("hi", HARDWAREINPUT),
        )

    _anonymous_ = ("_input",)
    _fields_ = (("type", wintypes.DWORD), ("_input", _INPUT))


if sys.platform == "win32":
    _USER32 = ctypes.WinDLL("user32", use_last_error=True)
    try:
        _USER32.GetCursorPos.argtypes = [ctypes.POINTER(wintypes.POINT)]
        _USER32.GetCursorPos.restype = wintypes.BOOL
        _USER32.SendInput.argtypes = [wintypes.UINT, ctypes.POINTER(INPUT), ctypes.c_int]
        _USER32.SendInput.restype = wintypes.UINT
        _USER32.GetSystemMetrics.argtypes = [ctypes.c_int]
        _USER32.GetSystemMetrics.restype = ctypes.c_int
    except Exception:
        pass
else:  # pragma: no cover - Windows-only app, keeps module importable elsewhere
    _USER32 = None


class Win32MouseBackend:
    """Sends low-level mouse input through Win32 SendInput (works with browsers/games)."""

    def __init__(self) -> None:
        if _USER32 is None:
            raise RuntimeError("Win32 mouse backend is only available on Windows")

    def _virtual_bounds(self) -> Tuple[int, int, int, int]:
        left = int(_USER32.GetSystemMetrics(SM_XVIRTUALSCREEN))
        top = int(_USER32.GetSystemMetrics(SM_YVIRTUALSCREEN))
        width = int(_USER32.GetSystemMetrics(SM_CXVIRTUALSCREEN))
        height = int(_USER32.GetSystemMetrics(SM_CYVIRTUALSCREEN))
        if width <= 1 or height <= 1:
            left = 0
            top = 0
            width = max(2, int(_USER32.GetSystemMetrics(SM_CXSCREEN)))
            height = max(2, int(_USER32.GetSystemMetrics(SM_CYSCREEN)))
        return left, top, width, height

    @staticmethod
    def _send(flags: int, dx: int = 0, dy: int = 0) -> None:
        inp = INPUT(
            type=INPUT_MOUSE,
            mi=MOUSEINPUT(
                dx=int(dx),
                dy=int(dy),
                mouseData=0,
                dwFlags=int(flags),
                time=0,
                dwExtraInfo=0,
            ),
        )
        sent = _USER32.SendInput(1, ctypes.byref(inp), ctypes.sizeof(INPUT))
        if sent != 1:
            err = ctypes.get_last_error()
            raise OSError(err, f"SendInput failed (error {err})")

    def position(self) -> Tuple[int, int]:
        pt = wintypes.POINT()
        if not _USER32.GetCursorPos(ctypes.byref(pt)):
            err = ctypes.get_last_error()
            raise OSError(err, f"GetCursorPos failed (error {err})")
        return int(pt.x), int(pt.y)

    def move_to(self, x: float, y: float) -> None:
        left, top, width, height = self._virtual_bounds()
        nx = int(round((float(x) - left) * 65535.0 / max(1, width - 1)))
        ny = int(round((float(y) - top) * 65535.0 / max(1, height - 1)))
        nx = max(0, min(65535, nx))
        ny = max(0, min(65535, ny))
        self._send(MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK, nx, ny)

    def left_down(self) -> None:
        self._send(MOUSEEVENTF_LEFTDOWN)

    def left_up(self) -> None:
        self._send(MOUSEEVENTF_LEFTUP)


# ---------------------------------------------------------------------------
# Automatic move executor
# ---------------------------------------------------------------------------

@dataclass(frozen=True)
class PlayResult:
    ok: bool
    method: str
    clicks: int = 0
    reason: str = ""


class AutoPlayer:
    """Executes a detected chess move with human-like cursor movement and clicks."""

    def __init__(
        self,
        backend=None,
        rng: Optional[random.Random] = None,
        sleep: Optional[Callable[[float], None]] = None,
    ) -> None:
        self._backend = backend if backend is not None else Win32MouseBackend()
        self._rng = rng if rng is not None else random.Random()
        self._sleep = sleep if sleep is not None else time.sleep
        self._button_down = False

    def _move_along(
        self,
        target: Point,
        drag: bool = False,
        duration: Optional[float] = None,
        abort: Optional[Callable[[], bool]] = None,
    ) -> bool:
        start = self._backend.position()
        dist = math.hypot(target[0] - start[0], target[1] - start[1])
        if duration is None:
            duration = _movement_duration(dist, drag, self._rng)
        curve = 0.45 if drag else 1.0
        points = plan_human_path(start, target, self._rng, curve_scale=curve)
        per_step = max(0.004, duration / max(1, len(points)))
        for x, y in points:
            if abort is not None and abort():
                return False
            self._backend.move_to(int(round(x)), int(round(y)))
            self._sleep(per_step * self._rng.uniform(0.85, 1.15))
        return True

    def _hover(self, lo: float = 0.035, hi: float = 0.095) -> None:
        self._sleep(self._rng.uniform(lo, hi))

    def _click_here(self) -> None:
        self._hover()
        self._backend.left_down()
        self._button_down = True
        try:
            self._sleep(self._rng.uniform(0.055, 0.115))
        finally:
            self._backend.left_up()
            self._button_down = False
        self._sleep(self._rng.uniform(0.018, 0.045))

    @staticmethod
    def _parse_uci(uci: str) -> Tuple[str, str, str]:
        u = str(uci or "").strip().lower()
        if len(u) not in (4, 5):
            raise ValueError(f"Invalid UCI move: {uci!r}")
        for sq in (u[0:2], u[2:4]):
            if sq[0] not in "abcdefgh" or sq[1] not in "12345678":
                raise ValueError(f"Invalid UCI move: {uci!r}")
        promo = u[4:5] if len(u) == 5 else ""
        if promo and promo not in "qrbn":
            raise ValueError(f"Invalid UCI promotion: {uci!r}")
        return u[0:2], u[2:4], promo

    def play_move(
        self,
        corners: Corners,
        orientation: str,
        uci: str,
        method: str = "Click",
        abort: Optional[Callable[[], bool]] = None,
    ) -> PlayResult:
        """Play ``uci`` on the board described by physical-pixel ``corners``.

        Raises ValueError for malformed input; input-device failures are returned
        as ``PlayResult(ok=False, reason='error: ...')`` rather than propagated.
        """
        from_sq, to_sq, promo = self._parse_uci(uci)
        method_name = "Drag" if str(method).strip().lower().startswith("d") else "Click"

        if promo and promo != "q":
            # Picker layouts differ between sites; never risk promoting to a random
            # piece. The worker displays a prompt so the user can pick it manually.
            return PlayResult(False, method_name, 0, "underpromotion")

        src_pt = square_point(corners, from_sq, orientation, self._rng)
        dst_pt = square_point(corners, to_sq, orientation, self._rng)
        clicks = 0

        try:
            if method_name == "Drag":
                if not self._move_along(src_pt, abort=abort):
                    return PlayResult(False, method_name, 0, "aborted")
                if abort is not None and abort():
                    return PlayResult(False, method_name, 0, "aborted")
                self._hover(0.04, 0.10)
                self._backend.left_down()
                self._button_down = True
                try:
                    self._sleep(self._rng.uniform(0.070, 0.135))
                    # Finish the drop atomically once the button is down.
                    self._move_along(dst_pt, drag=True, abort=None)
                    self._hover(0.045, 0.11)
                finally:
                    self._backend.left_up()
                    self._button_down = False
                clicks = 1

                if promo == "q":
                    self._sleep(self._rng.uniform(0.28, 0.38))
                    nx = dst_pt[0] + self._rng.uniform(-1.5, 1.5)
                    ny = dst_pt[1] + self._rng.uniform(-1.5, 1.5)
                    self._move_along((nx, ny), duration=0.06)
                    self._click_here()
                    clicks += 1
            else:
                if not self._move_along(src_pt, abort=abort):
                    return PlayResult(False, method_name, 0, "aborted")
                if abort is not None and abort():
                    return PlayResult(False, method_name, 0, "aborted")
                self._click_here()
                clicks = 1
                self._sleep(self._rng.uniform(0.065, 0.155))
                # Finish the move atomically once the source piece was selected.
                self._move_along(dst_pt, abort=None)
                self._click_here()
                clicks = 2

                if promo == "q":
                    # Double-clicking the promotion square picks the first/queen
                    # choice on chess.com and lichess; harmless if auto-queen is on.
                    self._sleep(self._rng.uniform(0.28, 0.38))
                    nx = dst_pt[0] + self._rng.uniform(-1.5, 1.5)
                    ny = dst_pt[1] + self._rng.uniform(-1.5, 1.5)
                    self._move_along((nx, ny), duration=0.06)
                    self._click_here()
                    clicks += 1
        except Exception as exc:
            return PlayResult(False, method_name, clicks, f"error: {exc}")
        finally:
            if self._button_down:
                try:
                    self._backend.left_up()
                except Exception:
                    pass
                self._button_down = False

        return PlayResult(True, method_name, clicks, "promotion" if promo == "q" else "")
