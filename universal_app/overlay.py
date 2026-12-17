"""Transparent, click-through, capture-excluded Win32 overlay for chess move arrows."""
import ctypes
import math
from typing import List, Optional, Tuple

from PyQt6.QtCore import QEvent, QObject, QPointF, QRect, Qt
from PyQt6.QtGui import QColor, QFont, QGuiApplication, QPainter, QPainterPath, QPen, QPolygonF
from PyQt6.QtWidgets import QWidget

from engine import EngineLine

GWL_EXSTYLE = -20
WS_EX_TRANSPARENT = 0x00000020
WS_EX_TOOLWINDOW = 0x00000080
WS_EX_LAYERED = 0x00080000
WS_EX_APPWINDOW = 0x00040000
WS_EX_NOACTIVATE = 0x08000000

WDA_NONE = 0x00000000
WDA_MONITOR = 0x00000001
WDA_EXCLUDEFROMCAPTURE = 0x00000011

_user32 = ctypes.WinDLL("user32", use_last_error=True)


def get_window_display_affinity(hwnd: int) -> int:
    """Return current Win32 display affinity flags for a window handle."""
    try:
        aff = ctypes.c_uint(0)
        if _user32.GetWindowDisplayAffinity(hwnd, ctypes.byref(aff)):
            return int(aff.value)
    except Exception:
        pass
    return WDA_NONE


def enforce_capture_exclusion(hwnd: int) -> int:
    """Apply WDA_EXCLUDEFROMCAPTURE (or WDA_MONITOR fallback) and return active affinity."""
    try:
        if _user32.SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE):
            return get_window_display_affinity(hwnd) or WDA_EXCLUDEFROMCAPTURE
        # Fallback for older Windows 10 builds (< 2004) where 0x11 is unsupported
        if _user32.SetWindowDisplayAffinity(hwnd, WDA_MONITOR):
            return get_window_display_affinity(hwnd) or WDA_MONITOR
    except Exception:
        pass
    return get_window_display_affinity(hwnd)


def apply_win32_window_flags(
    widget: QWidget,
    clickthrough: bool = False,
    exclude_from_capture: bool = True,
    tool_window: bool = True,
) -> int:
    """Apply Win32 tool-window, click-through, and screen-capture exclusion flags."""
    try:
        hwnd = int(widget.winId())
        ex_style = _user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
        new_style = ex_style
        if tool_window:
            new_style = (new_style | WS_EX_TOOLWINDOW) & ~WS_EX_APPWINDOW
        if clickthrough:
            new_style |= WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_NOACTIVATE
        if new_style != ex_style:
            _user32.SetWindowLongW(hwnd, GWL_EXSTYLE, new_style)
        if exclude_from_capture:
            return enforce_capture_exclusion(hwnd)
    except Exception:
        pass
    return WDA_NONE


class CaptureExclusionFilter(QObject):
    """Application-wide filter ensuring all windows, popups, dropdowns, and menus are hidden from capture."""

    def __init__(self, clickthrough_widgets: Optional[set] = None):
        super().__init__()
        self._clickthrough_ids = {id(w) for w in (clickthrough_widgets or set())}

    def add_clickthrough_widget(self, widget: QWidget) -> None:
        self._clickthrough_ids.add(id(widget))

    def eventFilter(self, obj: QObject, event: QEvent) -> bool:
        if isinstance(obj, QWidget) and obj.isWindow():
            et = event.type()
            if et in (QEvent.Type.Show, QEvent.Type.WinIdChange, QEvent.Type.PolishRequest):
                is_ct = id(obj) in self._clickthrough_ids
                apply_win32_window_flags(
                    obj,
                    clickthrough=is_ct,
                    exclude_from_capture=True,
                    tool_window=True,
                )
        return False


