"""Main desktop application: floating control bar, tray icon, global hotkeys, overlay, auto-play,
and the embedded website dashboard served from the bundled ``site/`` directory."""
import ctypes
import json
import random
import sys
import time
import traceback
from ctypes import wintypes

# Enable DPI awareness before Qt/ONNX load so mss pixels and SendInput clicks share coordinates.
from mouse_control import AutoPlayer, PlayResult, enable_dpi_awareness

enable_dpi_awareness()

# Import vision/onnxruntime BEFORE PyQt6 to avoid Windows DLL initialization conflicts.
from vision import BoardDetector  # noqa: E402

import mss  # noqa: E402
from PyQt6.QtCore import QAbstractNativeEventFilter, QRect, Qt, QTimer, QUrl, pyqtSignal  # noqa: E402
from PyQt6.QtGui import (  # noqa: E402
    QColor,
    QDesktopServices,
    QFont,
    QGuiApplication,
    QIcon,
    QPainter,
    QPixmap,
)
from PyQt6.QtWidgets import (  # noqa: E402
    QApplication,
    QCheckBox,
    QComboBox,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QMainWindow,
    QMenu,
    QPushButton,
    QSlider,
    QSystemTrayIcon,
    QVBoxLayout,
    QWidget,
)

from freefall_agent import PROVIDERS as FREEFALL_PROVIDERS, FreefallAgent, record_voice_wav, transcribe_wav_windows_sapi  # noqa: E402
from overlay import (  # noqa: E402
    WDA_EXCLUDEFROMCAPTURE,
    WDA_MONITOR,
    CaptureExclusionFilter,
    OverlayWindow,
    apply_win32_window_flags,
    get_window_display_affinity,
)
from site_server import DashboardServer  # noqa: E402
from worker import ScreenWorker  # noqa: E402

WM_HOTKEY = 0x0312
HOTKEY_TOGGLE_ID = 1
HOTKEY_AUTO_ID = 3
HOTKEY_FREEFALL_ID = 5
VK_F8 = 0x77
VK_F9 = 0x78
VK_F10 = 0x79


class GlobalHotkeyFilter(QAbstractNativeEventFilter):
    def __init__(self, on_toggle, on_auto=None, on_freefall=None):
        super().__init__()
        self._on_toggle = on_toggle
        self._on_auto = on_auto
        self._on_freefall = on_freefall

    def nativeEventFilter(self, eventType, message):
        if eventType == b"windows_generic_MSG":
            msg = wintypes.MSG.from_address(int(message))
            if msg.message == WM_HOTKEY:
                if msg.wParam in (HOTKEY_TOGGLE_ID, HOTKEY_TOGGLE_ID + 1):
                    self._on_toggle()
                    return True, 0
                if self._on_auto is not None and msg.wParam in (HOTKEY_AUTO_ID, HOTKEY_AUTO_ID + 1):
                    self._on_auto()
                    return True, 0
                if self._on_freefall is not None and msg.wParam in (HOTKEY_FREEFALL_ID, HOTKEY_FREEFALL_ID + 1):
                    self._on_freefall()
                    return True, 0
        return False, 0


def make_app_icon() -> QIcon:
    from paths import asset_path

    ico = asset_path("app.ico")
    if ico.is_file():
        loaded = QIcon(str(ico))
        if not loaded.isNull():
            return loaded
    pix = QPixmap(64, 64)
    pix.fill(Qt.GlobalColor.transparent)
    p = QPainter(pix)
    p.setRenderHint(QPainter.RenderHint.Antialiasing)
    p.setBrush(QColor("#0f172a"))
    p.setPen(QColor("#22c55e"))
    p.drawRoundedRect(2, 2, 60, 60, 14, 14)
    p.setPen(QColor("#22c55e"))
    p.setFont(QFont("Segoe UI Symbol", 30, QFont.Weight.Bold))
    p.drawText(pix.rect(), Qt.AlignmentFlag.AlignCenter, "♞")
    p.end()
    return QIcon(pix)


