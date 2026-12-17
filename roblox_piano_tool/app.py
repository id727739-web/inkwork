"""Roblox Piano Multi-Source Studio: modern dark DAW-inspired UI with 557+ sheets, BitMidi, GitHub & custom studio."""
import ctypes
import sys
from ctypes import wintypes
from typing import List, Optional, Set

from PyQt6.QtCore import QAbstractNativeEventFilter, QRectF, QSize, Qt, QThread, pyqtSignal
from PyQt6.QtGui import (
    QColor,
    QFont,
    QFontMetrics,
    QIcon,
    QLinearGradient,
    QPainter,
    QPen,
    QPixmap,
    QTextCharFormat,
    QTextCursor,
)
from PyQt6.QtWidgets import (
    QApplication,
    QCheckBox,
    QComboBox,
    QFileDialog,
    QFrame,
    QGridLayout,
    QHBoxLayout,
    QInputDialog,
    QLabel,
    QLineEdit,
    QListWidget,
    QListWidgetItem,
    QMainWindow,
    QMessageBox,
    QPlainTextEdit,
    QPushButton,
    QSlider,
    QSpinBox,
    QSplitter,
    QStyle,
    QStyledItemDelegate,
    QTabWidget,
    QTextEdit,
    QVBoxLayout,
    QWidget,
)

from keymap import (
    CHAR_TO_MIDI,
    MIDI_MAX,
    MIDI_MIN,
    MIDI_TO_CHAR,
    midi_to_note_name,
    transpose_char,
)
from player import PlaybackController
from sheet_parser import ParsedSheet, parse_vp_sheet
from sources import MultiSourceLibrary, SongEntry

WM_HOTKEY = 0x0312
HK_PLAY = 101
HK_PAUSE = 102
HK_STOP = 103
HK_PLAY_SHIFT = 104
HK_PAUSE_SHIFT = 105
HK_STOP_SHIFT = 106
VK_F5 = 0x74
VK_F6 = 0x75
VK_F7 = 0x76
MOD_SHIFT = 0x0004
MOD_NOREPEAT = 0x4000


class GlobalHotkeyFilter(QAbstractNativeEventFilter):
    def __init__(self, on_play, on_pause, on_stop):
        super().__init__()
        self._callbacks = {
            HK_PLAY: on_play,
            HK_PLAY_SHIFT: on_play,
            HK_PAUSE: on_pause,
            HK_PAUSE_SHIFT: on_pause,
            HK_STOP: on_stop,
            HK_STOP_SHIFT: on_stop,
        }

    def nativeEventFilter(self, eventType, message):
        if eventType == b"windows_generic_MSG":
            msg = wintypes.MSG.from_address(int(message))
            if msg.message == WM_HOTKEY and msg.wParam in self._callbacks:
                self._callbacks[msg.wParam]()
                return True, 0
        return False, 0


class FetchTask(QThread):
    done = pyqtSignal(object, str)

    def __init__(self, fn):
        super().__init__()
        self._fn = fn

    def run(self) -> None:
        try:
            res = self._fn()
            self.done.emit(res, "")
        except Exception as exc:
            self.done.emit(None, str(exc))


class SongItemDelegate(QStyledItemDelegate):
    """Draws sleek 2-line song cards inside QListWidget at 60 FPS."""

    def __init__(self, lib: MultiSourceLibrary, parent=None):
        super().__init__(parent)
        self._lib = lib

    def sizeHint(self, _option, _index) -> QSize:
        return QSize(0, 52)

    def paint(self, painter: QPainter, option, index) -> None:
        song: Optional[SongEntry] = index.data(Qt.ItemDataRole.UserRole)
        if song is None:
            super().paint(painter, option, index)
            return

        painter.save()
        painter.setRenderHint(QPainter.RenderHint.Antialiasing, True)
        rect = option.rect.adjusted(4, 2, -4, -2)
        is_sel = bool(option.state & QStyle.StateFlag.State_Selected)
        is_hov = bool(option.state & QStyle.StateFlag.State_MouseOver)

        if is_sel:
            painter.setBrush(QColor("#172554"))
            painter.setPen(QPen(QColor("#38bdf8"), 1.2))
        elif is_hov:
            painter.setBrush(QColor("#162033"))
            painter.setPen(QPen(QColor("#26354d"), 1.0))
        else:
            painter.setBrush(QColor("#0d1424"))
            painter.setPen(QPen(QColor("#172136"), 1.0))
        painter.drawRoundedRect(rect, 8, 8)

        if is_sel:
            painter.setBrush(QColor("#38bdf8"))
            painter.setPen(Qt.PenStyle.NoPen)
            painter.drawRoundedRect(rect.left() + 1, rect.top() + 8, 3, rect.height() - 16, 2, 2)

        is_fav = self._lib.is_favorite(song.id)
        bpm_text = f"{song.bpm} BPM"
        bpm_font = QFont("Segoe UI", 8, QFont.Weight.Bold)
        fm_bpm = QFontMetrics(bpm_font)
        bpm_w = fm_bpm.horizontalAdvance(bpm_text) + 14

        # BPM pill on top-right
        pill_rect = QRectF(rect.right() - bpm_w - 8, rect.top() + 7, bpm_w, 18)
        painter.setBrush(QColor("#1e293b") if not is_sel else QColor("#1d4ed8"))
        painter.setPen(Qt.PenStyle.NoPen)
        painter.drawRoundedRect(pill_rect, 5, 5)
        painter.setPen(QColor("#93c5fd") if not is_sel else QColor("#e0f2fe"))
        painter.setFont(bpm_font)
        painter.drawText(pill_rect, Qt.AlignmentFlag.AlignCenter, bpm_text)

        # Favorite star if starred
        title_right = pill_rect.left() - 8
        if is_fav:
            star_rect = QRectF(title_right - 16, rect.top() + 6, 16, 20)
            painter.setPen(QColor("#fbbf24"))
            painter.setFont(QFont("Segoe UI Symbol", 10))
            painter.drawText(star_rect, Qt.AlignmentFlag.AlignCenter, "★")
            title_right -= 20

        # Song title
        title_font = QFont("Segoe UI", 10, QFont.Weight.DemiBold)
        fm_title = QFontMetrics(title_font)
        title_max_w = max(40, int(title_right - (rect.left() + 14)))
        elided_title = fm_title.elidedText(song.title, Qt.TextElideMode.ElideRight, title_max_w)
        painter.setFont(title_font)
        painter.setPen(QColor("#f8fafc") if is_sel else QColor("#e2e8f0"))
        painter.drawText(rect.left() + 12, rect.top() + 21, elided_title)

        # Subtitle row
        sub_font = QFont("Segoe UI", 8)
        painter.setFont(sub_font)
        painter.setPen(QColor("#60a5fa") if song.is_custom else QColor("#64748b"))
        sub_txt = f"{song.source}  ·  {song.difficulty}"
        painter.drawText(rect.left() + 12, rect.top() + 39, sub_txt)

        painter.restore()