def physical_to_logical_point(px: float, py: float) -> Tuple[float, float]:
    """Convert physical screen pixels (from mss) to Qt logical DIP coordinates."""
    screens = QGuiApplication.screens()
    for scr in screens:
        geo = scr.geometry()
        dpr = float(scr.devicePixelRatio() or 1.0)
        # Native physical bounds approximated from logical geometry * dpr
        # Wait: Qt's screen geometry origin on Windows matches physical / dpr only on primary,
        # or native virtual desktop when all screens share origin. Check scaled bounds first.
        left = geo.x() * dpr
        top = geo.y() * dpr
        right = left + geo.width() * dpr
        bottom = top + geo.height() * dpr
        if left - 2 <= px <= right + 2 and top - 2 <= py <= bottom + 2:
            return geo.x() + (px - left) / dpr, geo.y() + (py - top) / dpr
    primary = QGuiApplication.primaryScreen()
    dpr = float(primary.devicePixelRatio() or 1.0) if primary else 1.0
    return px / dpr, py / dpr


def square_to_uv(square: str, orientation: str) -> Tuple[float, float]:
    """Map algebraic square (e.g. 'e4') to normalized [0..1, 0..1] board coordinates."""
    file_idx = ord(square[0]) - ord("a")  # 0..7
    rank_idx = int(square[1])             # 1..8
    u = (file_idx + 0.5) / 8.0
    v = (8.0 - rank_idx + 0.5) / 8.0
    if orientation == "black":
        u = 1.0 - u
        v = 1.0 - v
    return u, v


def bilinear_quad_point(corners: List[List[float]], u: float, v: float) -> Tuple[float, float]:
    """Map normalized (u, v) in [0..1]^2 into screen pixels inside TL, TR, BR, BL."""
    tl, tr, br, bl = corners
    top_x = tl[0] * (1.0 - u) + tr[0] * u
    top_y = tl[1] * (1.0 - u) + tr[1] * u
    bot_x = bl[0] * (1.0 - u) + br[0] * u
    bot_y = bl[1] * (1.0 - u) + br[1] * u
    x = top_x * (1.0 - v) + bot_x * v
    y = top_y * (1.0 - v) + bot_y * v
    return x, y