class DashboardWindow(QMainWindow):
    """Embedded view of the Universal Board Assist website dashboard (local HTTP server)."""

    def __init__(self, url: str, practice_url: str, icon: QIcon, parent=None):
        super().__init__(parent)
        from pathlib import Path

        from PyQt6.QtWidgets import QFileDialog, QMessageBox, QToolBar
        from PyQt6.QtWebEngineCore import QWebEnginePage, QWebEnginePermission, QWebEngineProfile
        from PyQt6.QtWebEngineWidgets import QWebEngineView

        self._url = practice_url
        self._analysis_url = url
        self._practice_url = practice_url
        self._pending_practice = []
        self._loaded = False
        self._pending_status: dict | None = None
        self._allow_close = False
        self._last_push_sig: str | None = None
        self._last_push_time = 0.0

        self.setWindowTitle("Universal Board Assist — Dashboard")
        self.setWindowIcon(icon)
        self.resize(1280, 880)
        self.setMinimumSize(920, 620)

        class _DashboardPage(QWebEnginePage):
            """Keep remote external links in the system browser."""

            def acceptNavigationRequest(self, nav_url, nav_type, is_main_frame):  # noqa: N802
                host = nav_url.host() or ""
                if nav_url.scheme() in ("http", "https") and host not in ("127.0.0.1", "localhost"):
                    QDesktopServices.openUrl(nav_url)
                    return False
                return super().acceptNavigationRequest(nav_url, nav_type, is_main_frame)

        self._view = QWebEngineView(self)
        self._profile = QWebEngineProfile("InkworkAssistant", self)
        self._page = _DashboardPage(self._profile, self._view)
        practice_origin = QUrl(practice_url)

        def microphone_permission(permission):
            origin = permission.origin()
            practice = self._page.url().path() == "/practice/"
            allowed = (practice and origin.scheme() == practice_origin.scheme()
                       and origin.host() == practice_origin.host() and origin.port() == practice_origin.port()
                       and permission.permissionType() == QWebEnginePermission.PermissionType.MediaAudioCapture)
            if allowed and QMessageBox.question(self, "Microphone", "Allow Freefall to use your microphone?") == QMessageBox.StandardButton.Yes:
                permission.grant()
            else:
                permission.deny()

        def save_download(download):
            path, _ = QFileDialog.getSaveFileName(self, "Save Inkwork download", download.downloadFileName())
            if not path:
                download.cancel()
                return
            file = Path(path)
            download.setDownloadDirectory(str(file.parent))
            download.setDownloadFileName(file.name)
            download.accept()

        self._page.permissionRequested.connect(microphone_permission)
        self._profile.downloadRequested.connect(save_download)
        self._page.renderProcessTerminated.connect(self._on_render_terminated)
        self._view.setPage(self._page)
        self._view.loadFinished.connect(self._on_load_finished)
        self.setCentralWidget(self._view)
        shortcuts = QToolBar("Board views", self)
        shortcuts.setMovable(False)
        shortcuts.addAction("Freefall Practice", self.open_practice)
        shortcuts.addAction("Screen Analysis", self.open_analysis)
        self.addToolBar(shortcuts)
        self._view.load(QUrl(self._url))

    def _on_load_finished(self, ok: bool) -> None:
        self._loaded = bool(ok)
        if ok:
            self._flush_practice_commands()
            if self._pending_status is not None:
                self._flush_status()

    def open_practice(self, command: str = "") -> None:
        if isinstance(command, str) and command:
            self._pending_practice.append(command)
        self.show_and_raise()
        if self._url != self._practice_url:
            self._url = self._practice_url
            self._loaded = False
            self._view.load(QUrl(self._url))
        elif self._loaded:
            self._flush_practice_commands()

    def open_analysis(self) -> None:
        if self._url != self._analysis_url:
            self._url = self._analysis_url
            self._loaded = False
            self._view.load(QUrl(self._url))

    def _flush_practice_commands(self) -> None:
        if self._page.url().path() != "/practice/" or not self._pending_practice:
            return
        commands, self._pending_practice = self._pending_practice, []
        data = json.dumps(commands)
        self._page.runJavaScript(
            "(async () => { const ui = window.InkworkFreefall; if (!ui) return;"
            "if (location.hash !== '#freefall') location.hash = '#freefall'; ui.mount();"
            "for (const command of " + data + ") {"
            "if (command === 'toggle-practice-auto') await ui.setPracticeAutoPlay();"
            "else await ui.runCommand(command); } })();"
        )

    def _on_render_terminated(self, status, exit_code) -> None:
        self._loaded = False
        QTimer.singleShot(600, lambda: self._view.load(QUrl(self._url)))

    def push_status(self, info: dict) -> None:
        """Queue a worker status payload and forward it to the page's scanner bridge."""
        if not isinstance(info, dict):
            return
        stable = {k: v for k, v in info.items() if k != "updated_at"}
        try:
            sig = json.dumps(stable, sort_keys=True, ensure_ascii=False)
        except (TypeError, ValueError):
            sig = repr(stable)
        now = time.perf_counter()
        if sig == self._last_push_sig and (now - self._last_push_time) < 2.5:
            return
        self._last_push_sig = sig
        self._last_push_time = now
        self._pending_status = dict(info)
        if self._loaded:
            self._flush_status()

    def _flush_status(self) -> None:
        info = self._pending_status
        if info is None or not self._loaded:
            return
        try:
            payload = json.dumps(info, ensure_ascii=False)
        except (TypeError, ValueError):
            return
        js = (
            "(function(){try{if(window.BoardAssistDesktop&&window.BoardAssistDesktop.pushStatus)"
            "{window.BoardAssistDesktop.pushStatus(" + payload + ");}}catch(e){}})();"
        )
        self._view.page().runJavaScript(js)

    def show_and_raise(self) -> None:
        self.show()
        self.setWindowState(
            (self.windowState() & ~Qt.WindowState.WindowMinimized) | Qt.WindowState.WindowActive
        )
        self.raise_()
        self.activateWindow()

    def closeEvent(self, event) -> None:
        if self._allow_close:
            super().closeEvent(event)
            return
        # Keep the embedded dashboard alive in the background; reopen from the panel/tray.
        event.ignore()
        self.hide()

    def shutdown(self) -> None:
        self._allow_close = True
        self._view.stop()
        self.close()