class PianoVisualizer(QWidget):
    """Interactive 61-key piano strip with key bevels, emerald active glow, and mouse audition."""

    key_clicked = pyqtSignal(str)

    def __init__(self):
        super().__init__()
        self.setMinimumHeight(96)
        self.setMaximumHeight(106)
        self._active_midis: Set[int] = set()
        self._white_rects: List[tuple] = []
        self._black_rects: List[tuple] = []
        self._white_midis = [m for m in range(MIDI_MIN, MIDI_MAX + 1) if (m % 12) in (0, 2, 4, 5, 7, 9, 11)]
        self._black_midis = [m for m in range(MIDI_MIN, MIDI_MAX + 1) if (m % 12) in (1, 3, 6, 8, 10)]

    def set_active_keys(self, keys: str) -> None:
        self._active_midis = {CHAR_TO_MIDI[ch] for ch in keys if ch in CHAR_TO_MIDI}
        self.update()

    def paintEvent(self, _event) -> None:
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing, True)
        w = self.width()
        h = self.height()

        # Piano chassis background
        p.setBrush(QColor("#070b14"))
        p.setPen(QPen(QColor("#1e293b"), 1))
        p.drawRoundedRect(0, 0, w - 1, h - 1, 8, 8)

        pad_x = 6.0
        pad_y = 6.0
        inner_w = w - pad_x * 2
        inner_h = h - pad_y * 2
        n_white = len(self._white_midis)
        kw = inner_w / max(1, n_white)

        self._white_rects = []
        self._black_rects = []

        white_x = {}
        for idx, m in enumerate(self._white_midis):
            x = pad_x + idx * kw
            white_x[m] = x
            rect = QRectF(x + 0.5, pad_y, kw - 1.5, inner_h)
            self._white_rects.append((rect, m))
            active = m in self._active_midis

            if active:
                grad = QLinearGradient(rect.left(), rect.top(), rect.left(), rect.bottom())
                grad.setColorAt(0.0, QColor("#4ade80"))
                grad.setColorAt(1.0, QColor("#16a34a"))
                p.setBrush(grad)
                p.setPen(QPen(QColor("#86efac"), 1.2))
            else:
                grad = QLinearGradient(rect.left(), rect.top(), rect.left(), rect.bottom())
                grad.setColorAt(0.0, QColor("#f8fafc"))
                grad.setColorAt(0.85, QColor("#e2e8f0"))
                grad.setColorAt(1.0, QColor("#cbd5e1"))
                p.setBrush(grad)
                p.setPen(QPen(QColor("#334155"), 0.8))
            p.drawRoundedRect(rect, 3, 3)

            if m % 12 == 0:
                p.setPen(QColor("#052e16") if active else QColor("#64748b"))
                p.setFont(QFont("Segoe UI", 7, QFont.Weight.Bold))
                p.drawText(
                    rect.adjusted(1, 0, -1, -4),
                    Qt.AlignmentFlag.AlignBottom | Qt.AlignmentFlag.AlignHCenter,
                    MIDI_TO_CHAR[m],
                )

        bw = kw * 0.62
        bh = inner_h * 0.60
        for m in self._black_midis:
            prev_w = white_x.get(m - 1, pad_x)
            x = prev_w + kw - bw * 0.5
            rect = QRectF(x, pad_y, bw, bh)
            self._black_rects.append((rect, m))
            active = m in self._active_midis

            if active:
                p.setBrush(QColor("#22c55e"))
                p.setPen(QPen(QColor("#bbf7d0"), 1.2))
            else:
                grad = QLinearGradient(rect.left(), rect.top(), rect.left(), rect.bottom())
                grad.setColorAt(0.0, QColor("#1e293b"))
                grad.setColorAt(1.0, QColor("#020617"))
                p.setBrush(grad)
                p.setPen(QPen(QColor("#334155"), 0.9))
            p.drawRoundedRect(rect, 2.5, 2.5)

    def mousePressEvent(self, event) -> None:
        pos = event.position()
        for rect, m in self._black_rects:
            if rect.contains(pos):
                self.key_clicked.emit(MIDI_TO_CHAR[m])
                return
        for rect, m in self._white_rects:
            if rect.contains(pos):
                self.key_clicked.emit(MIDI_TO_CHAR[m])
                return


def make_icon() -> QIcon:
    pix = QPixmap(64, 64)
    pix.fill(Qt.GlobalColor.transparent)
    p = QPainter(pix)
    p.setRenderHint(QPainter.RenderHint.Antialiasing)
    p.setBrush(QColor("#0f172a"))
    p.setPen(QPen(QColor("#38bdf8"), 3))
    p.drawRoundedRect(3, 3, 58, 58, 12, 12)
    p.setPen(QColor("#22c55e"))
    p.setFont(QFont("Segoe UI Symbol", 28, QFont.Weight.Bold))
    p.drawText(pix.rect(), Qt.AlignmentFlag.AlignCenter, "♫")
    p.end()
    return QIcon(pix)


def fmt_time(sec: float) -> str:
    sec = max(0, int(round(sec)))
    m, s = divmod(sec, 60)
    return f"{m:02d}:{s:02d}"