class OverlayWindow(QWidget):
    """Full-virtual-screen transparent click-through overlay drawing best-move arrows."""

    def __init__(self, virtual_rect: QRect):
        super().__init__()
        self._virtual_rect = virtual_rect
        self._corners: Optional[List[List[float]]] = None
        self._orientation: str = "white"
        self._lines: List[EngineLine] = []
        self._opacity: float = 0.70
        self._visible_arrows: bool = True
        self._ff_target: Optional[Tuple[int, int, str, bool]] = None

        self.setWindowFlags(
            Qt.WindowType.FramelessWindowHint
            | Qt.WindowType.WindowStaysOnTopHint
            | Qt.WindowType.Tool
            | Qt.WindowType.WindowTransparentForInput
        )
        self.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground, True)
        self.setAttribute(Qt.WidgetAttribute.WA_ShowWithoutActivating, True)
        self.setGeometry(virtual_rect)
        self.show()
        self.ensure_stealth()

    def ensure_stealth(self) -> int:
        return apply_win32_window_flags(self, clickthrough=True, exclude_from_capture=True, tool_window=True)

    def showEvent(self, event) -> None:
        super().showEvent(event)
        self.ensure_stealth()

    def set_virtual_rect(self, rect: QRect) -> None:
        self._virtual_rect = rect
        self.setGeometry(rect)
        self.ensure_stealth()

    def set_opacity(self, opacity: float) -> None:
        self._opacity = max(0.15, min(1.0, opacity))
        self.update()

    def set_arrows_visible(self, visible: bool) -> None:
        self._visible_arrows = visible
        self.update()

    def update_overlay(
        self,
        corners: Optional[List[List[float]]],
        orientation: str,
        lines: List[EngineLine],
    ) -> None:
        self._corners = corners
        self._orientation = orientation
        self._lines = lines
        self.update()

    def clear_overlay(self) -> None:
        if self._corners is not None or self._lines:
            self._corners = None
            self._lines = []
            self.update()

    def set_freefall_target(self, x: int, y: int, label: str = "", dry_run: bool = False) -> None:
        self._ff_target = (int(x), int(y), str(label or ""), bool(dry_run))
        self.update()

    def clear_freefall_target(self) -> None:
        if self._ff_target is not None:
            self._ff_target = None
            self.update()

    def _draw_freefall_target(self, painter: QPainter) -> None:
        if self._ff_target is None:
            return
        px, py, label, dry_run = self._ff_target
        lx, ly = physical_to_logical_point(px, py)
        cx = lx - float(self._virtual_rect.x())
        cy = ly - float(self._virtual_rect.y())
        ring_color = QColor("#f59e0b") if dry_run else QColor("#38bdf8")
        painter.setPen(QPen(ring_color, 2.5))
        painter.setBrush(QColor(ring_color.red(), ring_color.green(), ring_color.blue(), 42))
        painter.drawEllipse(QPointF(cx, cy), 18.0, 18.0)
        painter.drawLine(QPointF(cx - 24, cy), QPointF(cx + 24, cy))
        painter.drawLine(QPointF(cx, cy - 24), QPointF(cx, cy + 24))
        if label:
            tag = f"{'[DRY] ' if dry_run else ''}{label}"
            font = QFont("Segoe UI", 9, QFont.Weight.Bold)
            painter.setFont(font)
            fm = painter.fontMetrics()
            tw = fm.horizontalAdvance(tag) + 12
            th = fm.height() + 6
            bx = cx + 22
            by = cy - th * 0.5
            path = QPainterPath()
            path.addRoundedRect(float(bx), float(by), float(tw), float(th), 5.0, 5.0)
            painter.setPen(Qt.PenStyle.NoPen)
            painter.setBrush(QColor(15, 23, 42, 225))
            painter.drawPath(path)
            painter.setPen(QColor(248, 250, 252))
            painter.drawText(int(bx + 6), int(by + fm.ascent() + 3), tag)

    def paintEvent(self, _event) -> None:
        has_board = bool(self._visible_arrows and self._corners)
        if not has_board and self._ff_target is None:
            return

        painter = QPainter(self)
        painter.setRenderHint(QPainter.RenderHint.Antialiasing, True)
        if self._ff_target is not None:
            self._draw_freefall_target(painter)
        if not has_board:
            return

        ox = float(self._virtual_rect.x())
        oy = float(self._virtual_rect.y())
        local_corners = []
        for c in self._corners:
            lx, ly = physical_to_logical_point(c[0], c[1])
            local_corners.append([lx - ox, ly - oy])

        # Subtle lock brackets on the 4 detected board corners
        self._draw_corner_brackets(painter, local_corners)

        # Draw alternative lines first, then best move on top
        if not self._lines:
            return

        board_span = math.hypot(
            local_corners[1][0] - local_corners[0][0],
            local_corners[1][1] - local_corners[0][1],
        )
        sq_px = max(24.0, board_span / 8.0)

        for idx in range(len(self._lines) - 1, -1, -1):
            line = self._lines[idx]
            if not line.moves:
                continue
            uci = line.moves[0]
            if len(uci) < 4:
                continue
            is_best = idx == 0
            alpha_scale = self._opacity if is_best else self._opacity * 0.62
            color = QColor("#22c55e") if is_best else QColor("#64748b")
            color.setAlphaF(alpha_scale)
            self._draw_arrow(
                painter,
                local_corners,
                uci[:2],
                uci[2:4],
                color,
                sq_px,
                is_best=is_best,
                promo=uci[4:] if len(uci) > 4 else "",
                eval_badge=line.evaluation if is_best else "",
            )

    def _draw_corner_brackets(self, painter: QPainter, corners: List[List[float]]) -> None:
        pen = QPen(
            QColor(34, 197, 94, 175),
            2.5,
            Qt.PenStyle.SolidLine,
            Qt.PenCapStyle.RoundCap,
            Qt.PenJoinStyle.RoundJoin,
        )
        painter.setPen(pen)
        for i in range(4):
            curr = corners[i]
            nxt = corners[(i + 1) % 4]
            prv = corners[(i - 1) % 4]
            for other in (nxt, prv):
                dx = other[0] - curr[0]
                dy = other[1] - curr[1]
                d = math.hypot(dx, dy)
                if d < 1:
                    continue
                L = min(18.0, d * 0.14)
                painter.drawLine(
                    QPointF(curr[0], curr[1]),
                    QPointF(curr[0] + dx / d * L, curr[1] + dy / d * L),
                )

    def _draw_arrow(
        self,
        painter: QPainter,
        corners: List[List[float]],
        from_sq: str,
        to_sq: str,
        color: QColor,
        sq_px: float,
        is_best: bool,
        promo: str = "",
        eval_badge: str = "",
    ) -> None:
        u1, v1 = square_to_uv(from_sq, self._orientation)
        u2, v2 = square_to_uv(to_sq, self._orientation)
        x1, y1 = bilinear_quad_point(corners, u1, v1)
        x2, y2 = bilinear_quad_point(corners, u2, v2)

        dx, dy = x2 - x1, y2 - y1
        dist = math.hypot(dx, dy)
        if dist < 4.0:
            return
        ux, uy = dx / dist, dy / dist

        start_off = sq_px * 0.14
        head_len = sq_px * (0.40 if is_best else 0.32)
        head_width = sq_px * (0.36 if is_best else 0.28)
        shaft_w = sq_px * (0.15 if is_best else 0.10)

        sx, sy = x1 + ux * start_off, y1 + uy * start_off
        tip_x, tip_y = x2 - ux * (sq_px * 0.08), y2 - uy * (sq_px * 0.08)
        base_x, base_y = tip_x - ux * head_len, tip_y - uy * head_len

        # Dark outline for high visibility over any board colors
        outline_col = QColor(0, 0, 0, int(color.alpha() * 0.55))
        painter.setPen(QPen(outline_col, shaft_w + 3.0, Qt.PenStyle.SolidLine, Qt.PenCapStyle.RoundCap))
        painter.drawLine(QPointF(sx, sy), QPointF(base_x, base_y))

        painter.setPen(QPen(color, shaft_w, Qt.PenStyle.SolidLine, Qt.PenCapStyle.RoundCap))
        painter.drawLine(QPointF(sx, sy), QPointF(base_x, base_y))

        px, py = -uy, ux
        p1 = QPointF(tip_x, tip_y)
        p2 = QPointF(base_x + px * (head_width * 0.5), base_y + py * (head_width * 0.5))
        p3 = QPointF(base_x - px * (head_width * 0.5), base_y - py * (head_width * 0.5))
        poly = QPolygonF([p1, p2, p3])

        painter.setPen(
            QPen(
                outline_col,
                1.5,
                Qt.PenStyle.SolidLine,
                Qt.PenCapStyle.RoundCap,
                Qt.PenJoinStyle.RoundJoin,
            )
        )
        painter.setBrush(color)
        painter.drawPolygon(poly)

        if is_best and (promo or eval_badge):
            label = f"{promo.upper()} " if promo else ""
            label += eval_badge
            font = QFont("Segoe UI", 9, QFont.Weight.Bold)
            painter.setFont(font)
            fm = painter.fontMetrics()
            tw = fm.horizontalAdvance(label) + 10
            th = fm.height() + 4
            bx = tip_x - tw * 0.5
            by = tip_y - th - 6
            path = QPainterPath()
            path.addRoundedRect(float(bx), float(by), float(tw), float(th), 4.0, 4.0)
            painter.setPen(Qt.PenStyle.NoPen)
            painter.setBrush(QColor(15, 23, 42, int(215 * self._opacity)))
            painter.drawPath(path)
            painter.setPen(QColor(248, 250, 252, int(245 * self._opacity)))
            painter.drawText(int(bx + 5), int(by + fm.ascent() + 2), label)