class ControlWindow(QMainWindow):
    """Compact dark floating control bar for Universal Board Assist."""

    practice_requested = pyqtSignal(str)
    screen_auto_requested = pyqtSignal(bool)
    screen_auto_changed = pyqtSignal(bool)
    dashboard_requested = pyqtSignal()
    freefall_feedback = pyqtSignal(str)
    freefall_target = pyqtSignal(int, int, str, bool)

    def __init__(self, worker: ScreenWorker, overlay: OverlayWindow, monitors: list):
        super().__init__()
        self._worker = worker
        self._overlay = overlay
        self._monitors = monitors
        self._running = False
        self._screen_auto = False
        self._current_fen = ""
        self._drag_pos = None
        self._freefall_busy = False
        self._freefall_agent = FreefallAgent(
            on_target_overlay=lambda x, y, lbl, dry: self.freefall_target.emit(x, y, lbl, dry),
            on_chess_action=self._handle_freefall_chess_action,
            board_provider=self._worker.current_board,
        )

        self.setWindowTitle("Universal Board Assist")
        self.setWindowFlags(
            Qt.WindowType.FramelessWindowHint | Qt.WindowType.WindowStaysOnTopHint | Qt.WindowType.Tool
        )
        self.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground, True)
        self.setFixedWidth(326)

        self._build_ui()
        self.show()
        self.move(28, 28)
        self._ensure_stealth()

        self._stealth_timer = QTimer(self)
        self._stealth_timer.timeout.connect(self._watchdog_stealth)
        self._stealth_timer.start(1500)

        self._worker.overlay_updated.connect(self._overlay.update_overlay)
        self._worker.overlay_cleared.connect(self._overlay.clear_overlay)
        self._worker.status_updated.connect(self._on_status)
        self.freefall_feedback.connect(self._on_freefall_feedback)
        self.freefall_target.connect(self._on_freefall_target)
        self.screen_auto_requested.connect(self.set_screen_auto)

    def _ensure_stealth(self) -> int:
        aff_ctrl = apply_win32_window_flags(
            self, clickthrough=False, exclude_from_capture=True, tool_window=True
        )
        aff_ov = self._overlay.ensure_stealth()
        self._update_stealth_badge(aff_ctrl, aff_ov)
        return min(aff_ctrl, aff_ov)

    def _watchdog_stealth(self) -> None:
        try:
            c_aff = get_window_display_affinity(int(self.winId()))
            o_aff = get_window_display_affinity(int(self._overlay.winId()))
            if c_aff not in (WDA_EXCLUDEFROMCAPTURE, WDA_MONITOR) or o_aff not in (
                WDA_EXCLUDEFROMCAPTURE,
                WDA_MONITOR,
            ):
                self._ensure_stealth()
            else:
                self._update_stealth_badge(c_aff, o_aff)
        except Exception:
            pass

    def _update_stealth_badge(self, c_aff: int, o_aff: int) -> None:
        if not hasattr(self, "_stealth_lbl"):
            return
        if c_aff == WDA_EXCLUDEFROMCAPTURE and o_aff == WDA_EXCLUDEFROMCAPTURE:
            self._stealth_lbl.setText("Hidden")
            self._stealth_lbl.setStyleSheet(
                "color: #22c55e; background: rgba(34,197,94,35); border-radius: 4px; padding: 1px 6px; font-size: 10px; font-weight: 700;"
            )
        elif c_aff == WDA_MONITOR or o_aff == WDA_MONITOR:
            self._stealth_lbl.setText("Blackout")
            self._stealth_lbl.setStyleSheet(
                "color: #f59e0b; background: rgba(245,158,11,35); border-radius: 4px; padding: 1px 6px; font-size: 10px; font-weight: 700;"
            )
        else:
            self._stealth_lbl.setText("Exposed")
            self._stealth_lbl.setStyleSheet(
                "color: #ef4444; background: rgba(239,68,68,35); border-radius: 4px; padding: 1px 6px; font-size: 10px; font-weight: 700;"
            )

    def showEvent(self, event) -> None:
        super().showEvent(event)
        self._ensure_stealth()

    def _build_ui(self) -> None:
        container = QWidget(self)
        container.setObjectName("card")
        container.setStyleSheet(
            """
            QWidget#card {
                background-color: rgba(10, 17, 34, 244);
                border: 1px solid rgba(124, 147, 255, 85);
                border-radius: 14px;
                color: #eef3fb;
                font-family: 'Segoe UI';
                font-size: 12px;
            }
            QLabel { color: #cbd5e1; }
            QLabel#title { color: #f8fafc; font-size: 14px; font-weight: 700; letter-spacing: -0.2px; }
            QLabel#status { color: #5ad1c8; font-weight: 600; }
            QLabel#bm { color: #34d399; font-size: 15px; font-weight: 700; }
            QPushButton {
                background-color: #16233d;
                color: #e2e8f0;
                border: 1px solid #2b3c5e;
                border-radius: 7px;
                padding: 5px 9px;
                font-weight: 600;
            }
            QPushButton:hover { background-color: #24365b; border-color: #4f66e8; }
            QPushButton[active="true"] {
                background-color: #5a71f0;
                border-color: #8ea0eb;
                color: #ffffff;
            }
            QPushButton#startBtn {
                background-color: #22c55e;
                color: #052e16;
                border: none;
                padding: 7px;
                font-size: 13px;
                font-weight: 700;
            }
            QPushButton#startBtn[running="true"] {
                background-color: #ef4444;
                color: #ffffff;
            }
            QPushButton#autoBtn[active="true"] {
                background-color: #0d9488;
                border-color: #34d399;
                color: #ecfdf5;
            }
            QPushButton#dashBtn {
                background-color: #3b52d4;
                border-color: #647cff;
                color: #eff6ff;
                padding: 7px;
            }
            QPushButton#dashBtn:hover { background-color: #4f66e8; }
            QComboBox {
                background-color: #16233d;
                color: #f8fafc;
                border: 1px solid #2b3c5e;
                border-radius: 6px;
                padding: 3px 6px;
            }
            QCheckBox { color: #cbd5e1; spacing: 6px; }
            """
        )

        root = QVBoxLayout(container)
        root.setContentsMargins(12, 10, 12, 12)
        root.setSpacing(8)

        # Header / drag bar
        hdr = QHBoxLayout()
        title = QLabel("Universal Board Assist")
        title.setObjectName("title")
        hdr.addWidget(title)
        self._stealth_lbl = QLabel("Hidden")
        self._stealth_lbl.setToolTip("Excluded from screen recording via Win32 WDA_EXCLUDEFROMCAPTURE")
        hdr.addWidget(self._stealth_lbl)
        hdr.addStretch()

        self._hide_btn = QPushButton("Hide")
        self._hide_btn.setFixedWidth(44)
        self._hide_btn.clicked.connect(self.hide)
        hdr.addWidget(self._hide_btn)

        quit_btn = QPushButton("OFF")
        quit_btn.setFixedWidth(40)
        quit_btn.setToolTip("Emergency Power Off: stop all scanning/auto-play and exit")
        quit_btn.setStyleSheet(
            "background-color: #dc2626; color: #ffffff; border: 1px solid #f87171; border-radius: 7px; padding: 5px 6px; font-weight: 800;"
        )
        quit_btn.clicked.connect(self.emergency_power_off)
        hdr.addWidget(quit_btn)
        root.addLayout(hdr)

        # Live readout
        self._status_lbl = QLabel("Paused (F8 to Start/Stop)")
        self._status_lbl.setObjectName("status")
        root.addWidget(self._status_lbl)

        readout = QHBoxLayout()
        self._bm_lbl = QLabel("Move: -")
        self._bm_lbl.setObjectName("bm")
        self._eval_lbl = QLabel("Eval: -")
        self._depth_lbl = QLabel("Depth: -")
        readout.addWidget(self._bm_lbl)
        readout.addStretch()
        readout.addWidget(self._eval_lbl)
        readout.addWidget(self._depth_lbl)
        root.addLayout(readout)

        self._meta_lbl = QLabel("Side: -  |  Turn: -  |  Conf: -")
        self._meta_lbl.setStyleSheet("color: #94a3b8; font-size: 11px;")
        root.addWidget(self._meta_lbl)

        # Style buttons (default Human = the trained, human-like Aurelia Self Engine policy)
        root.addWidget(QLabel("Style · Aurelia Self Engine"))
        style_row = QHBoxLayout()
        self._style_btns = {}
        for s in ("Human", "Strong", "Max"):
            btn = QPushButton(s)
            btn.setProperty("active", s == "Human")
            btn.clicked.connect(lambda _=False, name=s: self._set_style(name))
            self._style_btns[s] = btn
            style_row.addWidget(btn)
        root.addLayout(style_row)

        # My color & Turn selectors
        row_ct = QHBoxLayout()
        row_ct.addWidget(QLabel("My Side:"))
        self._color_cb = QComboBox()
        self._color_cb.addItems(["Auto", "White", "Black"])
        self._color_cb.currentTextChanged.connect(lambda v: self._worker.update_config(color_mode=v))
        row_ct.addWidget(self._color_cb)

        row_ct.addWidget(QLabel("Turn:"))
        self._turn_cb = QComboBox()
        self._turn_cb.addItems(["Auto", "White", "Black"])
        self._turn_cb.currentTextChanged.connect(lambda v: self._worker.update_config(turn_mode=v))
        row_ct.addWidget(self._turn_cb)
        root.addLayout(row_ct)
        board_row = QHBoxLayout()
        board_row.addWidget(QLabel("Board bottom:"))
        view = QComboBox()
        view.addItem("Auto", "Auto")
        view.addItem("White at bottom", "White")
        view.addItem("Black at bottom", "Black")
        view.setToolTip("Which color is physically at the bottom of the board. Use My Side to choose your pieces.")
        view.currentIndexChanged.connect(lambda _index: self._worker.update_config(board_orientation=view.currentData()))
        board_row.addWidget(view)
        root.addLayout(board_row)

        # Monitor & Lines
        row_ml = QHBoxLayout()
        row_ml.addWidget(QLabel("Screen:"))
        self._mon_cb = QComboBox()
        self._mon_cb.addItem("All Screens", 0)
        for idx, m in enumerate(self._monitors[1:], start=1):
            self._mon_cb.addItem(f"Monitor {idx} ({m['width']}x{m['height']})", idx)
        self._mon_cb.currentIndexChanged.connect(
            lambda _i: self._worker.update_config(monitor_index=int(self._mon_cb.currentData()))
        )
        row_ml.addWidget(self._mon_cb)

        row_ml.addWidget(QLabel("Lines:"))
        self._lines_cb = QComboBox()
        for n in range(1, 6):
            self._lines_cb.addItem(str(n), n)
        self._lines_cb.setCurrentIndex(2)  # default 3 lines for live preview arrows
        self._lines_cb.currentIndexChanged.connect(
            lambda _i: self._worker.update_config(multi_lines=int(self._lines_cb.currentData()))
        )
        row_ml.addWidget(self._lines_cb)
        root.addLayout(row_ml)

        # Checkboxes
        chk_row = QHBoxLayout()
        self._only_turn_chk = QCheckBox("Only My Turn")
        self._only_turn_chk.setChecked(True)
        self._only_turn_chk.toggled.connect(lambda v: self._worker.update_config(only_my_turn=v))
        chk_row.addWidget(self._only_turn_chk)
        engine_lbl = QLabel("100% local self-engine")
        engine_lbl.setStyleSheet("color: #64748b; font-size: 10px;")
        chk_row.addWidget(engine_lbl)
        root.addLayout(chk_row)

        auto_row = QHBoxLayout()
        self._auto_btn = QPushButton("Screen Click: OFF (F9)")
        self._auto_btn.setObjectName("autoBtn")
        self._auto_btn.setCheckable(True)
        self._auto_btn.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        self._auto_btn.setToolTip("Start scanning and click the detected board on your turn. Press F9 to stop.")
        self._auto_btn.clicked.connect(self.set_screen_auto)
        auto_row.addWidget(self._auto_btn, stretch=2)

        self._mouse_cb = QComboBox()
        self._mouse_cb.addItem("Click", "Click")
        self._mouse_cb.addItem("Drag", "Drag")
        self._mouse_cb.setToolTip("Choose how moves are entered on the detected board.")
        self._mouse_cb.currentIndexChanged.connect(
            lambda _index: self._worker.update_config(move_method=self._mouse_cb.currentData())
        )
        auto_row.addWidget(self._mouse_cb, stretch=1)
        root.addLayout(auto_row)

        practice_btn = QPushButton("Practice Auto Play")
        practice_btn.clicked.connect(self.toggle_practice_auto)
        root.addWidget(practice_btn)

        # Opacity slider
        self._op_lbl = QLabel("Arrow Opacity: 70%")
        root.addWidget(self._op_lbl)
        self._op_slider = QSlider(Qt.Orientation.Horizontal)
        self._op_slider.setRange(15, 100)
        self._op_slider.setValue(70)
        self._op_slider.valueChanged.connect(self._on_opacity)
        root.addWidget(self._op_slider)

        # Max depth slider (Aurelia Self Engine search depths are 1..6; 7 = Auto/preset)
        self._depth_s_lbl = QLabel("Max Depth: Auto")
        root.addWidget(self._depth_s_lbl)
        self._depth_slider = QSlider(Qt.Orientation.Horizontal)
        self._depth_slider.setRange(1, 7)
        self._depth_slider.setValue(7)
        self._depth_slider.valueChanged.connect(self._on_depth)
        root.addWidget(self._depth_slider)

        # Start / Copy FEN row
        act_row = QHBoxLayout()
        self._start_btn = QPushButton("Start Scanning (F8)")
        self._start_btn.setObjectName("startBtn")
        self._start_btn.setProperty("running", False)
        self._start_btn.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        self._start_btn.pressed.connect(self.toggle_running)
        act_row.addWidget(self._start_btn, stretch=2)

        copy_btn = QPushButton("Copy FEN")
        copy_btn.clicked.connect(self._copy_fen)
        act_row.addWidget(copy_btn, stretch=1)
        root.addLayout(act_row)

        # Embedded website dashboard
        dash_btn = QPushButton("Open Website Dashboard")
        dash_btn.setObjectName("dashBtn")
        dash_btn.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        dash_btn.setToolTip(
            "Open the embedded Universal Board Assist website dashboard (self-engine analysis, "
            "live preview, GitHub cloud training, Freefall agent, and APK download)."
        )
        dash_btn.clicked.connect(self.dashboard_requested.emit)
        root.addWidget(dash_btn)

        # Freefall Voice + Screen Click Agent
        root.addWidget(QLabel("Freefall · Talk, it clicks"))
        ff_top = QHBoxLayout()
        self._ff_provider_cb = QComboBox()
        for p in FREEFALL_PROVIDERS:
            self._ff_provider_cb.addItem(p.capitalize(), p)
        ff_top.addWidget(self._ff_provider_cb, stretch=1)
        self._ff_dry_chk = QCheckBox("Dry Run")
        self._ff_dry_chk.setToolTip("Draw Freefall target reticle on screen without clicking.")
        ff_top.addWidget(self._ff_dry_chk)
        self._ff_talk_btn = QPushButton("Talk (F10)")
        self._ff_talk_btn.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        self._ff_talk_btn.clicked.connect(self.trigger_freefall_voice)
        ff_top.addWidget(self._ff_talk_btn)
        root.addLayout(ff_top)

        ff_row = QHBoxLayout()
        self._ff_input = QLineEdit()
        self._ff_input.setPlaceholderText("play best move / Nf3 / castle / click x y...")
        self._ff_input.setStyleSheet(
            "background-color: #16233d; color: #f8fafc; border: 1px solid #2b3c5e; border-radius: 6px; padding: 4px 7px;"
        )
        self._ff_input.returnPressed.connect(self._run_freefall_input)
        ff_row.addWidget(self._ff_input, stretch=1)
        self._ff_run_btn = QPushButton("Run")
        self._ff_run_btn.clicked.connect(self._run_freefall_input)
        ff_row.addWidget(self._ff_run_btn)
        root.addLayout(ff_row)

        ff_quick = QHBoxLayout()
        ff_best = QPushButton("Play Best Move")
        ff_best.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        ff_best.clicked.connect(lambda: self.run_freefall_async("play best move", provider="local", dry_run=bool(self._ff_dry_chk.isChecked())))
        ff_quick.addWidget(ff_best)
        ff_ana = QPushButton("Analyze Board")
        ff_ana.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        ff_ana.clicked.connect(lambda: self.run_freefall_async("analyze", provider="local", dry_run=bool(self._ff_dry_chk.isChecked())))
        ff_quick.addWidget(ff_ana)
        root.addLayout(ff_quick)

        self.setCentralWidget(container)

    def _refresh_btn_styles(self) -> None:
        buttons = list(self._style_btns.values()) + [self._start_btn]
        if hasattr(self, "_auto_btn"):
            buttons.append(self._auto_btn)
        for btn in buttons:
            btn.style().unpolish(btn)
            btn.style().polish(btn)

    def set_screen_auto(self, enabled: bool) -> None:
        enabled = bool(enabled)
        changed = enabled != self._screen_auto
        self._screen_auto = enabled
        self._auto_btn.setChecked(enabled)
        self._auto_btn.setText(f"Screen Click: {'ON' if enabled else 'OFF'} (F9)")
        self._auto_btn.setProperty("active", enabled)
        self._worker.update_config(auto_play=enabled)
        if enabled and not self._running:
            self.toggle_running()
        self._refresh_btn_styles()
        if changed:
            self.screen_auto_changed.emit(enabled)

    def toggle_auto(self) -> None:
        self.set_screen_auto(not self._screen_auto)

    def toggle_practice_auto(self) -> None:
        self.practice_requested.emit("toggle-practice-auto")

    def _set_style(self, name: str) -> None:
        for k, btn in self._style_btns.items():
            btn.setProperty("active", k == name)
        self._refresh_btn_styles()
        self._worker.update_config(play_style=name)

    def _on_opacity(self, val: int) -> None:
        self._op_lbl.setText(f"Arrow Opacity: {val}%")
        self._overlay.set_opacity(val / 100.0)

    def _on_depth(self, val: int) -> None:
        if val >= 7:
            self._depth_s_lbl.setText("Max Depth: Auto")
            self._worker.update_config(max_depth=-1)
        else:
            self._depth_s_lbl.setText(f"Max Depth: {val}")
            self._worker.update_config(max_depth=val)

    def _copy_fen(self) -> None:
        if self._current_fen:
            QApplication.clipboard().setText(self._current_fen)
            self._status_lbl.setText("FEN copied to clipboard")

    def emergency_power_off(self) -> None:
        self._running = False
        self._screen_auto = False
        self._worker.update_config(running=False, auto_play=False)
        self._overlay.clear_overlay()
        QApplication.instance().quit()

    def toggle_running(self) -> None:
        self._running = not self._running
        self._worker.update_config(running=self._running)
        self._start_btn.setText("Stop (F8)" if self._running else "Start Scanning (F8)")
        self._start_btn.setProperty("running", self._running)
        self._refresh_btn_styles()
        if not self._running:
            if self._screen_auto:
                self.set_screen_auto(False)
            self._overlay.clear_overlay()

    def _on_status(self, info: dict) -> None:
        self._status_lbl.setText(info.get("state", ""))
        self._bm_lbl.setText(f"Move: {info.get('best_move', '-')}")
        self._eval_lbl.setText(f"Eval: {info.get('eval', '-')}")
        self._depth_lbl.setText(f"D: {info.get('depth', '-')}")
        conf_pct = int(round(info.get("conf", 0.0) * 100))
        self._meta_lbl.setText(
            f"You: {info.get('orientation', '-')}  |  Turn: {info.get('turn', '-')}  |  AI: {conf_pct}%"
        )
        if info.get("fen"):
            self._current_fen = info["fen"]

    def _on_freefall_feedback(self, text: str) -> None:
        self._status_lbl.setText(text[:64])
        self._worker.set_freefall_note(text)

    def _on_freefall_target(self, x: int, y: int, label: str, dry_run: bool) -> None:
        self._overlay.set_freefall_target(x, y, label, dry_run)
        QTimer.singleShot(1800, self._overlay.clear_freefall_target)

    def _handle_freefall_chess_action(self, action: str, arg: str) -> str:
        if action == "chess_move" or arg == "best_move":
            if self._running:
                if action == "chess_move":
                    return self._worker.play_uci_on_locked_board(arg)
                return self._worker.play_cached_best_move()
            self.practice_requested.emit("play " + arg if action == "chess_move" else "play best move")
            return "Sent to the Freefall practice board"
        if arg == "analyze":
            info = self._worker.analyze_for_freefall()
            return str(info.get("message") or "Analysis complete")
        if arg in ("auto_on", "auto_off", "toggle_auto"):
            enabled = arg == "auto_on" or arg == "toggle_auto" and not self._screen_auto
            self.screen_auto_requested.emit(enabled)
            return "Screen Click enabled" if enabled else "Screen Click disabled"
        if arg == "start":
            if not self._running:
                QTimer.singleShot(0, self.toggle_running)
            return "Scanning started"
        if arg == "stop":
            if self._running:
                QTimer.singleShot(0, self.toggle_running)
            return "Scanning paused"
        if arg in ("side_white", "side_black", "side_auto"):
            mode = arg.split("_", 1)[1].capitalize()
            QTimer.singleShot(0, lambda m=mode: self._color_cb.setCurrentText(m))
            return f"Side set to {mode}"
        if arg in ("style_human", "style_strong", "style_max"):
            style_name = arg.split("_", 1)[1].capitalize()
            QTimer.singleShot(0, lambda s=style_name: self._set_style(s))
            return f"Style set to {style_name}"
        if arg in ("method_click", "method_drag"):
            method = "Click" if arg == "method_click" else "Drag"
            self._worker.update_config(move_method=method)
            return f"Screen move method: {method}"
        return "Done"

    def _run_freefall_input(self) -> None:
        cmd = self._ff_input.text().strip()
        if not cmd:
            return
        prov = str(self._ff_provider_cb.currentData() or "local")
        dry = bool(self._ff_dry_chk.isChecked())
        self.run_freefall_async(cmd, provider=prov, dry_run=dry)

    def run_freefall_async(
        self, command: str, provider: str = "local", model: str = "auto", dry_run: bool = False
    ) -> dict:
        import threading

        def _bg():
            try:
                res = self._freefall_agent.execute_command(
                    command, provider=provider, model=model, dry_run=dry_run
                )
                self.freefall_feedback.emit(res.message)
            except Exception as exc:
                self.freefall_feedback.emit(f"Freefall error: {exc}")

        threading.Thread(target=_bg, daemon=True).start()
        return {"ok": True, "message": f"Running Freefall: {command}"}

    def trigger_freefall_voice(self) -> None:
        import threading

        if self._freefall_busy:
            return
        self._freefall_busy = True
        self.freefall_feedback.emit("Listening (3.5s)...")
        prov = str(self._ff_provider_cb.currentData() or "local")
        dry = bool(self._ff_dry_chk.isChecked())

        def _voice():
            try:
                wav = record_voice_wav(seconds=3.5)
                text = transcribe_wav_windows_sapi(wav)
                if not text:
                    self.freefall_feedback.emit("No speech recognized.")
                    return
                self.freefall_feedback.emit(f"Heard: {text}")
                res = self._freefall_agent.execute_command(text, provider=prov, dry_run=dry)
                self.freefall_feedback.emit(res.message)
            except Exception as exc:
                self.freefall_feedback.emit(f"Voice error: {exc}")
            finally:
                self._freefall_busy = False

        threading.Thread(target=_voice, daemon=True).start()

    def handle_bridge_freefall(self, payload: dict) -> dict:
        if payload.get("action") == "listen_voice":
            QTimer.singleShot(0, self.trigger_freefall_voice)
            return {"ok": True, "message": "Listening for voice command..."}
        cmd = str(payload.get("command") or "").strip()
        if not cmd:
            return {"ok": False, "message": "Empty command"}
        prov = str(payload.get("provider") or self._ff_provider_cb.currentData() or "local")
        model = str(payload.get("model") or "auto")
        dry = bool(payload.get("dry_run") if "dry_run" in payload else self._ff_dry_chk.isChecked())
        res = self._freefall_agent.execute_command(cmd, provider=prov, model=model, dry_run=dry)
        self.freefall_feedback.emit(res.message)
        return {"ok": res.ok, "action": res.action, "message": res.message, "dry_run": res.dry_run}

    def mousePressEvent(self, event) -> None:
        if event.button() == Qt.MouseButton.LeftButton:
            self._drag_pos = event.globalPosition().toPoint() - self.frameGeometry().topLeft()
            event.accept()

    def mouseMoveEvent(self, event) -> None:
        if self._drag_pos is not None and event.buttons() & Qt.MouseButton.LeftButton:
            self.move(event.globalPosition().toPoint() - self._drag_pos)
            event.accept()

    def mouseReleaseEvent(self, _event) -> None:
        self._drag_pos = None