STUDIO_QSS = """
QMainWindow, QWidget {
    background-color: #070b14;
    color: #e2e8f0;
    font-family: 'Segoe UI';
    font-size: 12px;
}
QFrame#panel {
    background-color: #0b1120;
    border: 1px solid #1e293b;
    border-radius: 12px;
}
QFrame#card {
    background-color: #0f172a;
    border: 1px solid #1e293b;
    border-radius: 10px;
}
QFrame#topBar {
    background-color: #0b1120;
    border: 1px solid #1e293b;
    border-radius: 12px;
}
QLabel#brand {
    font-size: 15px;
    font-weight: 800;
    color: #f8fafc;
    letter-spacing: 0.5px;
}
QLabel#hotkeyChip {
    background-color: #162033;
    border: 1px solid #26354d;
    border-radius: 6px;
    color: #94a3b8;
    font-size: 11px;
    padding: 3px 8px;
}
QLabel#statusBadge {
    background-color: #1e293b;
    border: 1px solid #334155;
    border-radius: 11px;
    color: #cbd5e1;
    font-size: 11px;
    font-weight: 700;
    padding: 4px 12px;
}
QLabel#statusBadge[state="playing"] {
    background-color: rgba(34, 197, 94, 38);
    border-color: #22c55e;
    color: #4ade80;
}
QLabel#statusBadge[state="paused"] {
    background-color: rgba(245, 158, 11, 38);
    border-color: #f59e0b;
    color: #fbbf24;
}
QLabel#statusBadge[state="busy"] {
    background-color: rgba(56, 189, 248, 38);
    border-color: #38bdf8;
    color: #7dd3fc;
}
QLineEdit, QComboBox, QSpinBox {
    background-color: #0f172a;
    color: #f8fafc;
    border: 1px solid #26354d;
    border-radius: 8px;
    padding: 6px 10px;
}
QLineEdit:focus, QPlainTextEdit:focus, QComboBox:focus {
    border-color: #38bdf8;
}
QPlainTextEdit#sheetEditor {
    background-color: #080d1a;
    color: #e2e8f0;
    border: 1px solid #1e293b;
    border-radius: 10px;
    padding: 10px;
    selection-background-color: #1d4ed8;
}
QListWidget {
    background-color: #080d1a;
    border: 1px solid #172136;
    border-radius: 10px;
    padding: 4px;
    outline: none;
}
QPushButton {
    background-color: #162033;
    color: #e2e8f0;
    border: 1px solid #26354d;
    border-radius: 8px;
    padding: 6px 12px;
    font-weight: 600;
}
QPushButton:hover {
    background-color: #1e293b;
    border-color: #3b4f6e;
}
QPushButton:pressed {
    background-color: #0f172a;
}
QPushButton[pill="true"] {
    border-radius: 7px;
    padding: 5px 9px;
    font-size: 11px;
    background-color: #0f172a;
    color: #94a3b8;
}
QPushButton[pill="true"][active="true"] {
    background-color: #1d4ed8;
    border-color: #3b82f6;
    color: #ffffff;
}
QPushButton#playBtn {
    background-color: #22c55e;
    color: #052e16;
    border: none;
    padding: 8px 18px;
    font-size: 13px;
    font-weight: 800;
}
QPushButton#playBtn:hover { background-color: #4ade80; }
QPushButton#pauseBtn {
    background-color: #f59e0b;
    color: #451a03;
    border: none;
    padding: 8px 14px;
    font-size: 13px;
    font-weight: 700;
}
QPushButton#pauseBtn:hover { background-color: #fbbf24; }
QPushButton#stopBtn {
    background-color: #ef4444;
    color: #ffffff;
    border: none;
    padding: 8px 18px;
    font-size: 13px;
    font-weight: 800;
}
QPushButton#stopBtn:hover { background-color: #f87171; }
QPushButton#accentBtn {
    background-color: #2563eb;
    color: #ffffff;
    border: none;
}
QPushButton#accentBtn:hover { background-color: #3b82f6; }
QPushButton#favBtn {
    background-color: #162033;
    color: #94a3b8;
    font-size: 15px;
    padding: 4px 10px;
}
QPushButton#favBtn[fav="true"] {
    background-color: rgba(251, 191, 36, 30);
    border-color: #fbbf24;
    color: #fbbf24;
}
QTabWidget::pane {
    border: none;
    margin-top: 6px;
}
QTabBar::tab {
    background: transparent;
    color: #64748b;
    padding: 8px 16px;
    font-weight: 700;
    border-bottom: 2px solid transparent;
}
QTabBar::tab:selected {
    color: #38bdf8;
    border-bottom: 2px solid #38bdf8;
}
QTabBar::tab:hover:!selected {
    color: #cbd5e1;
}
QSlider::groove:horizontal {
    height: 6px;
    background: #1e293b;
    border-radius: 3px;
}
QSlider::sub-page:horizontal {
    background: qlineargradient(x1:0, y1:0, x2:1, y2:0, stop:0 #2563eb, stop:1 #38bdf8);
    border-radius: 3px;
}
QSlider::handle:horizontal {
    background: #f8fafc;
    border: 2px solid #38bdf8;
    width: 14px;
    height: 14px;
    margin: -5px 0;
    border-radius: 8px;
}
QSlider::handle:horizontal:hover {
    background: #38bdf8;
}
QScrollBar:vertical {
    background: #080d1a;
    width: 8px;
    margin: 2px;
    border-radius: 4px;
}
QScrollBar::handle:vertical {
    background: #334155;
    min-height: 24px;
    border-radius: 4px;
}
QScrollBar::handle:vertical:hover { background: #475569; }
QScrollBar::add-line:vertical, QScrollBar::sub-line:vertical { height: 0; }
QCheckBox { color: #cbd5e1; spacing: 8px; font-weight: 600; }
QCheckBox::indicator {
    width: 16px; height: 16px;
    border-radius: 4px;
    border: 1px solid #334155;
    background: #0f172a;
}
QCheckBox::indicator:checked {
    background: #22c55e;
    border-color: #22c55e;
}
"""


class PianoStudioWindow(QMainWindow):
    """Main multi-source Roblox Piano Studio window."""

    def __init__(self):
        super().__init__()
        self.lib = MultiSourceLibrary()
        self.player = PlaybackController()
        self._active_tasks: List[FetchTask] = []

        self._source_mode: int = 0  # 0=Built-in, 1=Favorites, 2=Custom, 3=BitMidi, 4=GitHub
        self._displayed_songs: List[SongEntry] = []
        self._current_song: Optional[SongEntry] = None
        self._parsed: Optional[ParsedSheet] = None
        self._bitmidi_cache: List[SongEntry] = []
        self._github_cache: List[SongEntry] = []
        self._seeking = False

        self.setWindowTitle("Roblox Piano Studio")
        self.setWindowIcon(make_icon())
        self.resize(1160, 770)
        self.setStyleSheet(STUDIO_QSS)

        self._build_ui()
        self._connect_signals()
        self._refresh_song_list()
        if self._displayed_songs:
            self._select_song(self._displayed_songs[0])

    def _build_ui(self) -> None:
        central = QWidget()
        outer = QVBoxLayout(central)
        outer.setContentsMargins(14, 12, 14, 12)
        outer.setSpacing(10)

        # ---- Top Studio Header ----
        top_bar = QFrame()
        top_bar.setObjectName("topBar")
        tbl = QHBoxLayout(top_bar)
        tbl.setContentsMargins(14, 9, 14, 9)
        tbl.setSpacing(10)

        brand = QLabel("♫  ROBLOX PIANO STUDIO")
        brand.setObjectName("brand")
        tbl.addWidget(brand)

        sub = QLabel(f"Multi-Source · {len(self.lib.builtin_songs)}+ Built-in + BitMidi + Custom")
        sub.setStyleSheet("color: #64748b; font-size: 11px;")
        tbl.addWidget(sub)
        tbl.addStretch()

        for hk_txt in ("F5 Play", "F6 Pause", "F7 Stop"):
            chip = QLabel(hk_txt)
            chip.setObjectName("hotkeyChip")
            tbl.addWidget(chip)

        self._status_lbl = QLabel("Ready")
        self._status_lbl.setObjectName("statusBadge")
        self._status_lbl.setProperty("state", "idle")
        tbl.addWidget(self._status_lbl)
        outer.addWidget(top_bar)

        # ---- Main Split Body ----
        splitter = QSplitter(Qt.Orientation.Horizontal)
        splitter.setHandleWidth(8)

        # ---- Left Sidebar: Multi-Source Song Browser ----
        left = QFrame()
        left.setObjectName("panel")
        ll = QVBoxLayout(left)
        ll.setContentsMargins(12, 12, 12, 12)
        ll.setSpacing(8)

        # Segmented Source Tabs
        src_row = QHBoxLayout()
        src_row.setSpacing(4)
        self._src_btns: List[QPushButton] = []
        for idx, label in enumerate(("All 557+", "★ Favs", "Custom", "BitMidi", "GitHub")):
            b = QPushButton(label)
            b.setProperty("pill", True)
            b.setProperty("active", idx == 0)
            b.clicked.connect(lambda _=False, i=idx: self._set_source_mode(i))
            self._src_btns.append(b)
            src_row.addWidget(b)
        ll.addLayout(src_row)

        # Search / online query bar
        srow = QHBoxLayout()
        srow.setSpacing(6)
        self._search_edit = QLineEdit()
        self._search_edit.setClearButtonEnabled(True)
        self._search_edit.setPlaceholderText("Search 557+ songs by name (Interstellar, Rush E, Anime)...")
        srow.addWidget(self._search_edit, stretch=1)
        self._fetch_btn = QPushButton("Search")
        self._fetch_btn.setObjectName("accentBtn")
        self._fetch_btn.setVisible(False)
        srow.addWidget(self._fetch_btn)
        ll.addLayout(srow)

        # GitHub repo selector row
        self._gh_row = QWidget()
        ghl = QHBoxLayout(self._gh_row)
        ghl.setContentsMargins(0, 0, 0, 0)
        self._gh_combo = QComboBox()
        self._gh_combo.setEditable(True)
        self._gh_combo.addItems([
            "sanguine6660/VirtualPianoRobloxPlayer",
            "Flux-x/VirtualPiano-Auto-Player",
            "DayLime/VP-Autoplayer",
            "rbayuokt/roblox-virtual-piano-player",
        ])
        ghl.addWidget(self._gh_combo, stretch=1)
        self._gh_row.setVisible(False)
        ll.addWidget(self._gh_row)

        self._count_lbl = QLabel("0 songs")
        self._count_lbl.setStyleSheet("color: #64748b; font-size: 11px; padding-left: 2px;")
        ll.addWidget(self._count_lbl)

        self._song_list = QListWidget()
        self._song_list.setMouseTracking(True)
        self._song_list.setItemDelegate(SongItemDelegate(self.lib, self._song_list))
        ll.addWidget(self._song_list, stretch=1)

        lbtns = QHBoxLayout()
        lbtns.setSpacing(6)
        self._new_custom_btn = QPushButton("+ New")
        self._import_btn = QPushButton("Import .mid/.txt")
        self._del_custom_btn = QPushButton("Delete")
        lbtns.addWidget(self._new_custom_btn)
        lbtns.addWidget(self._import_btn)
        lbtns.addWidget(self._del_custom_btn)
        ll.addLayout(lbtns)

        splitter.addWidget(left)

        # ---- Right Workspace: Now Playing + Transport + Tabs ----
        right = QFrame()
        right.setObjectName("panel")
        rl = QVBoxLayout(right)
        rl.setContentsMargins(14, 12, 14, 12)
        rl.setSpacing(10)

        # Now Playing Card
        np_card = QFrame()
        np_card.setObjectName("card")
        npl = QVBoxLayout(np_card)
        npl.setContentsMargins(12, 10, 12, 10)
        npl.setSpacing(8)

        title_row = QHBoxLayout()
        self._title_edit = QLineEdit("No Song Selected")
        self._title_edit.setStyleSheet(
            "font-size: 16px; font-weight: 700; color: #f8fafc; background: transparent; border: none; padding: 0;"
        )
        title_row.addWidget(self._title_edit, stretch=1)

        self._fav_btn = QPushButton("★")
        self._fav_btn.setObjectName("favBtn")
        self._fav_btn.setProperty("fav", False)
        self._fav_btn.setToolTip("Toggle Favorite")
        title_row.addWidget(self._fav_btn)
        npl.addLayout(title_row)

        self._meta_lbl = QLabel("Source: -  ·  Notes: 0  ·  Duration: 00:00")
        self._meta_lbl.setStyleSheet("color: #94a3b8; font-size: 11px;")
        npl.addWidget(self._meta_lbl)

        # Transport & Output Segmented Controls
        trow = QHBoxLayout()
        trow.setSpacing(8)
        self._play_btn = QPushButton("▶  Play (F5)")
        self._play_btn.setObjectName("playBtn")
        self._pause_btn = QPushButton("⏸  Pause (F6)")
        self._pause_btn.setObjectName("pauseBtn")
        self._stop_btn = QPushButton("■  Stop (F7)")
        self._stop_btn.setObjectName("stopBtn")
        self._stop_btn.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        trow.addWidget(self._play_btn)
        trow.addWidget(self._pause_btn)
        trow.addWidget(self._stop_btn)

        trow.addStretch()

        self._out_btns: List[QPushButton] = []
        for idx, (label, mode_val) in enumerate(
            (("Roblox", "Roblox Keyboard"), ("Audio", "Audio Preview"), ("Both", "Both"))
        ):
            ob = QPushButton(label)
            ob.setProperty("pill", True)
            ob.setProperty("active", idx == 0)
            ob.clicked.connect(lambda _=False, m=mode_val, i=idx: self._set_output_mode(m, i))
            self._out_btns.append(ob)
            trow.addWidget(ob)

        self._delay_cb = QComboBox()
        self._delay_cb.addItems(["0s delay", "2s delay", "3s delay", "5s delay"])
        self._delay_cb.setCurrentText("3s delay")
        trow.addWidget(self._delay_cb)
        npl.addLayout(trow)

        # Seek Timeline
        prow = QHBoxLayout()
        prow.setSpacing(10)
        self._time_cur = QLabel("00:00")
        self._time_cur.setFont(QFont("Consolas", 10, QFont.Weight.Bold))
        self._time_cur.setStyleSheet("color: #38bdf8;")
        self._seek_slider = QSlider(Qt.Orientation.Horizontal)
        self._seek_slider.setRange(0, 1000)
        self._time_tot = QLabel("00:00")
        self._time_tot.setFont(QFont("Consolas", 10))
        self._time_tot.setStyleSheet("color: #94a3b8;")
        prow.addWidget(self._time_cur)
        prow.addWidget(self._seek_slider, stretch=1)
        prow.addWidget(self._time_tot)
        npl.addLayout(prow)

        rl.addWidget(np_card)

        # Tabbed Workspace: Sheet Editor / Playback Tuning
        tabs = QTabWidget()

        # Tab 1: Sheet & Live View
        tab_sheet = QWidget()
        tsl = QVBoxLayout(tab_sheet)
        tsl.setContentsMargins(0, 4, 0, 0)
        tsl.setSpacing(8)

        erow = QHBoxLayout()
        erow.setSpacing(6)
        hint = QLabel("Live Virtual Piano Sheet (click Play or edit directly)")
        hint.setStyleSheet("color: #64748b; font-size: 11px;")
        erow.addWidget(hint)
        erow.addStretch()
        self._apply_btn = QPushButton("Apply Edits")
        self._tr_bake_btn = QPushButton("Bake Transpose")
        self._save_custom_btn = QPushButton("Save as Custom")
        self._save_custom_btn.setObjectName("accentBtn")
        erow.addWidget(self._apply_btn)
        erow.addWidget(self._tr_bake_btn)
        erow.addWidget(self._save_custom_btn)
        tsl.addLayout(erow)

        self._sheet_edit = QPlainTextEdit()
        self._sheet_edit.setObjectName("sheetEditor")
        self._sheet_edit.setFont(QFont("Consolas", 11))
        self._sheet_edit.setPlaceholderText(
            "Paste or compose Roblox Virtual Piano notation...\n"
            "Example:\n; Tempo: 120\n[e6] [t8] [y9] u | [i4] o p a"
        )
        tsl.addWidget(self._sheet_edit, stretch=1)
        tabs.addTab(tab_sheet, "Sheet & Custom Editor")

        # Tab 2: Playback & Tuning Cards
        tab_tune = QWidget()
        grid = QGridLayout(tab_tune)
        grid.setContentsMargins(0, 6, 0, 0)
        grid.setSpacing(10)

        # Card A: Tempo & Speed
        card_tempo = QFrame()
        card_tempo.setObjectName("card")
        ctl = QVBoxLayout(card_tempo)
        ctl.setContentsMargins(14, 12, 14, 12)
        ctl.setSpacing(10)
        h_t = QLabel("Tempo & Speed")
        h_t.setStyleSheet("font-size: 13px; font-weight: 700; color: #38bdf8;")
        ctl.addWidget(h_t)

        self._speed_lbl = QLabel("Speed Multiplier: 1.00x")
        ctl.addWidget(self._speed_lbl)
        self._speed_slider = QSlider(Qt.Orientation.Horizontal)
        self._speed_slider.setRange(25, 225)
        self._speed_slider.setValue(100)
        ctl.addWidget(self._speed_slider)

        sp_presets = QHBoxLayout()
        for sp_val in (0.75, 1.00, 1.25, 1.50):
            pb = QPushButton(f"{sp_val:.2f}x")
            pb.setProperty("pill", True)
            pb.clicked.connect(lambda _=False, v=int(sp_val * 100): self._speed_slider.setValue(v))
            sp_presets.addWidget(pb)
        ctl.addLayout(sp_presets)

        bpm_row = QHBoxLayout()
        bpm_row.addWidget(QLabel("Song BPM:"))
        self._bpm_spin = QSpinBox()
        self._bpm_spin.setRange(30, 320)
        self._bpm_spin.setValue(120)
        bpm_row.addWidget(self._bpm_spin)
        reset_bpm_btn = QPushButton("Reset BPM")
        reset_bpm_btn.clicked.connect(
            lambda: self._bpm_spin.setValue(self._current_song.bpm if self._current_song else 120)
        )
        bpm_row.addWidget(reset_bpm_btn)
        ctl.addLayout(bpm_row)
        ctl.addStretch()
        grid.addWidget(card_tempo, 0, 0)

        # Card B: Pitch, Humanization & Sustain
        card_feel = QFrame()
        card_feel.setObjectName("card")
        cfl = QVBoxLayout(card_feel)
        cfl.setContentsMargins(14, 12, 14, 12)
        cfl.setSpacing(10)
        h_f = QLabel("Pitch & Humanization")
        h_f.setStyleSheet("font-size: 13px; font-weight: 700; color: #4ade80;")
        cfl.addWidget(h_f)

        self._tr_lbl = QLabel("Transpose: 0 semitones")
        cfl.addWidget(self._tr_lbl)
        self._tr_slider = QSlider(Qt.Orientation.Horizontal)
        self._tr_slider.setRange(-12, 12)
        self._tr_slider.setValue(0)
        cfl.addWidget(self._tr_slider)

        tr_presets = QHBoxLayout()
        for tr_v in (-12, -5, 0, 5, 12):
            tb = QPushButton(f"{tr_v:+d}" if tr_v != 0 else "0")
            tb.setProperty("pill", True)
            tb.clicked.connect(lambda _=False, v=tr_v: self._tr_slider.setValue(v))
            tr_presets.addWidget(tb)
        cfl.addLayout(tr_presets)

        self._hum_lbl = QLabel("Humanize Jitter: 6ms")
        cfl.addWidget(self._hum_lbl)
        self._hum_slider = QSlider(Qt.Orientation.Horizontal)
        self._hum_slider.setRange(0, 25)
        self._hum_slider.setValue(6)
        cfl.addWidget(self._hum_slider)

        self._arp_lbl = QLabel("Arpeggio Spread: 20ms")
        cfl.addWidget(self._arp_lbl)
        self._arp_slider = QSlider(Qt.Orientation.Horizontal)
        self._arp_slider.setRange(8, 45)
        self._arp_slider.setValue(20)
        cfl.addWidget(self._arp_slider)

        self._sustain_chk = QCheckBox("Auto-Sustain Pedal (Space)")
        cfl.addWidget(self._sustain_chk)
        cfl.addStretch()
        grid.addWidget(card_feel, 0, 1)

        tabs.addTab(tab_tune, "Playback & Tuning")
        rl.addWidget(tabs, stretch=1)

        splitter.addWidget(right)
        splitter.setSizes([380, 740])
        outer.addWidget(splitter, stretch=1)

        # ---- Bottom Live Piano Deck ----
        piano_frame = QFrame()
        piano_frame.setObjectName("panel")
        pfl = QVBoxLayout(piano_frame)
        pfl.setContentsMargins(10, 6, 10, 8)
        pfl.setSpacing(4)

        phead = QHBoxLayout()
        phead.addWidget(QLabel("61-Key Roblox Virtual Piano (click any key to audition)"))
        phead.addStretch()
        self._active_notes_lbl = QLabel("Keys: -")
        self._active_notes_lbl.setFont(QFont("Consolas", 10, QFont.Weight.Bold))
        self._active_notes_lbl.setStyleSheet("color: #4ade80;")
        phead.addWidget(self._active_notes_lbl)
        pfl.addLayout(phead)

        self._piano = PianoVisualizer()
        pfl.addWidget(self._piano)
        outer.addWidget(piano_frame)

        self.setCentralWidget(central)

    def _connect_signals(self) -> None:
        self._search_edit.textChanged.connect(self._on_search_changed)
        self._search_edit.returnPressed.connect(self._on_fetch_clicked)
        self._fetch_btn.clicked.connect(self._on_fetch_clicked)
        self._song_list.itemClicked.connect(self._on_song_clicked)

        self._new_custom_btn.clicked.connect(self._on_new_custom)
        self._import_btn.clicked.connect(self._on_import_file)
        self._del_custom_btn.clicked.connect(self._on_delete_custom)
        self._fav_btn.clicked.connect(self._on_toggle_fav)

        self._play_btn.clicked.connect(self._on_play)
        self._pause_btn.pressed.connect(self.player.pause)
        self._stop_btn.pressed.connect(self.player.stop)
        self._stop_btn.clicked.connect(self.player.stop)

        self._delay_cb.currentTextChanged.connect(
            lambda v: setattr(self.player, "countdown_sec", int(v.split("s")[0]))
        )
        self._speed_slider.valueChanged.connect(self._on_speed_changed)
        self._bpm_spin.valueChanged.connect(self._on_bpm_changed)
        self._tr_slider.valueChanged.connect(self._on_transpose_changed)
        self._hum_slider.valueChanged.connect(self._on_humanize_changed)
        self._arp_slider.valueChanged.connect(self._on_arpeggio_changed)
        self._sustain_chk.toggled.connect(lambda v: setattr(self.player, "sustain_enabled", v))

        self._seek_slider.sliderPressed.connect(lambda: setattr(self, "_seeking", True))
        self._seek_slider.sliderReleased.connect(self._on_seek_released)

        self._apply_btn.clicked.connect(self._reparse_editor)
        self._tr_bake_btn.clicked.connect(self._bake_transpose)
        self._save_custom_btn.clicked.connect(self._on_save_custom)

        self._piano.key_clicked.connect(self._on_piano_key_clicked)

        self.player.state_changed.connect(self._set_status_badge)
        self.player.progress_updated.connect(self._on_progress)
        self.player.finished.connect(self._on_finished)

    def _repolish(self, widget: QWidget) -> None:
        widget.style().unpolish(widget)
        widget.style().polish(widget)

    def _set_status_badge(self, text: str) -> None:
        self._status_lbl.setText(text)
        low = text.lower()
        if "playing" in low:
            st = "playing"
        elif "paused" in low or "focus" in low:
            st = "paused"
        elif "searching" in low or "fetching" in low or "downloading" in low:
            st = "busy"
        else:
            st = "idle"
        self._status_lbl.setProperty("state", st)
        self._repolish(self._status_lbl)

    def _set_output_mode(self, mode_val: str, active_idx: int) -> None:
        self.player.output_mode = mode_val
        for i, btn in enumerate(self._out_btns):
            btn.setProperty("active", i == active_idx)
            self._repolish(btn)

    def _set_source_mode(self, idx: int) -> None:
        self._source_mode = idx
        for i, btn in enumerate(self._src_btns):
            btn.setProperty("active", i == idx)
            self._repolish(btn)

        is_bitmidi = idx == 3
        is_github = idx == 4
        self._fetch_btn.setVisible(is_bitmidi or is_github)
        self._gh_row.setVisible(is_github)
        if is_bitmidi:
            self._fetch_btn.setText("Search BitMidi")
            self._search_edit.setPlaceholderText("Search BitMidi by song name (e.g. megalovania, moonlight)...")
        elif is_github:
            self._fetch_btn.setText("Load Repo")
            self._search_edit.setPlaceholderText("Filter fetched GitHub sheets...")
        elif idx == 1:
            self._search_edit.setPlaceholderText("Search starred favorites...")
        elif idx == 2:
            self._search_edit.setPlaceholderText("Search custom songs...")
        else:
            self._search_edit.setPlaceholderText("Search 557+ songs by name (Interstellar, Rush E, Anime)...")
        self._refresh_song_list()

    def _on_search_changed(self, _text: str) -> None:
        if self._source_mode != 3:
            self._refresh_song_list()

    def _refresh_song_list(self) -> None:
        idx = self._source_mode
        q = self._search_edit.text().strip().lower()

        if idx == 0:
            pool = self.lib.builtin_songs
        elif idx == 1:
            all_known = self.lib.custom_songs + self.lib.builtin_songs
            pool = [s for s in all_known if self.lib.is_favorite(s.id)]
        elif idx == 2:
            pool = self.lib.custom_songs
        elif idx == 3:
            pool = self._bitmidi_cache
        else:
            pool = self._github_cache

        if q:
            words = q.split()
            filtered = [
                s for s in pool
                if all(w in s.title.lower() or w in s.source.lower() or w in s.difficulty.lower() for w in words)
            ]
        else:
            filtered = list(pool)

        self._displayed_songs = filtered
        self._song_list.clear()
        for s in filtered:
            item = QListWidgetItem()
            item.setData(Qt.ItemDataRole.UserRole, s)
            self._song_list.addItem(item)
        self._count_lbl.setText(f"{len(filtered)} songs")

    def _on_fetch_clicked(self) -> None:
        if self._source_mode == 3:
            query = self._search_edit.text().strip()
            if not query:
                return
            self._set_status_badge("Searching BitMidi...")
            self._fetch_btn.setEnabled(False)
            task = FetchTask(lambda: self.lib.search_bitmidi(query))
            task.done.connect(lambda res, err: self._on_bitmidi_results(res, err, task))
            self._active_tasks.append(task)
            task.start()
        elif self._source_mode == 4:
            repo = self._gh_combo.currentText().strip()
            if not repo:
                return
            self._set_status_badge("Fetching GitHub...")
            self._fetch_btn.setEnabled(False)
            task = FetchTask(lambda: self.lib.fetch_github_sheets(repo))
            task.done.connect(lambda res, err: self._on_github_results(res, err, task))
            self._active_tasks.append(task)
            task.start()

    def _on_bitmidi_results(self, res, err: str, task: FetchTask) -> None:
        self._fetch_btn.setEnabled(True)
        if task in self._active_tasks:
            self._active_tasks.remove(task)
        if err:
            self._set_status_badge("BitMidi Error")
            QMessageBox.warning(self, "BitMidi Search Failed", err)
            return
        self._bitmidi_cache = res or []
        self._set_status_badge(f"Found {len(self._bitmidi_cache)} MIDIs")
        self._refresh_song_list()

    def _on_github_results(self, res, err: str, task: FetchTask) -> None:
        self._fetch_btn.setEnabled(True)
        if task in self._active_tasks:
            self._active_tasks.remove(task)
        if err:
            self._set_status_badge("GitHub Error")
            QMessageBox.warning(self, "GitHub Fetch Failed", err)
            return
        self._github_cache = res or []
        self._set_status_badge(f"Loaded {len(self._github_cache)} Sheets")
        self._refresh_song_list()

    def _on_song_clicked(self, item: QListWidgetItem) -> None:
        song: SongEntry = item.data(Qt.ItemDataRole.UserRole)
        if song is None:
            return
        if song.source == "BitMidi" and not song.sheet:
            self._set_status_badge("Downloading MIDI...")
            task = FetchTask(lambda: (self.lib.materialize_bitmidi_song(song), song)[1])
            task.done.connect(lambda res, err: self._on_midi_materialized(res, err, task))
            self._active_tasks.append(task)
            task.start()
            return
        self._select_song(song)

    def _on_midi_materialized(self, res, err: str, task: FetchTask) -> None:
        if task in self._active_tasks:
            self._active_tasks.remove(task)
        if err or res is None:
            self._set_status_badge("Download Failed")
            QMessageBox.warning(self, "BitMidi Download Failed", err or "Unknown error")
            return
        self._select_song(res)

    def _update_fav_btn(self) -> None:
        is_fav = bool(self._current_song and self.lib.is_favorite(self._current_song.id))
        self._fav_btn.setProperty("fav", is_fav)
        self._repolish(self._fav_btn)

    def _on_toggle_fav(self) -> None:
        if not self._current_song:
            return
        self.lib.toggle_favorite(self._current_song.id)
        self._update_fav_btn()
        self._song_list.viewport().update()
        if self._source_mode == 1:
            self._refresh_song_list()

    def _select_song(self, song: SongEntry) -> None:
        self.player.stop()
        self._current_song = song
        self._title_edit.setText(song.title)
        self._update_fav_btn()

        self._bpm_spin.blockSignals(True)
        self._bpm_spin.setValue(song.bpm)
        self._bpm_spin.blockSignals(False)

        self._tr_slider.blockSignals(True)
        self._tr_slider.setValue(max(-12, min(12, song.transpose)))
        self._tr_slider.blockSignals(False)
        self._tr_lbl.setText(f"Transpose: {self._tr_slider.value():+d} semitones")
        self.player.transpose = self._tr_slider.value()

        self._sheet_edit.setPlainText(song.sheet)
        self._reparse_editor()
        self._set_status_badge("Ready")

    def _reparse_editor(self) -> None:
        text = self._sheet_edit.toPlainText()
        bpm = self._bpm_spin.value()
        self._parsed = parse_vp_sheet(text, bpm_override=bpm)
        self.player.load_events(self._parsed.events, self._parsed.duration_sec)
        src = self._current_song.source if self._current_song else "Custom"
        diff = self._current_song.difficulty if self._current_song else "Custom"
        self._meta_lbl.setText(
            f"Source: {src}  ·  Difficulty: {diff}  ·  Notes: {len(self._parsed.events)}  ·  Duration: {fmt_time(self._parsed.duration_sec)}"
        )
        self._time_cur.setText("00:00")
        self._time_tot.setText(fmt_time(self._parsed.duration_sec))
        self._seek_slider.setValue(0)
        self._sheet_edit.setExtraSelections([])
        self._active_notes_lbl.setText("Keys: -")

    def _on_play(self) -> None:
        if not self._parsed or not self._parsed.events:
            self._reparse_editor()
        self.player.play()

    def _on_finished(self) -> None:
        self._piano.set_active_keys("")
        self._active_notes_lbl.setText("Keys: -")

    def _on_speed_changed(self, val: int) -> None:
        sp = val / 100.0
        self.player.speed = sp
        self._speed_lbl.setText(f"Speed Multiplier: {sp:.2f}x")

    def _on_bpm_changed(self, _val: int) -> None:
        if not self.player.is_playing():
            self._reparse_editor()

    def _on_transpose_changed(self, val: int) -> None:
        self.player.transpose = val
        self._tr_lbl.setText(f"Transpose: {val:+d} semitones" if val else "Transpose: 0 semitones")

    def _on_humanize_changed(self, val: int) -> None:
        self.player.humanize_ms = val
        self._hum_lbl.setText(f"Humanize Jitter: {val}ms")

    def _on_arpeggio_changed(self, val: int) -> None:
        self.player.arpeggio_ms = val
        self._arp_lbl.setText(f"Arpeggio Spread: {val}ms")

    def _on_seek_released(self) -> None:
        self._seeking = False
        self.player.seek_ratio(self._seek_slider.value() / 1000.0)

    def _on_progress(self, cur_s: float, tot_s: float, keys: str, span0: int, span1: int) -> None:
        if not self.player.is_playing() and cur_s > 0:
            return
        self._time_cur.setText(fmt_time(cur_s))
        self._time_tot.setText(fmt_time(tot_s))
        if not self._seeking and tot_s > 0:
            self._seek_slider.setValue(int(min(1000, max(0, (cur_s / tot_s) * 1000))))
        self._piano.set_active_keys(keys)

        if keys:
            notes = [f"{ch} ({midi_to_note_name(CHAR_TO_MIDI[ch])})" for ch in keys if ch in CHAR_TO_MIDI]
            self._active_notes_lbl.setText("Keys: " + "  ".join(notes[:6]))
        else:
            self._active_notes_lbl.setText("Keys: -")

        if span1 > span0:
            cur = self._sheet_edit.textCursor()
            cur.setPosition(span0)
            cur.setPosition(span1, QTextCursor.MoveMode.KeepAnchor)
            sel = QTextEdit.ExtraSelection()
            fmt = QTextCharFormat()
            fmt.setBackground(QColor("#166534"))
            fmt.setForeground(QColor("#ffffff"))
            sel.format = fmt
            sel.cursor = cur
            self._sheet_edit.setExtraSelections([sel])
            self._sheet_edit.setTextCursor(cur)
        elif cur_s == 0.0 and not keys:
            self._sheet_edit.setExtraSelections([])

    def _on_piano_key_clicked(self, ch: str) -> None:
        self.player._synth.play_keys(ch, hold_sec=0.35)
        self._piano.set_active_keys(ch)
        if ch in CHAR_TO_MIDI:
            self._active_notes_lbl.setText(f"Keys: {ch} ({midi_to_note_name(CHAR_TO_MIDI[ch])})")

    def _bake_transpose(self) -> None:
        tr = self._tr_slider.value()
        if tr == 0:
            return
        text = self._sheet_edit.toPlainText()
        out = []
        in_comment = False
        for ch in text:
            if ch in (";", "#") and (not out or out[-1] == "\n"):
                in_comment = True
            if ch == "\n":
                in_comment = False
            out.append(ch if in_comment else transpose_char(ch, tr))
        self._sheet_edit.setPlainText("".join(out))
        self._tr_slider.setValue(0)
        self._reparse_editor()

    def _on_new_custom(self) -> None:
        title, ok = QInputDialog.getText(self, "New Custom Song", "Song Name:")
        if not ok or not title.strip():
            return
        template = f"; {title.strip()}\n; Tempo: 120\n\nt y u i o p a s"
        entry = self.lib.save_custom_song(title.strip(), template, bpm=120, transpose=0)
        self._set_source_mode(2)
        self._refresh_song_list()
        self._select_song(entry)

    def _on_save_custom(self) -> None:
        title = self._title_edit.text().strip() or "Custom Song"
        sheet = self._sheet_edit.toPlainText()
        existing_id = self._current_song.id if (self._current_song and self._current_song.is_custom) else ""
        entry = self.lib.save_custom_song(
            title=title,
            sheet=sheet,
            bpm=self._bpm_spin.value(),
            transpose=self._tr_slider.value(),
            existing_id=existing_id,
        )
        self._current_song = entry
        if self._source_mode == 2:
            self._refresh_song_list()
        self._set_status_badge("Saved Custom!")

    def _on_delete_custom(self) -> None:
        item = self._song_list.currentItem()
        if not item:
            return
        song: SongEntry = item.data(Qt.ItemDataRole.UserRole)
        if not song or not song.is_custom:
            QMessageBox.information(self, "Info", "Only Custom Songs can be deleted.")
            return
        if self.lib.delete_custom_song(song.id):
            self._refresh_song_list()
            self._set_status_badge("Deleted")

    def _on_import_file(self) -> None:
        path, _ = QFileDialog.getOpenFileName(
            self, "Import MIDI or Sheet", "", "Piano Files (*.mid *.midi *.txt);;All Files (*)"
        )
        if not path:
            return
        try:
            entry = self.lib.import_local_file(path)
            saved = self.lib.save_custom_song(entry.title, entry.sheet, bpm=entry.bpm, transpose=entry.transpose)
            self._set_source_mode(2)
            self._refresh_song_list()
            self._select_song(saved)
        except Exception as exc:
            QMessageBox.warning(self, "Import Failed", str(exc))

    def closeEvent(self, event) -> None:
        self.player.shutdown()
        super().closeEvent(event)


def main() -> int:
    app = QApplication(sys.argv)
    win = PianoStudioWindow()

    u32 = ctypes.windll.user32
    registered = []
    for hid, mods, vk in (
        (HK_PLAY, MOD_NOREPEAT, VK_F5),
        (HK_PLAY_SHIFT, MOD_SHIFT | MOD_NOREPEAT, VK_F5),
        (HK_PAUSE, MOD_NOREPEAT, VK_F6),
        (HK_PAUSE_SHIFT, MOD_SHIFT | MOD_NOREPEAT, VK_F6),
        (HK_STOP, MOD_NOREPEAT, VK_F7),
        (HK_STOP_SHIFT, MOD_SHIFT | MOD_NOREPEAT, VK_F7),
    ):
        try:
            if u32.RegisterHotKey(None, hid, mods, vk):
                registered.append(hid)
        except Exception:
            pass

    hk_filter = GlobalHotkeyFilter(win._on_play, win.player.pause, win.player.stop)
    if registered:
        app.installNativeEventFilter(hk_filter)

    win.show()
    code = app.exec()
    for hid in registered:
        try:
            u32.UnregisterHotKey(None, hid)
        except Exception:
            pass
    return code


if __name__ == "__main__":
    sys.exit(main())