def _run_self_check() -> int:
    """Headless build verification: ONNX models, bundled site, self-engine, dashboard server, mouse math."""
    try:
        import urllib.request

        import chess
        from engine import ENGINE_NAME, GameStateTracker, SelfEngine
        from freefall_agent import FreefallAgent
        from paths import model_path, site_path

        for path in (model_path("board.onnx"), model_path("locator.onnx")):
            if not path.exists():
                raise FileNotFoundError(str(path))

        required_site = (
            "index.html",
            "engine-bridge.html",
            "config.js",
            "manifest.webmanifest",
            "css/app.css",
            "js/app.js",
            "js/board.js",
            "js/engine.js",
            "js/engine-worker.js",
            "vendor/chess.js",
            "data/engine_profile.json",
            "data/training.json",
            "data/state.json",
            "data/data.js",
        )
        for rel in required_site:
            p = site_path(*rel.split("/"))
            if not p.exists() or p.stat().st_size == 0:
                raise FileNotFoundError(str(p))
        apk = site_path("downloads", "UniversalBoardAssist.apk")
        if not apk.exists() or apk.stat().st_size < 100_000:
            raise FileNotFoundError(f"APK missing or too small: {apk}")

        BoardDetector(threads=1)  # verifies both ONNX models load from the bundle

        solver = SelfEngine()
        try:
            board = chess.Board()
            res = solver.analyze(
                board=board,
                my_color=chess.WHITE,
                tracker=GameStateTracker(),
                play_style="Human",
                multi_lines=2,
                max_depth=1,
            )
            if res is None or not res.best_move:
                raise RuntimeError(f"{ENGINE_NAME} returned no move")
            if chess.Move.from_uci(res.best_move) not in board.legal_moves:
                raise RuntimeError(f"{ENGINE_NAME} returned illegal move {res.best_move}")
        finally:
            solver.close()

        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with DashboardServer() as server:
            with opener.open(server.url, timeout=8) as resp:
                if resp.status != 200:
                    raise RuntimeError(f"Dashboard index returned HTTP {resp.status}")
                html = resp.read().decode("utf-8", "replace")
                if "Universal Board Assist" not in html:
                    raise RuntimeError("Dashboard index did not contain expected markup")
            with opener.open(server.origin + "/data/state.json", timeout=8) as resp:
                if resp.status != 200:
                    raise RuntimeError(f"Dashboard state.json returned HTTP {resp.status}")
                json.loads(resp.read().decode("utf-8"))
            with opener.open(server.origin + "/data/engine_profile.json", timeout=8) as resp:
                if resp.status != 200:
                    raise RuntimeError(f"Dashboard profile returned HTTP {resp.status}")
            with opener.open(server.origin + "/js/engine-worker.js", timeout=8) as resp:
                if resp.status != 200:
                    raise RuntimeError(f"Dashboard worker returned HTTP {resp.status}")
            with opener.open(server.origin + "/downloads/UniversalBoardAssist.apk", timeout=8) as resp:
                if resp.status != 200 or not resp.read():
                    raise RuntimeError("Dashboard APK download unavailable")
            with opener.open(server.practice_url, timeout=8) as resp:
                if resp.status != 200 or b"freefall-web.js" not in resp.read():
                    raise RuntimeError("Bundled Freefall practice board is unavailable")
            with opener.open(server.origin + "/practice/freefall-web.js", timeout=8) as resp:
                if b"setPracticeAutoPlay" not in resp.read():
                    raise RuntimeError("The practice Auto Play control is missing")
            site_url = server.url

        ff = FreefallAgent()
        ff_res = ff.execute_command("click 500 400", provider="local", dry_run=True)
        if not (ff_res.ok and ff_res.dry_run and ff_res.target == (500, 400)):
            raise RuntimeError(f"Freefall dry-run check failed: {ff_res}")

        class _FakeBackend:
            def __init__(self):
                self.pos = (0, 0)

            def position(self):
                return self.pos

            def move_to(self, x, y):
                self.pos = (x, y)

            def left_down(self):
                pass

            def left_up(self):
                pass

        corners = [[100, 100], [900, 100], [900, 900], [100, 900]]
        player = AutoPlayer(
            backend=_FakeBackend(), rng=random.Random(7), sleep=lambda _s: None
        )
        click_res = player.play_move(corners, "white", "e2e4", method="Click")
        drag_res = player.play_move(corners, "black", "e7e5q", method="Drag")
        if not (isinstance(click_res, PlayResult) and click_res.ok and click_res.clicks == 2):
            raise RuntimeError(f"auto click self-check failed: {click_res}")
        if not (isinstance(drag_res, PlayResult) and drag_res.ok and drag_res.clicks == 2):
            raise RuntimeError(f"auto drag/promotion self-check failed: {drag_res}")

        print(
            f"SELF-CHECK OK ({ENGINE_NAME}, best move {res.best_move}, site {site_url}, "
            f"apk {apk.stat().st_size} bytes)"
        )
        return 0
    except Exception:
        traceback.print_exc()
        return 1


def main() -> int:
    if "--self-check" in sys.argv:
        return _run_self_check()

    # QtWebEngine must be imported before QApplication is constructed.
    try:
        from PyQt6.QtWebEngineWidgets import QWebEngineView  # noqa: F401
    except Exception:
        traceback.print_exc()

    detector = BoardDetector(threads=4)
    if hasattr(Qt.ApplicationAttribute, "AA_ShareOpenGLContexts"):
        QApplication.setAttribute(Qt.ApplicationAttribute.AA_ShareOpenGLContexts, True)
    app = QApplication(sys.argv)
    app.setQuitOnLastWindowClosed(False)
    icon = make_app_icon()
    app.setWindowIcon(icon)

    with mss.MSS() as sct:
        monitors = list(sct.monitors)

    primary = QGuiApplication.primaryScreen()
    if primary is not None:
        virtual_rect = primary.virtualGeometry()
    else:
        v = monitors[0]
        virtual_rect = QRect(v["left"], v["top"], v["width"], v["height"])

    overlay = OverlayWindow(virtual_rect)
    stealth_filter = CaptureExclusionFilter(clickthrough_widgets={overlay})
    app.installEventFilter(stealth_filter)
    worker = ScreenWorker(detector)
    ctrl = ControlWindow(worker, overlay, monitors)

    # Embedded website dashboard (served locally from the bundled assist/ directory)
    server: DashboardServer | None = None
    dashboard: DashboardWindow | None = None
    try:
        server = DashboardServer(port=8797, freefall_handler=ctrl.handle_bridge_freefall)
        server.start()
        dashboard = DashboardWindow(server.url, server.practice_url, icon)
        ctrl.practice_requested.connect(dashboard.open_practice)
        worker.status_updated.connect(dashboard.push_status)
        ctrl.dashboard_requested.connect(dashboard.show_and_raise)
        if "--no-dashboard" not in sys.argv:
            dashboard.show_and_raise()
    except Exception:
        traceback.print_exc()

    # System tray icon
    tray = QSystemTrayIcon(icon, app)
    menu = QMenu()
    act_toggle = menu.addAction("Start / Stop (F8)")
    act_toggle.triggered.connect(ctrl.toggle_running)
    act_auto = menu.addAction("Screen Auto Click (F9)")
    act_auto.setCheckable(True)
    act_auto.triggered.connect(ctrl.set_screen_auto)
    ctrl.screen_auto_changed.connect(act_auto.setChecked)
    act_practice = menu.addAction("Practice Auto Play")
    act_practice.triggered.connect(ctrl.toggle_practice_auto)
    act_dash = menu.addAction("Open Website Dashboard")
    act_dash.triggered.connect(
        (lambda: dashboard.show_and_raise()) if dashboard is not None else (lambda: None)
    )
    act_show = menu.addAction("Show / Hide Panel")
    act_show.triggered.connect(lambda: ctrl.setVisible(not ctrl.isVisible()))
    menu.addSeparator()
    act_quit = menu.addAction("Quit")
    act_quit.triggered.connect(app.quit)
    tray.setContextMenu(menu)
    tray.activated.connect(
        lambda reason: ctrl.setVisible(not ctrl.isVisible())
        if reason == QSystemTrayIcon.ActivationReason.Trigger
        else None
    )
    tray.show()

    # Global hotkeys: F8 = start/stop scanning, F9 = screen auto click, F10 = Freefall voice
    hk_ids: list[int] = []
    try:
        u32 = ctypes.windll.user32
        for hk_id, vk in (
            (HOTKEY_TOGGLE_ID, VK_F8),
            (HOTKEY_TOGGLE_ID + 1, VK_F8),
            (HOTKEY_AUTO_ID, VK_F9),
            (HOTKEY_AUTO_ID + 1, VK_F9),
            (HOTKEY_FREEFALL_ID, VK_F10),
            (HOTKEY_FREEFALL_ID + 1, VK_F10),
        ):
            modifiers = 0x4000 if (hk_id % 2 == 1) else 0x4004
            if u32.RegisterHotKey(None, hk_id, modifiers, vk):
                hk_ids.append(hk_id)
    except Exception:
        pass

    hk_filter = GlobalHotkeyFilter(ctrl.toggle_running, ctrl.toggle_auto, ctrl.trigger_freefall_voice)
    if hk_ids:
        app.installNativeEventFilter(hk_filter)

    worker.start()

    exit_code = app.exec()
    for hk_id in hk_ids:
        try:
            ctypes.windll.user32.UnregisterHotKey(None, hk_id)
        except Exception:
            pass
    worker.stop_worker()
    if dashboard is not None:
        try:
            dashboard.shutdown()
        except Exception:
            pass
    if server is not None:
        try:
            server.stop()
        except Exception:
            pass
    overlay.close()
    ctrl.close()
    return exit_code


if __name__ == "__main__":
    sys.exit(main())
